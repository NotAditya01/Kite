import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import bs58 from "bs58";
import type { PublicKey } from "@solana/web3.js";
import { validateUnderwriteUrl } from "@/lib/underwrite";

export type GateType = "domain" | "revenue" | "kyc";

export type RevenueProvider =
  | "dodo"
  | "stripe"
  | "lemonsqueezy"
  | "polar"
  | "sandbox";

export const VALID_REVENUE_PROVIDERS: readonly RevenueProvider[] = [
  "dodo",
  "stripe",
  "lemonsqueezy",
  "polar",
  "sandbox",
] as const;

export type DomainVerificationMethod =
  | "dns_txt"
  | "well_known"
  | "meta_tag"
  | "sandbox";

export interface DomainGateSummary {
  domain: string;
  challenge: string;
  method: DomainVerificationMethod;
  isSandbox: boolean;
}

export interface RevenueGateSummary {
  provider: RevenueProvider;
  verifiedMonthlyRevenueUsd: number;
  starterCapUsdc: number;
  isSandbox: boolean;
}

export interface KycGateSummary {
  mode: "pollar" | "devnet_solo_kyc";
  country: string;
  idLast4: string;
  verifiedSoloFounder: true;
}

export interface GateSummaryMap {
  domain: DomainGateSummary;
  revenue: RevenueGateSummary;
  kyc: KycGateSummary;
}

export interface GateTokenPayload<G extends GateType = GateType> {
  v: 1;
  merchantAuthority: string;
  gate: G;
  summary: GateSummaryMap[G];
  iat: number;
  exp: number;
}

const GATE_TOKEN_TTL_SECONDS = 3600; // 1 hour

function getHmacSecret(): string {
  const secret =
    process.env.VERIFICATION_HMAC_SECRET?.trim() ||
    process.env.KITE_ADMIN_SECRET_KEY?.trim();
  if (!secret) {
    throw new Error(
      "VERIFICATION_HMAC_SECRET or KITE_ADMIN_SECRET_KEY must be configured in app/.env.local"
    );
  }
  return secret;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecodeToBuffer(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, "base64");
}

/**
 * Signs a stateless HMAC-SHA256 verification gate token (1-hour TTL)
 * bound to a specific merchantAuthority and gate type.
 */
export function signGateToken<G extends GateType>(
  merchantAuthority: string,
  gate: G,
  summary: GateSummaryMap[G],
  ttlSeconds: number = GATE_TOKEN_TTL_SECONDS
): string {
  const secret = getHmacSecret();
  const now = Math.floor(Date.now() / 1000);
  const payload: GateTokenPayload<G> = {
    v: 1,
    merchantAuthority,
    gate,
    summary,
    iat: now,
    exp: now + ttlSeconds,
  };

  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest();
  const encodedSig = base64UrlEncode(sig);
  return `${encodedPayload}.${encodedSig}`;
}

export type VerifyGateTokenResult<G extends GateType> =
  | { ok: true; payload: GateTokenPayload<G> }
  | { ok: false; error: string; expired?: boolean };

/**
 * Verifies a stateless HMAC-SHA256 gate token, ensuring signature integrity,
 * non-expiration, and binding to both merchantAuthority and gate.
 */
export function verifyGateToken<G extends GateType>(
  token: unknown,
  expectedMerchantAuthority: string,
  expectedGate: G
): VerifyGateTokenResult<G> {
  if (typeof token !== "string" || !token.trim()) {
    return {
      ok: false,
      error: `Missing ${expectedGate} verification token.`,
    };
  }

  const parts = token.trim().split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return {
      ok: false,
      error: `Malformed ${expectedGate} verification token.`,
    };
  }

  let secret: string;
  try {
    secret = getHmacSecret();
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Verification secret unset.",
    };
  }

  const [encodedPayload, encodedSig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest();

  let providedSig: Buffer;
  try {
    providedSig = base64UrlDecodeToBuffer(encodedSig);
  } catch {
    return {
      ok: false,
      error: `Invalid ${expectedGate} token signature encoding.`,
    };
  }

  if (
    providedSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(providedSig, expectedSig)
  ) {
    return {
      ok: false,
      error: `Invalid ${expectedGate} verification token signature.`,
    };
  }

  let parsed: unknown;
  try {
    const json = base64UrlDecodeToBuffer(encodedPayload).toString("utf8");
    parsed = JSON.parse(json);
  } catch {
    return {
      ok: false,
      error: `Corrupted ${expectedGate} verification token payload.`,
    };
  }

  if (!parsed || typeof parsed !== "object") {
    return {
      ok: false,
      error: `Invalid ${expectedGate} verification token payload.`,
    };
  }

  const payload = parsed as GateTokenPayload<G>;

  if (payload.gate !== expectedGate) {
    return {
      ok: false,
      error: `Token gate mismatch: expected "${expectedGate}".`,
    };
  }

  if (payload.merchantAuthority !== expectedMerchantAuthority) {
    return {
      ok: false,
      error: `${expectedGate} token is bound to a different merchant wallet.`,
    };
  }

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp <= now) {
    return {
      ok: false,
      expired: true,
      error: `${expectedGate} verification token has expired. Please re-verify.`,
    };
  }

  if (!payload.summary || typeof payload.summary !== "object") {
    return {
      ok: false,
      error: `${expectedGate} verification token is missing verified summary.`,
    };
  }

  return { ok: true, payload };
}

// ---------------------------------------------------------------------------
// SSRF-Safe Domain Ownership Verification
// ---------------------------------------------------------------------------

export function isPrivateIpAddress(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) {
    const parts = ip.split(".").map(Number);
    const [a, b, c] = parts;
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
  if (family === 6) {
    const clean = ip.toLowerCase();
    if (clean === "::1" || clean === "::") return true;
    if (clean.startsWith("fc") || clean.startsWith("fd")) return true;
    if (
      clean.startsWith("fe8") ||
      clean.startsWith("fe9") ||
      clean.startsWith("fea") ||
      clean.startsWith("feb")
    ) {
      return true;
    }
    if (clean.startsWith("ff")) return true; // Multicast ff00::/8
    const mappedV4 = clean.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mappedV4) return isPrivateIpAddress(mappedV4[1]);
    const mappedV4Hex = clean.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedV4Hex) {
      const hi = parseInt(mappedV4Hex[1], 16);
      const lo = parseInt(mappedV4Hex[2], 16);
      const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateIpAddress(ipv4);
    }
    return false;
  }
  return true;
}

/**
 * Validates and normalizes a domain or URL using the SSRF guards from
 * `validateUnderwriteUrl`. Returns the normalized bare hostname (no www., lowercase).
 */
export function normalizeAndValidateDomain(
  rawDomain: string
): { ok: true; hostname: string } | { ok: false; error: string } {
  const trimmed = rawDomain.trim();
  if (!trimmed) {
    return { ok: false, error: "Enter a domain name (e.g. yourstartup.com)." };
  }

  const candidateUrl = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  const validation = validateUnderwriteUrl(candidateUrl);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const hostname = validation.url.hostname.toLowerCase().replace(/^www\./, "");
  if (!hostname || !hostname.includes(".") || /[^a-z0-9.-]/.test(hostname)) {
    return {
      ok: false,
      error: "Provide a valid public domain name (e.g. yourstartup.com).",
    };
  }

  if (net.isIP(hostname) !== 0) {
    return {
      ok: false,
      error: "Raw IP addresses cannot be used for domain ownership verification.",
    };
  }

  return { ok: true, hostname };
}

/**
 * Computes deterministic domain challenge:
 * kite-verify=<first 12 hex chars of sha256(merchantAuthority + ":" + normalizedHostname)>
 */
export function computeDomainChallenge(
  merchantAuthority: string,
  normalizedHostname: string
): string {
  const digest = crypto
    .createHash("sha256")
    .update(`${merchantAuthority}:${normalizedHostname.toLowerCase()}`)
    .digest("hex");
  return `kite-verify=${digest.slice(0, 12)}`;
}

async function assertHostnameResolvesPublic(hostname: string): Promise<boolean> {
  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records.length) return false;
    return records.every((rec) => !isPrivateIpAddress(rec.address));
  } catch {
    return false;
  }
}

async function readResponseTextCapped(
  res: Response,
  maxBytes: number
): Promise<string> {
  if (!res.body) {
    return (await res.text()).slice(0, maxBytes);
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (totalBytes < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - totalBytes;
      if (value.byteLength <= remaining) {
        chunks.push(value);
        totalBytes += value.byteLength;
      } else {
        chunks.push(value.subarray(0, remaining));
        totalBytes += remaining;
        await reader.cancel().catch(() => undefined);
        break;
      }
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(combined);
}

async function safeFetchText(
  urlStr: string,
  timeoutMs = 7_000,
  maxBytes = 200_000
): Promise<string | null> {
  const check = validateUnderwriteUrl(urlStr);
  if (!check.ok) return null;

  const isPublic = await assertHostnameResolvesPublic(check.url.hostname);
  if (!isPublic) return null;

  try {
    const res = await fetch(check.url.toString(), {
      method: "GET",
      redirect: "manual",
      headers: {
        "User-Agent": "KiteProtocol-DomainVerifier/1.0",
        Accept: "text/plain,text/html,*/*;q=0.8",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    // Follow at most 1 safe HTTPS redirect (e.g., apex -> www)
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) return null;
      let redirected: URL;
      try {
        redirected = new URL(location, check.url);
      } catch {
        return null;
      }
      const redirCheck = validateUnderwriteUrl(redirected.toString());
      if (!redirCheck.ok || redirCheck.url.protocol !== "https:") return null;
      const redirPublic = await assertHostnameResolvesPublic(
        redirCheck.url.hostname
      );
      if (!redirPublic) return null;

      const res2 = await fetch(redirCheck.url.toString(), {
        method: "GET",
        redirect: "manual",
        headers: {
          "User-Agent": "KiteProtocol-DomainVerifier/1.0",
          Accept: "text/plain,text/html,*/*;q=0.8",
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res2.ok) return null;
      return await readResponseTextCapped(res2, maxBytes);
    }

    if (!res.ok) return null;
    return await readResponseTextCapped(res, maxBytes);
  } catch {
    return null;
  }
}

function htmlHasKiteVerifyMeta(html: string, challenge: string): boolean {
  const metaTagRegex = /<meta\b[^>]*>/gi;
  const matches = html.match(metaTagRegex);
  if (!matches) return false;

  for (const tag of matches) {
    const nameMatch = tag.match(/\bname\s*=\s*["']([^"']+)["']/i);
    if (!nameMatch || nameMatch[1].trim().toLowerCase() !== "kite-verify") {
      continue;
    }
    const contentMatch = tag.match(/\bcontent\s*=\s*["']([^"']+)["']/i);
    if (contentMatch && contentMatch[1].trim() === challenge) {
      return true;
    }
  }
  return false;
}

export interface LiveDomainCheckResult {
  verified: boolean;
  domain: string;
  challenge: string;
  method?: Exclude<DomainVerificationMethod, "sandbox">;
  instructions: {
    dnsTxt: string;
    wellKnownUrl: string;
    wellKnownBody: string;
    metaTag: string;
  };
}

/**
 * Verifies live domain ownership via:
 * (1) DNS TXT records on <hostname>
 * (2) https://<hostname>/.well-known/kite.txt
 * (3) <meta name="kite-verify" content="..."> on https://<hostname>
 */
export async function verifyLiveDomainOwnership(
  merchantAuthority: string,
  normalizedHostname: string
): Promise<LiveDomainCheckResult> {
  const challenge = computeDomainChallenge(merchantAuthority, normalizedHostname);
  const instructions = {
    dnsTxt: `Add a TXT record on ${normalizedHostname} with value: ${challenge}`,
    wellKnownUrl: `https://${normalizedHostname}/.well-known/kite.txt`,
    wellKnownBody: challenge,
    metaTag: `<meta name="kite-verify" content="${challenge}" />`,
  };

  // 1. Check DNS TXT records
  try {
    const txtRecords = await dns.resolveTxt(normalizedHostname);
    for (const chunks of txtRecords) {
      const value = chunks.join("").trim();
      if (value === challenge || value.includes(challenge)) {
        return {
          verified: true,
          domain: normalizedHostname,
          challenge,
          method: "dns_txt",
          instructions,
        };
      }
    }
  } catch {
    // DNS TXT not found or lookup failed — proceed to HTTPS checks
  }

  // 2. Check https://<hostname>/.well-known/kite.txt
  const wellKnownText = await safeFetchText(
    `https://${normalizedHostname}/.well-known/kite.txt`
  );
  if (wellKnownText && wellKnownText.includes(challenge)) {
    return {
      verified: true,
      domain: normalizedHostname,
      challenge,
      method: "well_known",
      instructions,
    };
  }

  // 3. Check HTML <meta name="kite-verify" content="..."> on https://<hostname>
  const html = await safeFetchText(`https://${normalizedHostname}/`);
  if (html && htmlHasKiteVerifyMeta(html, challenge)) {
    return {
      verified: true,
      domain: normalizedHostname,
      challenge,
      method: "meta_tag",
      instructions,
    };
  }

  return {
    verified: false,
    domain: normalizedHostname,
    challenge,
    instructions,
  };
}

// ---------------------------------------------------------------------------
// Unified Read-Only Revenue Adapter (Zero Persistence / Zero PII)
// ---------------------------------------------------------------------------

/**
 * Starter Cap formula:
 * min(10_000, max(1_000, floor((verifiedMonthlyRevenueUsd * 0.5) / 500) * 500))
 */
export function computeStarterCapUsdc(verifiedMonthlyRevenueUsd: number): number {
  const safeRevenue =
    Number.isFinite(verifiedMonthlyRevenueUsd) && verifiedMonthlyRevenueUsd > 0
      ? verifiedMonthlyRevenueUsd
      : 0;
  return Math.min(
    10_000,
    Math.max(1_000, Math.floor((safeRevenue * 0.5) / 500) * 500)
  );
}

export interface RevenueVerificationResult {
  provider: RevenueProvider;
  verifiedMonthlyRevenueUsd: number;
  starterCapUsdc: number;
  isSandbox: boolean;
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const SANDBOX_MONTHLY_REVENUE_USD = 4_200;

function isWithinLast30Days(timestampInput: unknown, cutoffMs: number): boolean {
  if (typeof timestampInput === "number" && Number.isFinite(timestampInput)) {
    // Handle Unix seconds vs milliseconds
    const ms = timestampInput < 1e12 ? timestampInput * 1000 : timestampInput;
    return ms >= cutoffMs;
  }
  if (typeof timestampInput === "string" && timestampInput.trim()) {
    const parsed = Date.parse(timestampInput);
    return Number.isFinite(parsed) && parsed >= cutoffMs;
  }
  return false;
}

function toFiniteNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

async function fetchProviderJson(
  url: string,
  apiKey: string,
  extraHeaders?: Record<string, string>
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
        ...extraHeaders,
      },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Error("Could not reach revenue provider API. Please try again.");
  }

  if (response.status === 401 || response.status === 403) {
    throw new Error(
      "Revenue provider rejected the API key. Check that your read-only key is active and valid."
    );
  }

  if (!response.ok) {
    throw new Error(
      `Revenue provider API returned HTTP ${response.status}. Verify your key permissions.`
    );
  }

  try {
    return (await response.json()) as unknown;
  } catch {
    throw new Error("Revenue provider returned a non-JSON response.");
  }
}

function sumDodoLast30DaysUsd(payload: unknown, cutoffMs: number): number {
  const rows = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object"
      ? ((payload as { items?: unknown[]; data?: unknown[] }).items ??
          (payload as { data?: unknown[] }).data ??
          [])
      : [];

  let totalCents = 0;
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as Record<string, unknown>;
    const status = String(item.status ?? "").toLowerCase();
    if (status !== "succeeded" && status !== "paid" && status !== "completed") {
      continue;
    }
    const currency = String(item.currency ?? "USD").toUpperCase();
    if (currency !== "USD") continue;

    const ts = item.created_at ?? item.created ?? item.timestamp;
    if (!isWithinLast30Days(ts, cutoffMs)) continue;

    const minorAmount = toFiniteNumber(
      item.total_amount ?? item.amount ?? item.settlement_amount
    );
    if (minorAmount > 0) {
      totalCents += minorAmount;
    }
  }
  return Math.round((totalCents / 100) * 100) / 100;
}

function sumStripeLast30DaysUsd(payload: unknown, cutoffMs: number): number {
  const rows =
    payload && typeof payload === "object" && Array.isArray((payload as { data?: unknown[] }).data)
      ? (payload as { data: unknown[] }).data
      : [];

  let totalCents = 0;
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const charge = row as Record<string, unknown>;
    const status = String(charge.status ?? "").toLowerCase();
    const paid = charge.paid === true;
    if (!paid || status !== "succeeded") continue;

    const currency = String(charge.currency ?? "").toLowerCase();
    if (currency !== "usd") continue;

    if (!isWithinLast30Days(charge.created, cutoffMs)) continue;

    const gross = toFiniteNumber(charge.amount);
    const refunded = toFiniteNumber(charge.amount_refunded);
    const net = Math.max(0, gross - refunded);
    totalCents += net;
  }
  return Math.round((totalCents / 100) * 100) / 100;
}

function sumLemonSqueezyLast30DaysUsd(
  payload: unknown,
  cutoffMs: number
): number {
  const rows =
    payload && typeof payload === "object" && Array.isArray((payload as { data?: unknown[] }).data)
      ? (payload as { data: unknown[] }).data
      : [];

  let totalCents = 0;
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const attrs = (row as { attributes?: Record<string, unknown> }).attributes;
    if (!attrs || typeof attrs !== "object") continue;

    const status = String(attrs.status ?? "").toLowerCase();
    if (status !== "paid") continue;

    if (!isWithinLast30Days(attrs.created_at, cutoffMs)) continue;

    const usdCents = toFiniteNumber(attrs.total_usd);
    if (usdCents > 0) {
      totalCents += usdCents;
      continue;
    }

    const currency = String(attrs.currency ?? "").toUpperCase();
    if (currency === "USD") {
      totalCents += toFiniteNumber(attrs.total);
    }
  }
  return Math.round((totalCents / 100) * 100) / 100;
}

function sumPolarLast30DaysUsd(payload: unknown, cutoffMs: number): number {
  const rows = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object"
      ? ((payload as { items?: unknown[]; data?: unknown[] }).items ??
          (payload as { data?: unknown[] }).data ??
          [])
      : [];

  let totalCents = 0;
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const order = row as Record<string, unknown>;
    const status = String(order.status ?? "").toLowerCase();
    const isPaid =
      order.paid === true || status === "paid" || status === "succeeded";
    if (!isPaid) continue;

    const currency = String(order.currency ?? "usd").toLowerCase();
    if (currency !== "usd") continue;

    const ts = order.created_at ?? order.created;
    if (!isWithinLast30Days(ts, cutoffMs)) continue;

    const cents = toFiniteNumber(
      order.net_amount ?? order.total_amount ?? order.amount
    );
    if (cents > 0) {
      totalCents += cents;
    }
  }
  return Math.round((totalCents / 100) * 100) / 100;
}

/**
 * Computes 30-day verified revenue in memory across supported providers.
 * Privacy guarantee: API key and raw provider records are immediately discarded
 * and never logged, persisted, or returned.
 */
export async function verifyProviderRevenue(
  provider: RevenueProvider,
  rawApiKey?: string
): Promise<RevenueVerificationResult> {
  if (provider === "sandbox") {
    return {
      provider: "sandbox",
      verifiedMonthlyRevenueUsd: SANDBOX_MONTHLY_REVENUE_USD,
      starterCapUsdc: computeStarterCapUsdc(SANDBOX_MONTHLY_REVENUE_USD),
      isSandbox: true,
    };
  }

  let apiKey = rawApiKey?.trim() ?? "";
  if (!apiKey) {
    throw new Error(`A read-only API key is required for ${provider}.`);
  }

  const cutoffMs = Date.now() - THIRTY_DAYS_MS;
  let verifiedMonthlyRevenueUsd = 0;

  try {
    switch (provider) {
      case "dodo": {
        const isTestKey =
          apiKey.startsWith("dodo_test_") || apiKey.startsWith("test_");
        const endpoint = isTestKey
          ? "https://test.dodopayments.com/payments"
          : "https://live.dodopayments.com/payments";
        const payload = await fetchProviderJson(endpoint, apiKey);
        verifiedMonthlyRevenueUsd = sumDodoLast30DaysUsd(payload, cutoffMs);
        break;
      }
      case "stripe": {
        const payload = await fetchProviderJson(
          "https://api.stripe.com/v1/charges?limit=100",
          apiKey
        );
        verifiedMonthlyRevenueUsd = sumStripeLast30DaysUsd(payload, cutoffMs);
        break;
      }
      case "lemonsqueezy": {
        const payload = await fetchProviderJson(
          "https://api.lemonsqueezy.com/v1/orders",
          apiKey,
          { Accept: "application/vnd.api+json" }
        );
        verifiedMonthlyRevenueUsd = sumLemonSqueezyLast30DaysUsd(
          payload,
          cutoffMs
        );
        break;
      }
      case "polar": {
        const payload = await fetchProviderJson(
          "https://api.polar.sh/v1/orders",
          apiKey
        );
        verifiedMonthlyRevenueUsd = sumPolarLast30DaysUsd(payload, cutoffMs);
        break;
      }
    }
  } finally {
    // Discard API key reference immediately
    apiKey = "";
  }

  return {
    provider,
    verifiedMonthlyRevenueUsd,
    starterCapUsdc: computeStarterCapUsdc(verifiedMonthlyRevenueUsd),
    isSandbox: false,
  };
}

// ---------------------------------------------------------------------------
// Underwriting Domain Binding & Wallet Signature Verification
// ---------------------------------------------------------------------------

const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");
const WALLET_SIGNATURE_MAX_AGE_MS = 5 * 60 * 1000; // 5 minutes
const WALLET_SIGNATURE_MAX_FUTURE_SKEW_MS = 30_000; // 30 seconds

/**
 * Checks whether a Gate 1 verified domain matches a target URL hostname,
 * normalizing case and a leading `www.` prefix.
 */
export function domainHostMatches(
  verifiedDomain: string,
  targetHost: string
): boolean {
  const normVerified = verifiedDomain.trim().toLowerCase().replace(/^www\./, "");
  const normTarget = targetHost.trim().toLowerCase().replace(/^www\./, "");
  return Boolean(normVerified && normTarget && normVerified === normTarget);
}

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

/**
 * Verifies an Ed25519 wallet signature over:
 *   `kite-underwrite:<merchantPubkey>:<targetHost>:<signatureTimestamp>`
 *
 * Enforces:
 * - Non-empty normalized hostname
 * - `ts <= nowMs + 30_000` (rejects future-dated timestamps beyond 30s skew)
 * - `nowMs - ts <= 5 * 60 * 1000` (rejects expired signatures older than 5m)
 */
export function verifyWalletUnderwriteSignature(
  merchantPubkey: PublicKey,
  targetHost: string,
  walletSignature: unknown,
  signatureTimestamp: unknown,
  nowMs: number = Date.now()
): { ok: true } | { ok: false; error: string } {
  const normalizedHost =
    typeof targetHost === "string" ? targetHost.trim().toLowerCase() : "";
  if (!normalizedHost) {
    return {
      ok: false,
      error: "Missing target hostname for wallet signature verification.",
    };
  }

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

  if (ts > nowMs + WALLET_SIGNATURE_MAX_FUTURE_SKEW_MS) {
    return {
      ok: false,
      error:
        "Wallet signature timestamp is in the future (>30s clock skew). Please check your clock and sign again.",
    };
  }

  if (nowMs - ts > WALLET_SIGNATURE_MAX_AGE_MS) {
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
      error:
        "Invalid walletSignature encoding (expected 64-byte base58 or base64 Ed25519 signature).",
    };
  }

  const message = `kite-underwrite:${merchantPubkey.toBase58()}:${normalizedHost}:${ts}`;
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
        error:
          "Wallet Ed25519 signature verification failed for merchantAuthority.",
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
