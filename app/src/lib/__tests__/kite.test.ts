import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeRevenueSplit } from "@/lib/kite-program";
import { scoreStartupSite, validateUnderwriteUrl } from "@/lib/underwrite";
import {
  isPrivateIpAddress,
  signGateToken,
  verifyGateToken,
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
