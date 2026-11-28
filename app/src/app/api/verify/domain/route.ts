import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import {
  computeDomainChallenge,
  normalizeAndValidateDomain,
  signGateToken,
  verifyLiveDomainOwnership,
} from "@/lib/verification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface DomainVerifyBody {
  merchantAuthority?: unknown;
  domain?: unknown;
  mode?: unknown;
}

export async function POST(request: Request) {
  try {
    let body: DomainVerifyBody;
    try {
      body = (await request.json()) as DomainVerifyBody;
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

    if (typeof body.domain !== "string" || !body.domain.trim()) {
      return NextResponse.json(
        { ok: false, error: "Missing required field: domain" },
        { status: 400 }
      );
    }

    const domainCheck = normalizeAndValidateDomain(body.domain);
    if (!domainCheck.ok) {
      return NextResponse.json(
        { ok: false, error: domainCheck.error },
        { status: 400 }
      );
    }

    const domain = domainCheck.hostname;
    const mode = body.mode === "sandbox" ? "sandbox" : "live";
    const challenge = computeDomainChallenge(merchantAuthority, domain);

    if (mode === "sandbox") {
      const domainToken = signGateToken(merchantAuthority, "domain", {
        domain,
        challenge,
        method: "sandbox",
        isSandbox: true,
      });

      return NextResponse.json({
        ok: true,
        verified: true,
        challenge,
        method: "sandbox",
        domain,
        isSandbox: true,
        domainToken,
      });
    }

    const liveResult = await verifyLiveDomainOwnership(
      merchantAuthority,
      domain
    );

    if (liveResult.verified && liveResult.method) {
      const domainToken = signGateToken(merchantAuthority, "domain", {
        domain,
        challenge: liveResult.challenge,
        method: liveResult.method,
        isSandbox: false,
      });

      return NextResponse.json({
        ok: true,
        verified: true,
        challenge: liveResult.challenge,
        method: liveResult.method,
        domain,
        isSandbox: false,
        domainToken,
      });
    }

    return NextResponse.json({
      ok: true,
      verified: false,
      challenge: liveResult.challenge,
      domain,
      isSandbox: false,
      instructions: liveResult.instructions,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Domain verification failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
