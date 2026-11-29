import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  VALID_REVENUE_PROVIDERS,
  signGateToken,
  verifyProviderRevenue,
  type RevenueProvider,
} from "@/lib/verification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VERIFY_REVENUE_RATE_LIMIT_MS = 5_000;

interface RevenueVerifyBody {
  merchantAuthority?: unknown;
  provider?: unknown;
  apiKey?: unknown;
}

function isRevenueProvider(value: unknown): value is RevenueProvider {
  return (
    typeof value === "string" &&
    (VALID_REVENUE_PROVIDERS as readonly string[]).includes(value)
  );
}

export async function POST(request: Request) {
  try {
    let body: RevenueVerifyBody;
    try {
      body = (await request.json()) as RevenueVerifyBody;
    } catch {
      return NextResponse.json(
        { ok: false, error: "Invalid JSON request body" },
        { status: 400 }
      );
    }

    if (
      typeof body.merchantAuthority !== "string" ||
      !body.merchantAuthority.trim()
    ) {
      return NextResponse.json(
        { ok: false, error: "Missing required field: merchantAuthority" },
        { status: 400 }
      );
    }

    let merchantAuthority: string;
    try {
      merchantAuthority = new PublicKey(
        body.merchantAuthority.trim()
      ).toBase58();
    } catch {
      return NextResponse.json(
        { ok: false, error: "Invalid merchantAuthority Solana public key" },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(request);
    const rateCheck = checkRateLimit(
      "verify-revenue",
      [`ip:${clientIp}`, `pk:${merchantAuthority}`],
      VERIFY_REVENUE_RATE_LIMIT_MS
    );
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: "Too many verification requests. Please wait a few seconds.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rateCheck.retryAfterSec) },
        }
      );
    }

    if (!isRevenueProvider(body.provider)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Invalid provider. Supported providers: dodo, stripe, lemonsqueezy, polar, sandbox.",
        },
        { status: 400 }
      );
    }

    const rawApiKey = typeof body.apiKey === "string" ? body.apiKey : undefined;
    // Immediately clear reference on body so it cannot be accidentally serialized
    body.apiKey = undefined;

    if (body.provider !== "sandbox" && (!rawApiKey || !rawApiKey.trim())) {
      return NextResponse.json(
        {
          ok: false,
          error: `A read-only API key is required for ${body.provider}.`,
        },
        { status: 400 }
      );
    }

    let revenueResult;
    try {
      revenueResult = await verifyProviderRevenue(body.provider, rawApiKey);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Revenue verification failed";
      return NextResponse.json({ ok: false, error: message }, { status: 422 });
    }

    const revenueToken = signGateToken(merchantAuthority, "revenue", {
      provider: revenueResult.provider,
      verifiedMonthlyRevenueUsd: revenueResult.verifiedMonthlyRevenueUsd,
      starterCapUsdc: revenueResult.starterCapUsdc,
      isSandbox: revenueResult.isSandbox,
    });

    return NextResponse.json({
      ok: true,
      provider: revenueResult.provider,
      verifiedMonthlyRevenueUsd: revenueResult.verifiedMonthlyRevenueUsd,
      starterCapUsdc: revenueResult.starterCapUsdc,
      isSandbox: revenueResult.isSandbox,
      revenueToken,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Revenue verification failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
