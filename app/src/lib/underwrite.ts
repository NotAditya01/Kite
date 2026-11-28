export interface UnderwriteSignal {
  label: string;
  detail: string;
  points: number;
  maxPoints: number;
  passed: boolean;
}

export interface UnderwriteScoreResult {
  score: number;
  suggestedLimitUsdc: number;
  signals: UnderwriteSignal[];
  rationale: string;
}

export const MIN_CREDIT_LIMIT_USDC = 1_000;
export const MAX_CREDIT_LIMIT_USDC = 10_000;
export const CREDIT_LIMIT_STEP_USDC = 500;

const PRODUCT_KEYWORDS = [
  "platform",
  "workspace",
  "workflow",
  "api",
  "sdk",
  "deploy",
  "cloud",
  "analytics",
  "automation",
  "dashboard",
  "developers",
  "teams",
  "software",
  "saas",
  "infrastructure",
  "product",
  "integrations",
  "customers",
  "ai",
  "email",
  "issues",
  "projects",
];

const PRICING_TIER_KEYWORDS = [
  "free",
  "hobby",
  "starter",
  "basic",
  "standard",
  "pro",
  "plus",
  "growth",
  "team",
  "business",
  "scale",
  "enterprise",
  "custom",
];

const RECURRING_BILLING_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "monthly cadence", regex: /(\/\s*(mo|month)\b|\bper\s+month\b|\bmonthly\b)/i },
  { label: "annual billing", regex: /(\/\s*(yr|year)\b|\bbilled\s+(annually|yearly)\b|\bannual(ly)?\b|\byearly\b)/i },
  { label: "seat-based pricing", regex: /(\/\s*(user|seat|member)\b|\bper\s+(user|seat|member)\b)/i },
  { label: "subscription model", regex: /\b(subscription|recurring|auto-renew|plan|plans)\b/i },
  { label: "usage metering", regex: /\b(usage[- ]based|pay[- ]as[- ]you[- ]go|overage|credits|requests?\s*\/\s*mo|emails?\s*\/\s*mo)\b/i },
  { label: "self-serve checkout", regex: /\b(start\s+free|get\s+started|free\s+trial|upgrade|subscribe|checkout|billing|invoice|credit\s+card)\b/i },
];

const TRUST_DOCS_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "documentation", regex: /\b(docs|documentation|api\s+reference|guides|changelog)\b/i },
  { label: "security & compliance", regex: /\b(soc\s*2|soc2|gdpr|hipaa|iso\s*27001|security|encryption|audit\s+log)\b/i },
  { label: "enterprise auth", regex: /\b(sso|saml|scim|rbac|role[- ]based|2fa|mfa)\b/i },
  { label: "reliability & SLA", regex: /\b(sla|uptime|99\.9|status\s+page|dedicated\s+support|priority\s+support)\b/i },
  { label: "legal & support", regex: /\b(privacy\s+policy|terms\s+of\s+service|help\s+center|support|contact\s+sales)\b/i },
];

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split(".");
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : -1));
  if (nums.some((n) => n < 0 || n > 255)) return false;

  const [a, b, c] = nums;
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 (TEST-NET-1)
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmarking)
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 (TEST-NET-2)
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 (TEST-NET-3)
  if (a >= 224) return true; // 224.0.0.0/4 (multicast) & 240.0.0.0/4 (reserved)
  return false;
}

function isPrivateOrLocalIpv6(hostname: string): boolean {
  const clean = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!clean.includes(":")) return false;
  if (clean === "::1" || clean === "::") return true;
  if (clean.startsWith("fc") || clean.startsWith("fd")) return true; // Unique local fc00::/7
  if (
    clean.startsWith("fe8") ||
    clean.startsWith("fe9") ||
    clean.startsWith("fea") ||
    clean.startsWith("feb")
  ) {
    return true; // Link-local fe80::/10
  }
  if (clean.startsWith("ff")) return true; // Multicast ff00::/8
  const mappedV4 = clean.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mappedV4 && isPrivateIpv4(mappedV4[1])) {
    return true;
  }
  const mappedV4Hex = clean.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (mappedV4Hex) {
    const hi = parseInt(mappedV4Hex[1], 16);
    const lo = parseInt(mappedV4Hex[2], 16);
    const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
    if (isPrivateIpv4(ipv4)) return true;
  }
  return false;
}

export function validateUnderwriteUrl(
  rawUrl: string
): { ok: true; url: URL } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: "Enter a startup website or pricing URL." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: "Invalid URL format. Use a full https:// or http:// URL.",
    };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return {
      ok: false,
      error: "Only http:// and https:// URLs are allowed.",
    };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      error: "URLs with embedded credentials are not allowed.",
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    isPrivateIpv4(hostname) ||
    isPrivateOrLocalIpv6(hostname)
  ) {
    return {
      ok: false,
      error:
        "Localhost, .local, and private network URLs are blocked for security.",
    };
  }

  if (!hostname.includes(".")) {
    return {
      ok: false,
      error: "Provide a public domain name (e.g. https://linear.app/pricing).",
    };
  }

  return { ok: true, url: parsed };
}

function extractPrices(markdown: string): number[] {
  const matches = new Set<number>();
  const priceRegex =
    /(?:\$|USD\s*)(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\b/gi;

  let match: RegExpExecArray | null = priceRegex.exec(markdown);
  while (match !== null) {
    const rawNum = Number(match[1].replace(/,/g, ""));
    if (Number.isFinite(rawNum) && rawNum >= 1 && rawNum <= 50_000) {
      matches.add(rawNum);
    }
    match = priceRegex.exec(markdown);
  }

  return Array.from(matches).sort((a, b) => a - b);
}

function extractTierNames(markdown: string): string[] {
  const found: string[] = [];
  for (const tier of PRICING_TIER_KEYWORDS) {
    const regex = new RegExp(`\\b${tier}\\b`, "i");
    if (regex.test(markdown)) {
      found.push(tier.charAt(0).toUpperCase() + tier.slice(1));
    }
  }
  return found;
}

function mapScoreToLimitUsdc(score: number): number {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const span = MAX_CREDIT_LIMIT_USDC - MIN_CREDIT_LIMIT_USDC;
  const raw = MIN_CREDIT_LIMIT_USDC + (clamped / 100) * span;
  const stepped =
    Math.round(raw / CREDIT_LIMIT_STEP_USDC) * CREDIT_LIMIT_STEP_USDC;
  return Math.max(
    MIN_CREDIT_LIMIT_USDC,
    Math.min(MAX_CREDIT_LIMIT_USDC, stepped)
  );
}

/**
 * Deterministic underwriting scorer that inspects scraped startup markdown
 * and produces a transparent 0-100 score, itemized signals, rationale, and
 * suggested kUSDC credit limit ($1,000-$10,000 in $500 steps).
 */
export function scoreStartupSite(
  markdown: string,
  sourceUrl: string
): UnderwriteScoreResult {
  const normalized = markdown.replace(/\r\n/g, "\n").trim();
  const plainText = normalized
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`|~-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const words = plainText ? plainText.split(" ").filter(Boolean) : [];
  const wordCount = words.length;
  const headingMatches = normalized.match(/^#{1,3}\s+\S+/gm) ?? [];
  const headingCount = headingMatches.length;

  let hostname = sourceUrl;
  let isHttps = false;
  try {
    const parsed = new URL(sourceUrl);
    hostname = parsed.hostname.replace(/^www\./, "");
    isHttps = parsed.protocol === "https:";
  } catch {
    // Keep raw sourceUrl fallback
  }

  // 1. Live product clarity (0-20 pts)
  const matchedProductKeywords = PRODUCT_KEYWORDS.filter((kw) =>
    new RegExp(`\\b${kw}\\b`, "i").test(plainText)
  );
  let clarityPoints = 0;
  if (
    wordCount >= 180 &&
    headingCount >= 2 &&
    matchedProductKeywords.length >= 2
  ) {
    clarityPoints = 20;
  } else if (wordCount >= 100 && matchedProductKeywords.length >= 2) {
    clarityPoints = 15;
  } else if (
    wordCount >= 60 &&
    (headingCount >= 1 || matchedProductKeywords.length >= 1)
  ) {
    clarityPoints = 10;
  } else if (wordCount >= 25) {
    clarityPoints = 5;
  }

  const claritySignal: UnderwriteSignal = {
    label: "Live product clarity",
    detail:
      wordCount >= 60
        ? `${wordCount.toLocaleString()} words, ${headingCount} headings, and ${matchedProductKeywords.length} product terms on ${hostname}.`
        : `Sparse page content (${wordCount} words detected) — limited product positioning.`,
    points: clarityPoints,
    maxPoints: 20,
    passed: clarityPoints >= 12,
  };

  // 2. Pricing tier structure (0-25 pts)
  const tiers = extractTierNames(plainText);
  const hasPricingKeyword = /\b(pricing|plans?|tiers?|compare\s+plans)\b/i.test(
    plainText
  );
  let tierPoints = 0;
  if (tiers.length >= 3) {
    tierPoints = 25;
  } else if (tiers.length === 2 && hasPricingKeyword) {
    tierPoints = 20;
  } else if (tiers.length === 2) {
    tierPoints = 16;
  } else if (tiers.length === 1 && hasPricingKeyword) {
    tierPoints = 10;
  } else if (tiers.length === 1 || hasPricingKeyword) {
    tierPoints = 6;
  }

  const tierSignal: UnderwriteSignal = {
    label: "Pricing tier architecture",
    detail:
      tiers.length > 0
        ? `Detected ${tiers.length} tier${tiers.length === 1 ? "" : "s"} (${tiers.slice(0, 4).join(", ")}${tiers.length > 4 ? ", ..." : ""}).`
        : "No structured SaaS plan tiers (Starter, Pro, Enterprise) detected.",
    points: tierPoints,
    maxPoints: 25,
    passed: tierPoints >= 16,
  };

  // 3. Dollar amount detection (0-20 pts)
  const prices = extractPrices(normalized);
  const formattedPrices = prices
    .slice(0, 4)
    .map((p) => `$${Number.isInteger(p) ? p.toLocaleString() : p.toFixed(2)}`);
  const highestPrice = prices.length > 0 ? prices[prices.length - 1] : 0;

  let pricePoints = 0;
  if (prices.length >= 3 || (prices.length >= 2 && highestPrice >= 20)) {
    pricePoints = 20;
  } else if (prices.length === 2) {
    pricePoints = 16;
  } else if (prices.length === 1 && highestPrice >= 15) {
    pricePoints = 12;
  } else if (prices.length === 1) {
    pricePoints = 8;
  }

  const priceSignal: UnderwriteSignal = {
    label: "Published USD pricing",
    detail:
      prices.length > 0
        ? `Found ${prices.length} positive price point${prices.length === 1 ? "" : "s"} (${formattedPrices.join(", ")}${prices.length > 4 ? ", ..." : ""}).`
        : "No explicit USD pricing figures found on the scraped page.",
    points: pricePoints,
    maxPoints: 20,
    passed: pricePoints >= 12,
  };

  // 4. Recurring & billing signals (0-20 pts)
  const matchedBilling = RECURRING_BILLING_PATTERNS.filter((p) =>
    p.regex.test(normalized)
  ).map((p) => p.label);

  let billingPoints = 0;
  if (matchedBilling.length >= 4) {
    billingPoints = 20;
  } else if (matchedBilling.length === 3) {
    billingPoints = 17;
  } else if (matchedBilling.length === 2) {
    billingPoints = 12;
  } else if (matchedBilling.length === 1) {
    billingPoints = 6;
  }

  const billingSignal: UnderwriteSignal = {
    label: "Recurring revenue & billing",
    detail:
      matchedBilling.length > 0
        ? `Confirmed ${matchedBilling.slice(0, 3).join(", ")}${matchedBilling.length > 3 ? ` (+${matchedBilling.length - 3} more)` : ""}.`
        : "No recurring subscription, seat-based, or self-serve billing cues found.",
    points: billingPoints,
    maxPoints: 20,
    passed: billingPoints >= 12,
  };

  // 5. Docs & trust presence (0-15 pts)
  const matchedTrust = TRUST_DOCS_PATTERNS.filter((p) =>
    p.regex.test(normalized)
  ).map((p) => p.label);

  let trustPoints = 0;
  if (matchedTrust.length >= 4 || (matchedTrust.length >= 3 && isHttps)) {
    trustPoints = 15;
  } else if (matchedTrust.length >= 2) {
    trustPoints = 11;
  } else if (matchedTrust.length === 1 && isHttps) {
    trustPoints = 8;
  } else if (matchedTrust.length === 1 || isHttps) {
    trustPoints = 4;
  }

  const trustSignal: UnderwriteSignal = {
    label: "Docs, security & trust",
    detail:
      matchedTrust.length > 0
        ? `${isHttps ? "HTTPS verified · " : ""}Signals: ${matchedTrust.slice(0, 3).join(", ")}.`
        : isHttps
          ? "HTTPS verified, but limited docs, SLA, or security compliance signals."
          : "No HTTPS or trust/documentation cues detected.",
    points: trustPoints,
    maxPoints: 15,
    passed: trustPoints >= 10,
  };

  const signals: UnderwriteSignal[] = [
    claritySignal,
    tierSignal,
    priceSignal,
    billingSignal,
    trustSignal,
  ];

  const score = Math.max(
    0,
    Math.min(
      100,
      signals.reduce((acc, s) => acc + s.points, 0)
    )
  );
  const suggestedLimitUsdc = mapScoreToLimitUsdc(score);
  const passedCount = signals.filter((s) => s.passed).length;

  const tierSummary =
    prices.length > 0 && tiers.length > 0
      ? `with ${tiers.length} commercial tiers and published USD pricing (${formattedPrices.slice(0, 2).join(", ")})`
      : prices.length > 0
        ? `with published pricing (${formattedPrices.slice(0, 2).join(", ")})`
        : tiers.length > 0
          ? `with ${tiers.length} plan tiers but limited public dollar pricing`
          : "with limited public pricing or recurring billing telemetry";

  const riskBand =
    score >= 80
      ? "strong SaaS monetization"
      : score >= 55
        ? "moderate commercial traction"
        : "early-stage monetization signals";

  const rationale = `${hostname} scored ${score}/100 (${passedCount}/${signals.length} underwriting checks passed), showing ${riskBand} ${tierSummary}. Suggested Devnet credit line: $${suggestedLimitUsdc.toLocaleString()} kUSDC.`;

  return {
    score,
    suggestedLimitUsdc,
    signals,
    rationale,
  };
}
