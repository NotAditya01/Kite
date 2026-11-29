import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { signGateToken } from "@/lib/verification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VERIFY_KYC_RATE_LIMIT_MS = 5_000;

interface KycVerifyBody {
  merchantAuthority?: unknown;
  fullName?: unknown;
  country?: unknown;
  idLast4?: unknown;
  pollarAccessToken?: unknown;
}

async function checkPollarKycRequirements(
  pollarAccessToken: string
): Promise<boolean> {
  const secretKey = process.env.POLLAR_SECRET_KEY?.trim();
  if (!secretKey) {
    return false;
  }

  const baseUrl =
    process.env.POLLAR_API_BASE_URL?.trim().replace(/\/+$/, "") ||
    "https://server.api.pollar.xyz";

  try {
    const res = await fetch(`${baseUrl}/v3/tokens/verify`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ token: pollarAccessToken }),
      signal: AbortSignal.timeout(5_000),
    });

    if (res.status === 503 || !res.ok) {
      return false;
    }

    try {
      const data = (await res.json()) as {
        valid?: boolean;
        ok?: boolean;
      } | null;
      if (
        !data ||
        typeof data !== "object" ||
        data.valid === false ||
        data.ok === false
      ) {
        return false;
      }
    } catch {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    let body: KycVerifyBody;
    try {
      body = (await request.json()) as KycVerifyBody;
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
      "verify-kyc",
      [`ip:${clientIp}`, `pk:${merchantAuthority}`],
      VERIFY_KYC_RATE_LIMIT_MS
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

    const fullName =
      typeof body.fullName === "string" ? body.fullName.trim() : "";
    if (fullName.length < 2) {
      return NextResponse.json(
        { ok: false, error: "Full name must be at least 2 characters." },
        { status: 400 }
      );
    }

    const country =
      typeof body.country === "string" ? body.country.trim() : "";
    if (country.length < 2) {
      return NextResponse.json(
        { ok: false, error: "Country must be at least 2 characters." },
        { status: 400 }
      );
    }

    const idLast4 =
      typeof body.idLast4 === "string" ? body.idLast4.trim().toUpperCase() : "";
    if (!/^[A-Z0-9]{4}$/.test(idLast4)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Government ID last 4 must be exactly 4 alphanumeric characters.",
        },
        { status: 400 }
      );
    }

    const pollarToken =
      typeof body.pollarAccessToken === "string"
        ? body.pollarAccessToken.trim()
        : "";
    body.pollarAccessToken = undefined;

    let mode: "pollar" | "devnet_solo_kyc" = "devnet_solo_kyc";
    if (pollarToken) {
      const pollarOk = await checkPollarKycRequirements(pollarToken);
      if (pollarOk) {
        mode = "pollar";
      }
    }

    const kycToken = signGateToken(merchantAuthority, "kyc", {
      mode,
      country,
      idLast4,
      verifiedSoloFounder: true,
    });

    return NextResponse.json({
      ok: true,
      mode,
      kycToken,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Personal KYC verification failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
