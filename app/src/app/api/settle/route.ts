import { NextResponse } from "next/server";
import bs58 from "bs58";
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction } from "@solana/spl-token";
import {
  baseUnitsToUsdc,
  buildSettleSplitIx,
  computeRevenueSplit,
  fetchLenderPool,
  fetchMerchantVault,
  fetchMerchantVaultByPda,
  fetchUsdcBalance,
  findMerchantVaultPda,
  getKiteProgramId,
  getMerchantEscrowUsdcAta,
  getReadonlyKiteProgram,
  getWalletUsdcAta,
} from "@/lib/kite-program";
import {
  bnToBigInt,
  getExplorerTxUrl,
  parseProgramError,
} from "@/lib/format";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_DEVNET_RPC = "https://api.devnet.solana.com";
const SETTLE_RATE_LIMIT_MS = 5_000; // 1 request per 5s per IP / merchant pubkey

function parseSecretKeypair(rawSecret: string, envName: string): Keypair {
  const trimmed = rawSecret.trim();

  if (trimmed.startsWith("[")) {
    const parsed: unknown = JSON.parse(trimmed);
    if (
      !Array.isArray(parsed) ||
      parsed.length !== 64 ||
      !parsed.every((n) => typeof n === "number" && n >= 0 && n <= 255)
    ) {
      throw new Error(
        `${envName} JSON array must contain 64 byte values (0-255)`
      );
    }
    return Keypair.fromSecretKey(Uint8Array.from(parsed));
  }

  const decoded = bs58.decode(trimmed);
  if (decoded.length !== 64) {
    throw new Error(`${envName} base58 string must decode to 64 bytes`);
  }
  return Keypair.fromSecretKey(decoded);
}

interface SettleRequestBody {
  merchantAuthority?: unknown;
}

export async function POST(request: Request) {
  try {
    let body: SettleRequestBody;
    try {
      body = (await request.json()) as SettleRequestBody;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body" },
        { status: 400 }
      );
    }

    if (
      typeof body.merchantAuthority !== "string" ||
      !body.merchantAuthority.trim()
    ) {
      return NextResponse.json(
        {
          error:
            "Missing required field: merchantAuthority (Solana public key)",
        },
        { status: 400 }
      );
    }

    let inputPubkey: PublicKey;
    try {
      inputPubkey = new PublicKey(body.merchantAuthority.trim());
    } catch {
      return NextResponse.json(
        { error: "Invalid merchantAuthority Solana public key" },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(request);
    const rateCheck = checkRateLimit(
      "settle",
      [`ip:${clientIp}`, `pk:${inputPubkey.toBase58()}`],
      SETTLE_RATE_LIMIT_MS
    );
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: `Rate limit exceeded. Please wait ${rateCheck.retryAfterSec}s before triggering settlement again.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rateCheck.retryAfterSec) },
        }
      );
    }

    const rpcUrl =
      process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() || DEFAULT_DEVNET_RPC;

    if (rpcUrl.toLowerCase().includes("mainnet")) {
      return NextResponse.json(
        { error: "Devnet settle relayer is disabled on mainnet RPC endpoints" },
        { status: 403 }
      );
    }

    const relayerEnvName = process.env.SETTLE_RELAYER_SECRET_KEY?.trim()
      ? "SETTLE_RELAYER_SECRET_KEY"
      : "FAUCET_SECRET_KEY";
    const rawSecret =
      process.env.SETTLE_RELAYER_SECRET_KEY?.trim() ||
      process.env.FAUCET_SECRET_KEY?.trim();

    if (!rawSecret) {
      return NextResponse.json(
        {
          error:
            "Server misconfiguration: SETTLE_RELAYER_SECRET_KEY (or fallback FAUCET_SECRET_KEY) is not set",
        },
        { status: 500 }
      );
    }

    let relayerKeypair: Keypair;
    try {
      relayerKeypair = parseSecretKeypair(rawSecret, relayerEnvName);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : `Invalid ${relayerEnvName}`;
      return NextResponse.json(
        { error: `Server misconfiguration: ${message}` },
        { status: 500 }
      );
    }

    const connection = new Connection(rpcUrl, "confirmed");
    const programId = getKiteProgramId();
    const program = getReadonlyKiteProgram(connection, programId);

    const lenderPool = await fetchLenderPool(program);
    if (!lenderPool) {
      return NextResponse.json(
        { error: "LenderPool is not initialized on this Devnet program" },
        { status: 404 }
      );
    }

    let merchantVault = await fetchMerchantVault(program, inputPubkey);
    if (!merchantVault) {
      merchantVault = await fetchMerchantVaultByPda(program, inputPubkey);
    }

    if (!merchantVault) {
      return NextResponse.json(
        { error: "MerchantVault not found for the provided public key" },
        { status: 404 }
      );
    }

    if (!merchantVault.isActive) {
      return NextResponse.json(
        { error: "MerchantVault is inactive" },
        { status: 400 }
      );
    }

    const resolvedMerchantAuthority = merchantVault.merchantAuthority;
    const [merchantVaultPda] = findMerchantVaultPda(
      resolvedMerchantAuthority,
      programId
    );
    const usdcMint = lenderPool.usdcMint;
    const escrowUsdcAta = getMerchantEscrowUsdcAta(usdcMint, merchantVaultPda);
    const escrowBalance = await fetchUsdcBalance(connection, escrowUsdcAta);

    if (escrowBalance <= 0n) {
      return NextResponse.json(
        {
          error: "Escrow account has no pending kUSDC balance to settle",
          escrowUsdcAta: escrowUsdcAta.toBase58(),
          escrowBalanceBaseUnits: "0",
        },
        { status: 400 }
      );
    }

    const remainingDebtBefore = bnToBigInt(merchantVault.remainingDebt);
    const { lenderShare, merchantShare } = computeRevenueSplit(
      escrowBalance,
      remainingDebtBefore,
      merchantVault.repaymentBps
    );

    const merchantPollarUsdcAta = getWalletUsdcAta(
      usdcMint,
      merchantVault.merchantPollarWallet,
      true
    );

    const tx = new Transaction();
    const merchantAtaInfo = await connection.getAccountInfo(
      merchantPollarUsdcAta,
      "confirmed"
    );

    if (!merchantAtaInfo) {
      tx.add(
        createAssociatedTokenAccountIdempotentInstruction(
          relayerKeypair.publicKey,
          merchantPollarUsdcAta,
          merchantVault.merchantPollarWallet,
          usdcMint
        )
      );
    }

    const settleIx = await buildSettleSplitIx(program, {
      cranker: relayerKeypair.publicKey,
      merchantAuthority: resolvedMerchantAuthority,
      merchantPollarWallet: merchantVault.merchantPollarWallet,
      usdcMint,
      merchantPollarUsdcAta,
    });

    tx.add(settleIx);

    const signature = await sendAndConfirmTransaction(
      connection,
      tx,
      [relayerKeypair],
      { commitment: "confirmed", preflightCommitment: "confirmed" }
    );

    const remainingDebtAfter =
      remainingDebtBefore > lenderShare
        ? remainingDebtBefore - lenderShare
        : 0n;

    return NextResponse.json({
      signature,
      explorerUrl: getExplorerTxUrl(signature),
      merchantAuthority: resolvedMerchantAuthority.toBase58(),
      merchantVault: merchantVaultPda.toBase58(),
      escrowUsdcAta: escrowUsdcAta.toBase58(),
      settledUsdc: baseUnitsToUsdc(escrowBalance),
      lenderShareUsdc: baseUnitsToUsdc(lenderShare),
      merchantShareUsdc: baseUnitsToUsdc(merchantShare),
      remainingDebtUsdc: baseUnitsToUsdc(remainingDebtAfter),
    });
  } catch (err) {
    const message = parseProgramError(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
