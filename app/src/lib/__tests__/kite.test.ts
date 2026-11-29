import crypto from "node:crypto";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import bs58 from "bs58";
import { PublicKey } from "@solana/web3.js";
import { computeRevenueSplit } from "@/lib/kite-program";
import { checkRateLimit } from "@/lib/rate-limit";
import { scoreStartupSite, validateUnderwriteUrl } from "@/lib/underwrite";
import {
  domainHostMatches,
  isPrivateIpAddress,
  signGateToken,
  verifyGateToken,
  verifyWalletUnderwriteSignature,
} from "@/lib/verification";

describe("computeRevenueSplit", () => {
  it("computes an 80/20 split accurately when debt exceeds lender share", () => {
    const { lenderShare, merchantShare } = computeRevenueSplit(
      100_000_000n, // 100 USDC
      525_000_000n, // 525 USDC remaining debt
      2000 // 20% repayment_bps
    );
    assert.equal(lenderShare, 20_000_000n);
    assert.equal(merchantShare, 80_000_000n);
  });

  it("enforces exact payoff cap when raw lender share exceeds remainingDebt", () => {
    const { lenderShare, merchantShare } = computeRevenueSplit(
      100_000_000n, // 100 USDC (raw 20% = 20 USDC)
      10_000_000n, // 10 USDC remaining debt
      2000
    );
    assert.equal(lenderShare, 10_000_000n);
    assert.equal(merchantShare, 90_000_000n);
  });

  it("routes 100% pass-through to merchant when remainingDebt is 0", () => {
    const { lenderShare, merchantShare } = computeRevenueSplit(
      250_000_000n,
      0n,
      2000
    );
    assert.equal(lenderShare, 0n);
    assert.equal(merchantShare, 250_000_000n);
  });
});

describe("validateUnderwriteUrl & SSRF guards", () => {
  it("accepts valid public HTTPS and HTTP URLs", () => {
    const res = validateUnderwriteUrl("https://linear.app/pricing");
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.url.hostname, "linear.app");
    }
  });

  it("blocks non-HTTP protocols and embedded credentials", () => {
    assert.equal(validateUnderwriteUrl("file:///etc/passwd").ok, false);
    assert.equal(validateUnderwriteUrl("ftp://example.com/pricing").ok, false);
    assert.equal(validateUnderwriteUrl("javascript:alert(1)").ok, false);
    assert.equal(
      validateUnderwriteUrl("https://user:pass@example.com/pricing").ok,
      false
    );
  });

  it("blocks localhost, .local, .internal, and private/reserved IPv4/IPv6 ranges", () => {
    const blockedUrls = [
      "http://localhost:3000",
      "http://sub.localhost/test",
      "http://printer.local",
      "http://metadata.internal",
      "http://127.0.0.1/admin",
      "http://10.0.0.1/",
      "http://172.16.5.4/",
      "http://192.168.1.1/",
      "http://169.254.169.254/latest/meta-data/",
      "http://100.64.0.1/",
      "http://192.0.2.10/",
      "http://198.18.0.1/",
      "http://198.51.100.5/",
      "http://203.0.113.9/",
      "http://224.0.0.1/",
      "http://[::1]/",
      "http://[::ffff:127.0.0.1]/",
      "http://[::ffff:7f00:1]/",
      "http://[fc00::1]/",
      "http://[fe80::1]/",
    ];

    for (const url of blockedUrls) {
      assert.equal(
        validateUnderwriteUrl(url).ok,
        false,
        `Expected ${url} to be blocked`
      );
    }

    assert.equal(isPrivateIpAddress("192.0.2.1"), true);
    assert.equal(isPrivateIpAddress("198.19.0.1"), true);
    assert.equal(isPrivateIpAddress("198.51.100.42"), true);
    assert.equal(isPrivateIpAddress("203.0.113.7"), true);
    assert.equal(isPrivateIpAddress("224.0.0.251"), true);
    assert.equal(isPrivateIpAddress("::ffff:7f00:0001"), true);
    assert.equal(isPrivateIpAddress("8.8.8.8"), false);
  });
});

describe("scoreStartupSite", () => {
  it("scores a rich SaaS pricing page high and maps to $1,000-$10,000 in $500 steps", () => {
    const richMarkdown = `
# Acme Cloud Platform Pricing
## Plans for Modern Developer Teams
Build, deploy, and automate your cloud workflows with our developer API and SDK.
Our SaaS platform serves thousands of software customers with real-time analytics and integrations.

## Pricing Tiers
- Free: $0/mo for hobby projects
- Starter: $29/mo billed monthly or $24/mo billed annually per seat
- Pro: $99/month subscription with usage-based credits and self-serve checkout
- Enterprise: $499/mo custom plan with SSO, SAML, RBAC, SOC 2 compliance, 99.9% SLA uptime, and dedicated support.

## Documentation & Trust
Read our full API reference, docs, changelog, privacy policy, and terms of service.
Start free trial or upgrade your workspace today with a credit card invoice.
${"workflow platform automation analytics developers teams cloud software ".repeat(20)}
`;
    const result = scoreStartupSite(richMarkdown, "https://acme.dev/pricing");
    assert.ok(result.score >= 85, `Expected high score, got ${result.score}`);
    assert.ok(result.suggestedLimitUsdc >= 8_000);
    assert.ok(result.suggestedLimitUsdc <= 10_000);
    assert.equal(result.suggestedLimitUsdc % 500, 0);
    assert.equal(result.signals.length, 5);
  });

  it("scores a sparse non-commercial page low at the minimum $1,000 floor", () => {
    const sparse = "Coming soon. Under construction.";
    const result = scoreStartupSite(sparse, "http://example.com");
    assert.ok(result.score <= 20, `Expected low score, got ${result.score}`);
    assert.equal(result.suggestedLimitUsdc, 1_000);
  });
});

describe("HMAC gate tokens (signGateToken / verifyGateToken)", () => {
  const merchant = "9ka46GuVNqdLggFQAYaCyRU4MiRBwmtRoUi6Kq7pDV4f";
  const otherMerchant = "11111111111111111111111111111111";

  it("creates and verifies a valid domain gate token", () => {
    process.env.VERIFICATION_HMAC_SECRET = "test-hmac-secret-for-unit-tests";
    const token = signGateToken(merchant, "domain", {
      domain: "linear.app",
      challenge: "kite-verify=abcdef123456",
      method: "dns_txt",
      isSandbox: false,
    });

    const verified = verifyGateToken(token, merchant, "domain");
    assert.equal(verified.ok, true);
    if (verified.ok) {
      assert.equal(verified.payload.merchantAuthority, merchant);
      assert.equal(verified.payload.summary.domain, "linear.app");
    }
  });

  it("rejects tampered tokens, wrong merchant, wrong gate, and expired tokens", () => {
    process.env.VERIFICATION_HMAC_SECRET = "test-hmac-secret-for-unit-tests";
    const token = signGateToken(merchant, "domain", {
      domain: "linear.app",
      challenge: "kite-verify=abcdef123456",
      method: "dns_txt",
      isSandbox: false,
    });

    // Tampered payload
    const [payloadB64, sigB64] = token.split(".");
    const tamperedPayload =
      payloadB64.slice(0, -1) + (payloadB64.endsWith("A") ? "B" : "A");
    assert.equal(
      verifyGateToken(`${tamperedPayload}.${sigB64}`, merchant, "domain").ok,
      false
    );

    // Wrong merchant
    assert.equal(verifyGateToken(token, otherMerchant, "domain").ok, false);

    // Wrong gate
    assert.equal(verifyGateToken(token, merchant, "revenue").ok, false);

    // Expired token (ttl = -10s)
    const expiredToken = signGateToken(
      merchant,
      "kyc",
      {
        mode: "devnet_solo_kyc",
        country: "US",
        idLast4: "4821",
        verifiedSoloFounder: true,
      },
      -10
    );
    const expiredRes = verifyGateToken(expiredToken, merchant, "kyc");
    assert.equal(expiredRes.ok, false);
    if (!expiredRes.ok) {
      assert.equal(expiredRes.expired, true);
    }
  });
});

function createEd25519TestSigner(): {
  pubkey: PublicKey;
  sign: (message: string) => Buffer;
} {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const spkiDer = publicKey.export({ format: "der", type: "spki" });
  const rawPubBytes = spkiDer.subarray(spkiDer.length - 32);
  const pubkey = new PublicKey(rawPubBytes);
  return {
    pubkey,
    sign: (message: string) =>
      crypto.sign(null, Buffer.from(message, "utf8"), privateKey),
  };
}

describe("verifyWalletUnderwriteSignature", () => {
  it("accepts valid Ed25519 base58 and base64 signatures bound to pubkey, host, and timestamp", () => {
    const signer = createEd25519TestSigner();
    const host = "linear.app";
    const nowMs = 1_750_000_000_000;
    const ts = nowMs - 1_000;
    const msg = `kite-underwrite:${signer.pubkey.toBase58()}:${host}:${ts}`;
    const sigBuf = signer.sign(msg);

    const base58Res = verifyWalletUnderwriteSignature(
      signer.pubkey,
      "LINEAR.APP",
      bs58.encode(sigBuf),
      ts,
      nowMs
    );
    assert.equal(base58Res.ok, true);

    const base64Res = verifyWalletUnderwriteSignature(
      signer.pubkey,
      host,
      sigBuf.toString("base64"),
      String(ts),
      nowMs
    );
    assert.equal(base64Res.ok, true);

    // Slight future clock skew within 30s tolerance is allowed
    const slightFutureTs = nowMs + 15_000;
    const slightFutureMsg = `kite-underwrite:${signer.pubkey.toBase58()}:${host}:${slightFutureTs}`;
    const slightFutureRes = verifyWalletUnderwriteSignature(
      signer.pubkey,
      host,
      bs58.encode(signer.sign(slightFutureMsg)),
      slightFutureTs,
      nowMs
    );
    assert.equal(slightFutureRes.ok, true);
  });

  it("rejects tampered signatures, wrong merchant pubkey, and wrong target host", () => {
    const signer = createEd25519TestSigner();
    const otherSigner = createEd25519TestSigner();
    const nowMs = 1_750_000_000_000;
    const ts = nowMs - 5_000;
    const host = "linear.app";
    const msg = `kite-underwrite:${signer.pubkey.toBase58()}:${host}:${ts}`;
    const sigBuf = signer.sign(msg);

    // Tampered signature byte
    const tamperedBuf = Buffer.from(sigBuf);
    tamperedBuf[0] ^= 0xff;
    assert.equal(
      verifyWalletUnderwriteSignature(
        signer.pubkey,
        host,
        bs58.encode(tamperedBuf),
        ts,
        nowMs
      ).ok,
      false
    );

    // Wrong merchant pubkey
    assert.equal(
      verifyWalletUnderwriteSignature(
        otherSigner.pubkey,
        host,
        bs58.encode(sigBuf),
        ts,
        nowMs
      ).ok,
      false
    );

    // Wrong target host (replay against a different domain)
    assert.equal(
      verifyWalletUnderwriteSignature(
        signer.pubkey,
        "evil.example.com",
        bs58.encode(sigBuf),
        ts,
        nowMs
      ).ok,
      false
    );
  });

  it("rejects expired timestamps (>5m old) and future-dated timestamps (>30s skew)", () => {
    const signer = createEd25519TestSigner();
    const host = "linear.app";
    const nowMs = 1_750_000_000_000;

    // Expired (> 5 minutes old)
    const expiredTs = nowMs - (5 * 60 * 1000 + 1_000);
    const expiredMsg = `kite-underwrite:${signer.pubkey.toBase58()}:${host}:${expiredTs}`;
    const expiredRes = verifyWalletUnderwriteSignature(
      signer.pubkey,
      host,
      bs58.encode(signer.sign(expiredMsg)),
      expiredTs,
      nowMs
    );
    assert.equal(expiredRes.ok, false);

    // Future-dated (> 30s skew)
    const futureTs = nowMs + 31_000;
    const futureMsg = `kite-underwrite:${signer.pubkey.toBase58()}:${host}:${futureTs}`;
    const futureRes = verifyWalletUnderwriteSignature(
      signer.pubkey,
      host,
      bs58.encode(signer.sign(futureMsg)),
      futureTs,
      nowMs
    );
    assert.equal(futureRes.ok, false);
  });
});

describe("domainHostMatches", () => {
  it("matches normalized apex/www hostnames and rejects mismatched or spoofed domains", () => {
    assert.equal(domainHostMatches("linear.app", "linear.app"), true);
    assert.equal(domainHostMatches("linear.app", "www.linear.app"), true);
    assert.equal(domainHostMatches("www.Linear.App", "LINEAR.APP"), true);

    assert.equal(domainHostMatches("linear.app", "vercel.com"), false);
    assert.equal(domainHostMatches("linear.app", "sub.linear.app"), false);
    assert.equal(domainHostMatches("linear.app", "evil-linear.app"), false);
    assert.equal(domainHostMatches("linear.app", "linear.app.evil.com"), false);
    assert.equal(domainHostMatches("", "linear.app"), false);
  });
});

describe("checkRateLimit", () => {
  it("allows initial requests, blocks rapid repeats with Retry-After, and isolates namespaces/keys", () => {
    const ns = `test-rl-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const first = checkRateLimit(ns, ["ip:1.2.3.4", "pk:merchantA"], 5_000);
    assert.equal(first.allowed, true);

    // Same IP blocked
    const repeatIp = checkRateLimit(ns, ["ip:1.2.3.4", "pk:merchantB"], 5_000);
    assert.equal(repeatIp.allowed, false);
    if (!repeatIp.allowed) {
      assert.ok(repeatIp.retryAfterSec >= 1);
    }

    // Same pubkey from another IP also blocked
    const repeatPk = checkRateLimit(ns, ["ip:5.6.7.8", "pk:merchantA"], 5_000);
    assert.equal(repeatPk.allowed, false);

    // Different IP & pubkey allowed
    const otherUser = checkRateLimit(ns, ["ip:9.9.9.9", "pk:merchantC"], 5_000);
    assert.equal(otherUser.allowed, true);

    // Different namespace allowed for same keys
    const otherNs = checkRateLimit(
      `${ns}-other`,
      ["ip:1.2.3.4", "pk:merchantA"],
      5_000
    );
    assert.equal(otherNs.allowed, true);
  });

  it("allows requests again once the sliding window elapses", async () => {
    const ns = `test-rl-win-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const first = checkRateLimit(ns, ["ip:2.2.2.2"], 30);
    assert.equal(first.allowed, true);

    const blocked = checkRateLimit(ns, ["ip:2.2.2.2"], 30);
    assert.equal(blocked.allowed, false);

    await new Promise((resolve) => setTimeout(resolve, 45));

    const afterWindow = checkRateLimit(ns, ["ip:2.2.2.2"], 30);
    assert.equal(afterWindow.allowed, true);
  });
});
