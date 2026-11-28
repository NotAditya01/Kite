import { NextResponse } from "next/server";
import bs58 from "bs58";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import { KUSDC_DECIMALS } from "@/lib/kite-program";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_FAUCET_AMOUNT = 1_000; // 1,000 kUSDC
const MAX_FAUCET_AMOUNT = 10_000; // 10,000 kUSDC per request
const DEFAULT_DEVNET_RPC = "https://api.devnet.solana.com";
const FAUCET_RATE_LIMIT_MS = 15_000; // 1 request per 15s per IP / recipient pubkey

function parseFaucetKeypair(rawSecret: string): Keypair {
  const trimmed = rawSecret.trim();

  if (trimmed.startsWith("[")) {
    const parsed: unknown = JSON.parse(trimmed);
    if (
      !Array.isArray(parsed) ||
      parsed.length !== 64 ||
      !parsed.every((n) => typeof n === "number" && n >= 0 && n <= 255)
    ) {
      throw new Error(
        "FAUCET_SECRET_KEY JSON array must contain 64 byte values (0-255)"
      );
    }
    return Keypair.fromSecretKey(Uint8Array.from(parsed));
  }

  const decoded = bs58.decode(trimmed);
  if (decoded.length !== 64) {
    throw new Error("FAUCET_SECRET_KEY base58 string must decode to 64 bytes");
  }
  return Keypair.fromSecretKey(decoded);
}

interface FaucetRequestBody {
  recipient?: unknown;
  amount?: unknown;
}

export async function POST(request: Request) {
  try {
    let body: FaucetRequestBody;
    try {
      body = (await request.json()) as FaucetRequestBody;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body" },
        { status: 400 }
      );
    }

    if (typeof body.recipient !== "string" || !body.recipient.trim()) {
      return NextResponse.json(
        { error: "Missing required field: recipient (Solana public key)" },
        { status: 400 }
      );
    }

    let recipientPubkey: PublicKey;
    try {
      recipientPubkey = new PublicKey(body.recipient.trim());
    } catch {
      return NextResponse.json(
        { error: "Invalid recipient Solana public key" },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(request);
    const rateCheck = checkRateLimit(
      "faucet",
      [`ip:${clientIp}`, `pk:${recipientPubkey.toBase58()}`],
      FAUCET_RATE_LIMIT_MS
    );
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: `Rate limit exceeded. Please wait ${rateCheck.retryAfterSec}s before requesting faucet funds again.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rateCheck.retryAfterSec) },
        }
      );
    }

    const requestedAmount =
      body.amount === undefined ? DEFAULT_FAUCET_AMOUNT : Number(body.amount);

    if (
      !Number.isFinite(requestedAmount) ||
      requestedAmount <= 0 ||
      requestedAmount > MAX_FAUCET_AMOUNT
    ) {
      return NextResponse.json(
        {
          error: `Amount must be greater than 0 and at most ${MAX_FAUCET_AMOUNT} kUSDC`,
        },
        { status: 400 }
      );
    }

    const faucetSecret = process.env.FAUCET_SECRET_KEY;
    if (!faucetSecret) {
      return NextResponse.json(
        { error: "Server misconfiguration: FAUCET_SECRET_KEY is not set" },
        { status: 500 }
      );
    }

    const mintAddress = process.env.NEXT_PUBLIC_KUSDC_MINT?.trim();
    if (!mintAddress) {
      return NextResponse.json(
        { error: "Server misconfiguration: NEXT_PUBLIC_KUSDC_MINT is not set" },
        { status: 500 }
      );
    }

    let mintPubkey: PublicKey;
    try {
      mintPubkey = new PublicKey(mintAddress);
    } catch {
      return NextResponse.json(
        { error: "Server misconfiguration: NEXT_PUBLIC_KUSDC_MINT is invalid" },
        { status: 500 }
      );
    }

    const rpcUrl =
      process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() || DEFAULT_DEVNET_RPC;

    if (rpcUrl.toLowerCase().includes("mainnet")) {
      return NextResponse.json(
        { error: "Devnet faucet is disabled on mainnet RPC endpoints" },
        { status: 403 }
      );
    }

    let faucetKeypair: Keypair;
    try {
      faucetKeypair = parseFaucetKeypair(faucetSecret);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Invalid FAUCET_SECRET_KEY";
      return NextResponse.json(
        { error: `Server misconfiguration: ${message}` },
        { status: 500 }
      );
    }

    const connection = new Connection(rpcUrl, "confirmed");

    const recipientAta = await getOrCreateAssociatedTokenAccount(
      connection,
      faucetKeypair,
      mintPubkey,
      recipientPubkey,
      true
    );

    const amountBaseUnits = BigInt(
      Math.round(requestedAmount * 10 ** KUSDC_DECIMALS)
    );

    const signature = await mintTo(
      connection,
      faucetKeypair,
      mintPubkey,
      recipientAta.address,
      faucetKeypair,
      amountBaseUnits
    );

    return NextResponse.json({
      signature,
      recipient: recipientPubkey.toBase58(),
      ata: recipientAta.address.toBase58(),
      mint: mintPubkey.toBase58(),
      amount: requestedAmount,
      amountBaseUnits: amountBaseUnits.toString(),
      explorerUrl: `https://explorer.solana.com/tx/${signature}?cluster=devnet`,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to mint devnet kUSDC";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
