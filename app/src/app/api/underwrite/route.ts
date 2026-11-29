import crypto from "node:crypto";
import { NextResponse } from "next/server";
import bs58 from "bs58";
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import {
  baseUnitsToUsdc,
  buildUpdateCreditLimitIx,
  fetchLenderPool,
  fetchMerchantVault,
  findLenderPoolPda,
  findMerchantVaultPda,
  getKiteProgramId,
  getReadonlyKiteProgram,
  usdcToBaseUnits,
} from "@/lib/kite-program";
import { getExplorerTxUrl, parseProgramError } from "@/lib/format";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { scoreStartupSite, validateUnderwriteUrl } from "@/lib/underwrite";
import { verifyGateToken } from "@/lib/verification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_DEVNET_RPC = "https://api.devnet.solana.com";
const FIRECRAWL_SCRAPE_ENDPOINT = "https://api.firecrawl.dev/v1/scrape";
const UNDERWRITE_RATE_LIMIT_MS = 10_000;
const SANDBOX_CREDIT_CAP_USDC = 500;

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

const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");
const WALLET_SIGNATURE_MAX_AGE_MS = 5 * 60 * 1000; // 5 minutes

function decodeSignatureBytes(raw: string): Buffer | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Try base58 first (standard Solana signature encoding)
  try {
    const decoded = bs58.decode(trimmed);
    if (decoded.length === 64) {
      return Buffer.from(decoded);
    }
  } catch {
    // Fall through to base64
  }

  // Fallback to base64
  try {
    const decoded = Buffer.from(trimmed, "base64");
    if (decoded.length === 64) {
      return decoded;
    }
  } catch {
    // Invalid encoding
  }

  return null;
}

function verifyWalletUnderwriteSignature(
  merchantPubkey: PublicKey,
  walletSignature: unknown,
  signatureTimestamp: unknown
): { ok: true } | { ok: false; error: string } {
  if (typeof walletSignature !== "string" || !walletSignature.trim()) {
    return {
      ok: false,
      error:
        "Missing walletSignature. Sign the underwriting authorization message with your merchant wallet.",
    };
  }

  const ts =
    typeof signatureTimestamp === "number"
      ? signatureTimestamp
      : typeof signatureTimestamp === "string" && signatureTimestamp.trim()
        ? Number(signatureTimestamp)
        : NaN;

  if (!Number.isFinite(ts) || ts <= 0) {
    return {
      ok: false,
      error: "Missing or invalid signatureTimestamp.",
    };
  }

  const nowMs = Date.now();
  if (Math.abs(nowMs - ts) > WALLET_SIGNATURE_MAX_AGE_MS) {
    return {
      ok: false,
      error:
        "Wallet signature timestamp expired (must be within 5 minutes). Please sign again.",
    };
  }

  const sigBytes = decodeSignatureBytes(walletSignature);
  if (!sigBytes) {
    return {
      ok: false,
      error: "Invalid walletSignature encoding (expected 64-byte base58 or base64 Ed25519 signature).",
    };
  }

  const message = `kite-underwrite:${merchantPubkey.toBase58()}:${ts}`;
  try {
    const spkiDer = Buffer.concat([
      ED25519_SPKI_PREFIX,
      Buffer.from(merchantPubkey.toBytes()),
    ]);
    const publicKeyObj = crypto.createPublicKey({
      key: spkiDer,
      format: "der",
      type: "spki",
    });
    const valid = crypto.verify(
      null,
      Buffer.from(message, "utf8"),
      publicKeyObj,
      sigBytes
    );
    if (!valid) {
      return {
        ok: false,
        error: "Wallet Ed25519 signature verification failed for merchantAuthority.",
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: "Failed to verify merchantAuthority Ed25519 signature.",
    };
  }
}

interface UnderwriteRequestBody {
  merchantAuthority?: unknown;
  url?: unknown;
  applyOnChain?: unknown;
  domainToken?: unknown;
  revenueToken?: unknown;
  kycToken?: unknown;
  walletSignature?: unknown;
  signatureTimestamp?: unknown;
}

interface FirecrawlScrapeResponse {
  success?: boolean;
  error?: string;
  data?: {
    markdown?: string;
    metadata?: {
      title?: string;
      sourceURL?: string;
    };
  };
}

export async function POST(request: Request) {
  try {
    let body: UnderwriteRequestBody;
    try {
      body = (await request.json()) as UnderwriteRequestBody;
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

    let merchantPubkey: PublicKey;
    try {
      merchantPubkey = new PublicKey(body.merchantAuthority.trim());
    } catch {
      return NextResponse.json(
        { error: "Invalid merchantAuthority Solana public key" },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(request);
    const rateCheck = checkRateLimit(
      "underwrite",
      [`ip:${clientIp}`, `pk:${merchantPubkey.toBase58()}`],
      UNDERWRITE_RATE_LIMIT_MS
    );
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: `Rate limit exceeded. Please wait ${rateCheck.retryAfterSec}s before requesting underwriting again.`,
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
        {
          error:
            "Firecrawl deterministic underwriting is disabled on mainnet RPC endpoints",
        },
        { status: 403 }
      );
    }

    if (typeof body.url !== "string" || !body.url.trim()) {
      return NextResponse.json(
        { error: "Missing required field: url (startup website or pricing URL)" },
        { status: 400 }
      );
    }

    const urlValidation = validateUnderwriteUrl(body.url);
    if (!urlValidation.ok) {
      return NextResponse.json(
        { error: urlValidation.error },
        { status: 400 }
      );
    }
    const targetUrl = urlValidation.url.toString();
    const shouldApplyOnChain = body.applyOnChain === true;

    let verifiedRevenueCapUsdc: number | null = null;
    let verifiedMonthlyRevenueUsd: number | null = null;
    let verifiedRevenueProvider: string | null = null;
    let verifiedDomain: string | null = null;
    let verifiedKycMode: string | null = null;
    let isSandboxVerification = false;

    if (shouldApplyOnChain) {
      const authorityStr = merchantPubkey.toBase58();

      // Require fresh Ed25519 wallet signature proof when applying on-chain
      const sigCheck = verifyWalletUnderwriteSignature(
        merchantPubkey,
        body.walletSignature,
        body.signatureTimestamp
      );
      if (!sigCheck.ok) {
        return NextResponse.json({ error: sigCheck.error }, { status: 401 });
      }

      const domainCheck = verifyGateToken(
        body.domainToken,
        authorityStr,
        "domain"
      );
      if (!domainCheck.ok) {
        return NextResponse.json(
          {
            error: `Gate 1 (Domain Ownership) failed: ${domainCheck.error}`,
            failedGate: "domain",
            expired: Boolean(domainCheck.expired),
          },
          { status: 403 }
        );
      }

      // Bind Gate 1's verified domain to the hostname of body.url (normalizing www.)
      const urlHostname = urlValidation.url.hostname
        .toLowerCase()
        .replace(/^www\./, "");
      const tokenDomain = domainCheck.payload.summary.domain
        .toLowerCase()
        .replace(/^www\./, "");
      if (urlHostname !== tokenDomain) {
        return NextResponse.json(
          {
            error: `Gate 1 verified domain (${tokenDomain}) does not match underwriting URL host (${urlHostname}). Re-verify Gate 1 for ${urlHostname}.`,
            failedGate: "domain",
          },
          { status: 400 }
        );
      }

      const revenueCheck = verifyGateToken(
        body.revenueToken,
        authorityStr,
        "revenue"
      );
      if (!revenueCheck.ok) {
        return NextResponse.json(
          {
            error: `Gate 2 (Revenue Proof) failed: ${revenueCheck.error}`,
            failedGate: "revenue",
            expired: Boolean(revenueCheck.expired),
          },
          { status: 403 }
        );
      }

      const kycCheck = verifyGateToken(body.kycToken, authorityStr, "kyc");
      if (!kycCheck.ok) {
        return NextResponse.json(
          {
            error: `Gate 3 (Personal KYC) failed: ${kycCheck.error}`,
            failedGate: "kyc",
            expired: Boolean(kycCheck.expired),
          },
          { status: 403 }
        );
      }

      verifiedDomain = domainCheck.payload.summary.domain;
      verifiedRevenueCapUsdc = revenueCheck.payload.summary.starterCapUsdc;
      verifiedMonthlyRevenueUsd =
        revenueCheck.payload.summary.verifiedMonthlyRevenueUsd;
      verifiedRevenueProvider = revenueCheck.payload.summary.provider;
      verifiedKycMode = kycCheck.payload.summary.mode;
      isSandboxVerification =
        domainCheck.payload.summary.isSandbox ||
        revenueCheck.payload.summary.isSandbox;
    }

    const firecrawlApiKey = process.env.FIRECRAWL_API_KEY?.trim();
    if (!firecrawlApiKey) {
      return NextResponse.json(
        {
          error: "FIRECRAWL_API_KEY is not configured in app/.env.local",
        },
        { status: 503 }
      );
    }

    let firecrawlResponse: Response;
    try {
      firecrawlResponse = await fetch(FIRECRAWL_SCRAPE_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${firecrawlApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          url: targetUrl,
          formats: ["markdown"],
          onlyMainContent: true,
        }),
        signal: AbortSignal.timeout(25_000),
      });
    } catch (err) {
      const detail =
        err instanceof Error ? err.message : "Network request failed";
      return NextResponse.json(
        { error: `Firecrawl scrape request failed: ${detail}` },
        { status: 502 }
      );
    }

    let firecrawlPayload: FirecrawlScrapeResponse;
    try {
      firecrawlPayload =
        (await firecrawlResponse.json()) as FirecrawlScrapeResponse;
    } catch {
      return NextResponse.json(
        {
          error: `Firecrawl returned a non-JSON response (HTTP ${firecrawlResponse.status})`,
        },
        { status: 502 }
      );
    }

    if (!firecrawlResponse.ok || firecrawlPayload.success === false) {
      const detail =
        firecrawlPayload.error ||
        `Firecrawl scrape failed with HTTP ${firecrawlResponse.status}`;
      return NextResponse.json(
        { error: detail },
        { status: firecrawlResponse.status === 401 ? 502 : 502 }
      );
    }

    const markdown = firecrawlPayload.data?.markdown?.trim() ?? "";
    if (!markdown) {
      return NextResponse.json(
        {
          error:
            "Firecrawl returned empty markdown for this URL. Try a public pricing or landing page.",
        },
        { status: 422 }
      );
    }

    const scrapedTitle =
      firecrawlPayload.data?.metadata?.title?.trim() ||
      urlValidation.url.hostname;

    const scoring = scoreStartupSite(markdown, targetUrl);

    if (!shouldApplyOnChain) {
      return NextResponse.json({
        appliedOnChain: false,
        estimateOnly: true,
        reason:
          "Estimate Only — complete all 3 verification gates (Domain, Revenue Proof, Personal KYC) to apply your verified credit limit on-chain.",
        score: scoring.score,
        suggestedLimitUsdc: scoring.suggestedLimitUsdc,
        signals: scoring.signals,
        rationale: scoring.rationale,
        scrapedTitle,
        sourceUrl: targetUrl,
      });
    }

    const connection = new Connection(rpcUrl, "confirmed");
    const programId = getKiteProgramId();
    const program = getReadonlyKiteProgram(connection, programId);

    const [lenderPool, merchantVault] = await Promise.all([
      fetchLenderPool(program),
      fetchMerchantVault(program, merchantPubkey),
    ]);

    if (!merchantVault) {
      return NextResponse.json({
        appliedOnChain: false,
        estimateOnly: true,
        reason:
          "MerchantVault is not registered yet. Register your store on-chain to apply this verified credit limit.",
        score: scoring.score,
        suggestedLimitUsdc: scoring.suggestedLimitUsdc,
        starterCapUsdc: verifiedRevenueCapUsdc ?? undefined,
        signals: scoring.signals,
        rationale: scoring.rationale,
        scrapedTitle,
        sourceUrl: targetUrl,
      });
    }

    if (!lenderPool) {
      return NextResponse.json(
        {
          error: "LenderPool is not initialized on this Devnet program",
        },
        { status: 404 }
      );
    }

    const rawAdminSecret = process.env.KITE_ADMIN_SECRET_KEY?.trim();
    if (!rawAdminSecret) {
      return NextResponse.json(
        {
          error: "KITE_ADMIN_SECRET_KEY is not configured in app/.env.local",
        },
        { status: 503 }
      );
    }

    let adminKeypair: Keypair;
    try {
      adminKeypair = parseSecretKeypair(
        rawAdminSecret,
        "KITE_ADMIN_SECRET_KEY"
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Invalid KITE_ADMIN_SECRET_KEY";
      return NextResponse.json(
        { error: `Server misconfiguration: ${message}` },
        { status: 500 }
      );
    }

    if (!adminKeypair.publicKey.equals(lenderPool.admin)) {
      return NextResponse.json(
        {
          error: `KITE_ADMIN_SECRET_KEY (${adminKeypair.publicKey.toBase58()}) does not match on-chain LenderPool.admin (${lenderPool.admin.toBase58()})`,
        },
        { status: 403 }
      );
    }

    const previousLimitUsdc = baseUnitsToUsdc(merchantVault.creditLimit);
    const starterCapUsdc =
      verifiedRevenueCapUsdc ?? scoring.suggestedLimitUsdc;
    const sandboxCapUsdc = isSandboxVerification
      ? SANDBOX_CREDIT_CAP_USDC
      : Number.POSITIVE_INFINITY;
    const finalLimitUsdc = Math.min(
      scoring.suggestedLimitUsdc,
      starterCapUsdc,
      sandboxCapUsdc
    );

    const [lenderPoolPda] = findLenderPoolPda(programId);
    const [merchantVaultPda] = findMerchantVaultPda(
      merchantVault.merchantAuthority,
      programId
    );

    const updateIx = await buildUpdateCreditLimitIx(program, {
      admin: adminKeypair.publicKey,
      lenderPool: lenderPoolPda,
      merchantVault: merchantVaultPda,
      newCreditLimit: usdcToBaseUnits(finalLimitUsdc),
    });

    const tx = new Transaction().add(updateIx);
    const signature = await sendAndConfirmTransaction(
      connection,
      tx,
      [adminKeypair],
      { commitment: "confirmed", preflightCommitment: "confirmed" }
    );

    return NextResponse.json({
      appliedOnChain: true,
      estimateOnly: false,
      signature,
      explorerUrl: getExplorerTxUrl(signature),
      previousLimitUsdc,
      newLimitUsdc: finalLimitUsdc,
      finalLimitUsdc,
      suggestedLimitUsdc: scoring.suggestedLimitUsdc,
      starterCapUsdc,
      sandboxCapUsdc: isSandboxVerification ? SANDBOX_CREDIT_CAP_USDC : null,
      verifiedMonthlyRevenueUsd,
      revenueProvider: verifiedRevenueProvider,
      verifiedDomain,
      kycMode: verifiedKycMode,
      isSandbox: isSandboxVerification,
      score: scoring.score,
      signals: scoring.signals,
      rationale: scoring.rationale,
      scrapedTitle,
      sourceUrl: targetUrl,
    });
  } catch (err) {
    const message = parseProgramError(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
