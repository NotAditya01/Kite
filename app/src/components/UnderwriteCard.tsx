"use client";

import { useEffect, useMemo, useState } from "react";
import bs58 from "bs58";
import { usePollar } from "@pollar/react";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  CircleAlert,
  Copy,
  ExternalLink,
  FlaskConical,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { baseUnitsToUsdc } from "@/lib/kite-program";
import { formatUsdc, shortenAddress } from "@/lib/format";
import { AnimatedCheckIcon } from "@/components/AnimatedCheckIcon";
import type { MerchantVaultAccount } from "@/lib/kite-program";
import type { RevenueProvider } from "@/lib/verification";
import type {
  DashboardBusyAction,
  DomainGateState,
  KycGateState,
  RevenueGateState,
  UnderwriteActionResult,
  UnderwriteGateTokens,
  VerifyKycInput,
} from "@/hooks/useKiteDashboard";

export interface UnderwriteCardProps {
  activeAddress: string | null;
  merchantVault: MerchantVaultAccount | null;
  busyAction: DashboardBusyAction;
  domainGate: DomainGateState | null;
  revenueGate: RevenueGateState | null;
  kycGate: KycGateState | null;
  onVerifyDomain: (
    domain: string,
    mode?: "live" | "sandbox"
  ) => Promise<DomainGateState>;
  onVerifyRevenue: (
    provider: RevenueProvider,
    apiKey?: string
  ) => Promise<RevenueGateState>;
  onVerifyKyc: (input: VerifyKycInput) => Promise<KycGateState>;
  onUnderwrite: (
    url: string,
    applyOnChain?: boolean,
    gateTokens?: UnderwriteGateTokens
  ) => Promise<UnderwriteActionResult>;
}

const SAMPLE_SAAS_URLS = [
  { label: "Linear", url: "https://linear.app/pricing" },
  { label: "Vercel", url: "https://vercel.com/pricing" },
  { label: "Resend", url: "https://resend.com/pricing" },
] as const;

const REVENUE_PROVIDERS: Array<{
  id: RevenueProvider;
  label: string;
  placeholder: string;
  isSandbox?: boolean;
}> = [
  { id: "dodo", label: "Dodo Payments", placeholder: "dodo_live_... or dodo_test_..." },
  { id: "stripe", label: "Stripe", placeholder: "rk_live_... (restricted read-only key)" },
  { id: "lemonsqueezy", label: "Lemon Squeezy", placeholder: "eyJ... (read-only API key)" },
  { id: "polar", label: "Polar.sh", placeholder: "polar_oat_... (orders:read token)" },
  {
    id: "sandbox",
    label: "Devnet Sandbox",
    placeholder: "No key needed — deterministic $4,200/mo demo",
    isSandbox: true,
  },
];

function extractNormalizedHost(urlStr: string): string {
  const trimmed = urlStr.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(
      /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    );
    return parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return trimmed.toLowerCase().replace(/^www\./, "").split("/")[0] ?? "";
  }
}

export function UnderwriteCard({
  activeAddress,
  merchantVault,
  busyAction,
  domainGate,
  revenueGate,
  kycGate,
  onVerifyDomain,
  onVerifyRevenue,
  onVerifyKyc,
  onUnderwrite,
}: UnderwriteCardProps) {
  const { signMessage } = useWallet();
  const { getClient: getPollarClient } = usePollar();

  const [siteUrl, setSiteUrl] = useState<string>("https://linear.app/pricing");
  const [result, setResult] = useState<UnderwriteActionResult | null>(null);

  // Gate 1: Domain Ownership state
  const [domainInput, setDomainInput] = useState<string>("linear.app");
  const [domainSandboxMode, setDomainSandboxMode] = useState<boolean>(false);
  const [previewChallenge, setPreviewChallenge] = useState<string>("");
  const [copiedChallenge, setCopiedChallenge] = useState<boolean>(false);

  // Gate 2: Read-Only Revenue Proof state
  const [revenueProvider, setRevenueProvider] =
    useState<RevenueProvider>("dodo");
  const [revenueApiKey, setRevenueApiKey] = useState<string>("");

  // Gate 3: Personal KYC state (solo-founder friendly)
  const [kycFullName, setKycFullName] = useState<string>("");
  const [kycCountry, setKycCountry] = useState<string>("United States");
  const [kycIdLast4, setKycIdLast4] = useState<string>("");

  const effectiveAuthority =
    merchantVault?.merchantAuthority.toBase58() ?? activeAddress ?? null;

  // Keep domain input synced when user picks a URL
  const handleSiteUrlChange = (nextUrl: string) => {
    setSiteUrl(nextUrl);
    const host = extractNormalizedHost(nextUrl);
    if (host && host.includes(".")) {
      setDomainInput(host);
    }
  };

  // Compute deterministic kite-verify=... challenge preview client-side
  useEffect(() => {
    let cancelled = false;
    const host = extractNormalizedHost(domainInput);
    if (!effectiveAuthority || !host || !host.includes(".")) {
      setPreviewChallenge("");
      return;
    }

    async function computePreview() {
      try {
        const enc = new TextEncoder().encode(`${effectiveAuthority}:${host}`);
        const hashBuffer = await crypto.subtle.digest(
          "SHA-256",
          new Uint8Array(enc)
        );
        const hex = Array.from(new Uint8Array(hashBuffer))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
        if (!cancelled) {
          setPreviewChallenge(`kite-verify=${hex.slice(0, 12)}`);
        }
      } catch {
        if (!cancelled) setPreviewChallenge("");
      }
    }

    void computePreview();
    return () => {
      cancelled = true;
    };
  }, [effectiveAuthority, domainInput]);

  const isUnderwriting = busyAction === "underwrite";
  const isVerifyingDomain = busyAction === "verify_domain";
  const isVerifyingRevenue = busyAction === "verify_revenue";
  const isVerifyingKyc = busyAction === "verify_kyc";

  const currentLimitUsdc = merchantVault
    ? baseUnitsToUsdc(merchantVault.creditLimit)
    : null;

  const gate1Passed = Boolean(domainGate?.verified && domainGate.token);
  const gate2Passed = Boolean(revenueGate?.verified && revenueGate.token);
  const gate3Passed = Boolean(kycGate?.verified && kycGate.token);
  const verifiedGatesCount =
    (gate1Passed ? 1 : 0) + (gate2Passed ? 1 : 0) + (gate3Passed ? 1 : 0);
  const allGatesVerified = verifiedGatesCount === 3;

  const displayedChallenge = domainGate?.challenge || previewChallenge;

  const selectedProviderMeta = useMemo(
    () =>
      REVENUE_PROVIDERS.find((p) => p.id === revenueProvider) ??
      REVENUE_PROVIDERS[0],
    [revenueProvider]
  );

  const effectivePreviewCap = useMemo(() => {
    if (
      result?.ok &&
      result.suggestedLimitUsdc !== undefined &&
      gate2Passed &&
      revenueGate
    ) {
      return Math.min(result.suggestedLimitUsdc, revenueGate.starterCapUsdc);
    }
    return null;
  }, [gate2Passed, result, revenueGate]);

  const handleEstimateScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    const res = await onUnderwrite(siteUrl, false);
    setResult(res);
  };

  const handleVerifyDomainClick = async (modeOverride?: "live" | "sandbox") => {
    const mode = modeOverride ?? (domainSandboxMode ? "sandbox" : "live");
    await onVerifyDomain(domainInput, mode);
  };

  const handleVerifyRevenueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await onVerifyRevenue(
      revenueProvider,
      revenueProvider === "sandbox" ? undefined : revenueApiKey
    );
    if (res.verified) {
      // Immediately clear masked key from client memory as well
      setRevenueApiKey("");
    }
  };

  const handleVerifyKycSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let pollarAccessToken: string | undefined;
    try {
      const authState = getPollarClient().getAuthState();
      if (authState.step === "authenticated") {
        pollarAccessToken = authState.session.token.accessToken || undefined;
      }
    } catch {
      // Pollar client unavailable or unauthenticated; proceed with Devnet solo-KYC
    }

    await onVerifyKyc({
      fullName: kycFullName,
      country: kycCountry,
      idLast4: kycIdLast4,
      pollarAccessToken,
    });
  };

  const handleApplyOnChain = async () => {
    if (!allGatesVerified) return;
    setResult(null);

    if (!effectiveAuthority) {
      setResult({
        ok: false,
        message: "Connect your merchant Solana wallet before applying on-chain.",
      });
      return;
    }

    if (!signMessage) {
      setResult({
        ok: false,
        message:
          "Your connected wallet does not support message signing (signMessage). Connect Phantom or Solflare to authorize on-chain credit updates.",
      });
      return;
    }

    let targetHost: string;
    try {
      const trimmedUrl = siteUrl.trim();
      targetHost = new URL(
        /^https?:\/\//i.test(trimmedUrl) ? trimmedUrl : `https://${trimmedUrl}`
      ).hostname.toLowerCase();
    } catch {
      setResult({
        ok: false,
        message: "Enter a valid startup URL before applying on-chain.",
      });
      return;
    }

    const signatureTimestamp = Date.now();
    const messageText = `kite-underwrite:${effectiveAuthority}:${targetHost}:${signatureTimestamp}`;
    let walletSignature: string;
    try {
      const sigBytes = await signMessage(new TextEncoder().encode(messageText));
      walletSignature = bs58.encode(sigBytes);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Wallet signature request was rejected.";
      setResult({
        ok: false,
        message: `Wallet signature required to apply credit limit on-chain: ${msg}`,
      });
      return;
    }

    const res = await onUnderwrite(siteUrl, true, {
      domainToken: domainGate?.token,
      revenueToken: revenueGate?.token,
      kycToken: kycGate?.token,
      walletSignature,
      signatureTimestamp,
    });
    setResult(res);
  };

  const handleCopyChallenge = async () => {
    if (!displayedChallenge) return;
    try {
      await navigator.clipboard.writeText(displayedChallenge);
      setCopiedChallenge(true);
      setTimeout(() => setCopiedChallenge(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <section
      id="underwrite"
      aria-label="Firecrawl-Powered Deterministic SaaS Underwriting"
      className="min-w-0 max-w-full rounded-xl border border-[#E4E4E7] bg-white p-5 sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]">
            <Sparkles className="h-[18px] w-[18px]" strokeWidth={1.85} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[16px] font-medium text-[#18181B]">
                Firecrawl-Powered Deterministic SaaS Underwriting
              </h2>
              <span className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 font-mono text-[11px] font-medium text-[#1D4ED8]">
                {allGatesVerified ? "3/3 Gates Ready" : "Estimate Only"}
              </span>
            </div>
            <p className="mt-0.5 text-[13px] text-[#52525B]">
              Step 0 scans any SaaS URL for an instant estimate. Complete 3
              gates below to unlock on-chain credit updates via{" "}
              <code className="font-mono text-[12px] text-[#18181B]">
                update_credit_limit
              </code>
              .
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {currentLimitUsdc !== null ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#F5F5F5] px-3 py-1 font-mono text-[12px] font-medium text-[#18181B] tabular-nums">
              <ShieldCheck className="h-3.5 w-3.5 text-[#1D4ED8]" />
              Current: {formatUsdc(currentLimitUsdc)}
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full border border-[#E4E4E7] bg-[#F5F5F5] px-3 py-1 font-mono text-[11px] font-medium text-[#52525B]">
              Vault unregistered
            </span>
          )}
        </div>
      </div>

      {/* Step 0: URL Scan (Estimate Only) */}
      <form
        onSubmit={handleEstimateScan}
        className="mt-5 rounded-xl bg-[#F5F5F5]/80 p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-5 items-center rounded bg-[#18181B] px-1.5 font-mono text-[11px] font-medium text-white">
              STEP 0
            </span>
            <span className="text-[13px] font-medium text-[#18181B]">
              URL Monetization Scan
            </span>
            <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-[#52525B]">
              Estimate Only
            </span>
          </div>
          <span className="text-[12px] text-[#52525B]">
            Complete 3 gates below to unlock on-chain credit
          </span>
        </div>

        <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Globe className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52525B]" />
            <label htmlFor="kite-underwrite-url" className="sr-only">
              Startup website or pricing URL
            </label>
            <input
              id="kite-underwrite-url"
              type="url"
              value={siteUrl}
              onChange={(e) => handleSiteUrlChange(e.target.value)}
              placeholder="https://yourstartup.com/pricing"
              required
              className="h-11 w-full min-w-0 rounded-lg border border-[#D4D4D8] bg-white pl-10 pr-3.5 font-mono text-[13px] text-[#18181B] placeholder:text-[#52525B] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={!activeAddress || !siteUrl.trim() || busyAction !== null}
            className="kite-btn inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#18181B] px-5 text-[13px] font-medium text-white hover:bg-[#262626] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isUnderwriting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Scanning...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Scan Estimate</span>
              </>
            )}
          </button>
        </div>

        {/* Sample SaaS URL Quick-Fill */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12px]">
          <span className="text-[#52525B]">Sample SaaS URLs:</span>
          {SAMPLE_SAAS_URLS.map((sample) => {
            const isSelected = siteUrl.trim() === sample.url;
            return (
              <button
                key={sample.url}
                type="button"
                onClick={() => handleSiteUrlChange(sample.url)}
                disabled={busyAction !== null}
                className={`inline-flex min-h-8 items-center rounded-full border px-3 py-1 font-mono text-[12px] font-medium transition ${
                  isSelected
                    ? "border-[#18181B] bg-[#18181B] text-white"
                    : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#18181B] hover:text-[#18181B]"
                }`}
              >
                {sample.label}
              </button>
            );
          })}
          {!activeAddress && (
            <span className="text-[#52525B]">
              · Connect a wallet or Pollar account to run underwriting.
            </span>
          )}
        </div>
      </form>

      {/* 3-Gate Verification Checklist */}
      <div className="mt-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#1D4ED8]" />
            <h3 className="text-[14px] font-medium text-[#18181B]">
              3-Gate Verification Checklist
            </h3>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
              allGatesVerified
                ? "bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#BFDBFE]"
                : "bg-[#F5F5F5] text-[#52525B] ring-1 ring-[#E4E4E7]"
            }`}
          >
            {verifiedGatesCount} / 3 Verified
          </span>
        </div>

        {/* 3-Step Horizontal Progress Bar across Gates 1, 2, 3 */}
        <div className="mb-4 rounded-xl bg-[#F5F5F5]/80 px-3 py-3.5 sm:px-5">
          <ol
            aria-label="3-Gate verification progress"
            className="relative grid grid-cols-3 gap-1.5 sm:gap-4"
          >
            {/* Horizontal Track Segments connecting step centers */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[16.666%] top-[13px] h-0.5 w-1/3 bg-[#D4D4D8]"
            >
              <div
                className={`h-full bg-[#1D4ED8] transition-all duration-300 ${
                  gate1Passed ? "w-full" : "w-0"
                }`}
              />
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-[13px] h-0.5 w-1/3 bg-[#D4D4D8]"
            >
              <div
                className={`h-full bg-[#1D4ED8] transition-all duration-300 ${
                  gate2Passed ? "w-full" : "w-0"
                }`}
              />
            </div>

            {[
              {
                step: 1,
                label: "Domain Ownership",
                passed: gate1Passed,
              },
              {
                step: 2,
                label: "Read-Only Revenue Proof",
                passed: gate2Passed,
              },
              {
                step: 3,
                label: "Personal KYC",
                passed: gate3Passed,
              },
            ].map((gate) => (
              <li
                key={gate.step}
                className="relative z-10 flex min-w-0 flex-col items-center text-center"
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-mono text-[11px] font-semibold transition-colors ${
                    gate.passed
                      ? "border-[#1D4ED8] bg-[#1D4ED8] text-white shadow-[0_2px_8px_-2px_rgba(29,78,216,0.45)]"
                      : "border-[#D4D4D8] bg-white text-[#52525B]"
                  }`}
                >
                  {gate.passed ? (
                    <AnimatedCheckIcon size={14} className="shrink-0" />
                  ) : (
                    gate.step
                  )}
                </span>
                <span className="mt-1.5 font-mono text-[11px] font-medium uppercase tracking-wide text-[#52525B]">
                  Gate {gate.step}
                </span>
                <span
                  className={`mt-0.5 max-w-full break-words text-[12px] font-medium leading-tight ${
                    gate.passed ? "text-[#1D4ED8]" : "text-[#18181B]"
                  }`}
                >
                  {gate.label}
                </span>
              </li>
            ))}
          </ol>

          <div
            role="progressbar"
            aria-label="Verification gates completed"
            aria-valuenow={verifiedGatesCount}
            aria-valuemin={0}
            aria-valuemax={3}
            className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#E4E4E7]"
          >
            <div
              className="h-full rounded-full bg-[#1D4ED8] transition-[width] duration-300 ease-out"
              style={{ width: `${(verifiedGatesCount / 3) * 100}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
          {/* GATE 1: Domain Ownership */}
          <div
            className={`flex min-w-0 flex-col justify-between rounded-xl p-4 transition ${
              gate1Passed ? "bg-[#EFF6FF]/75" : "bg-[#FAFAFA]"
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      gate1Passed
                        ? "bg-white text-[#1D4ED8]"
                        : "bg-white text-[#18181B]"
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <div className="font-mono text-[11px] font-medium uppercase tracking-wide text-[#52525B]">
                      Gate 1
                    </div>
                    <h4 className="text-[14px] font-medium text-[#18181B]">
                      Domain Ownership
                    </h4>
                  </div>
                </div>
                <GateStatusBadge
                  verified={gate1Passed}
                  sandbox={Boolean(domainGate?.isSandbox)}
                />
              </div>

              <div className="mt-3 space-y-2.5">
                <div>
                  <label
                    htmlFor="kite-gate-domain"
                    className="text-[12px] font-medium text-[#52525B]"
                  >
                    Startup domain
                  </label>
                  <input
                    id="kite-gate-domain"
                    type="text"
                    value={domainInput}
                    onChange={(e) => setDomainInput(e.target.value)}
                    placeholder="yourstartup.com"
                    className="mt-1 h-9 w-full rounded-lg border border-[#D4D4D8] bg-white px-2.5 font-mono text-[12px] text-[#18181B] placeholder:text-[#52525B] focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>

                {/* Deterministic kite-verify challenge */}
                <div className="rounded-lg bg-[#F5F5F5] p-2.5">
                  <div className="flex items-center justify-between gap-1 text-[12px] text-[#52525B]">
                    <span>Challenge token</span>
                    {displayedChallenge && (
                      <button
                        type="button"
                        onClick={() => void handleCopyChallenge()}
                        className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 font-mono text-[12px] font-medium text-[#1D4ED8] hover:bg-white hover:underline"
                      >
                        {copiedChallenge ? (
                          <>
                            <Check className="h-3 w-3" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  <code className="mt-1 block break-all font-mono text-[12px] font-medium text-[#18181B]">
                    {displayedChallenge ||
                      "Connect wallet to generate kite-verify=..."}
                  </code>
                  <p className="mt-1 text-[13px] leading-snug text-[#52525B]">
                    Publish via DNS TXT,{" "}
                    <span className="font-mono text-[12px]">/.well-known/kite.txt</span>, or{" "}
                    <span className="font-mono text-[12px]">&lt;meta name=&quot;kite-verify&quot;&gt;</span>.
                  </p>
                </div>

                {/* Devnet Sandbox Toggle */}
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-2 text-[12px]">
                  <span className="flex items-center gap-1.5 font-medium text-[#52525B]">
                    <FlaskConical className="h-3.5 w-3.5 text-[#1D4ED8]" />
                    <span>Devnet Sandbox mode</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={domainSandboxMode}
                    onChange={(e) => setDomainSandboxMode(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#1D4ED8]"
                  />
                </label>

                {domainGate && !domainGate.verified && domainGate.error && (
                  <p className="rounded-lg bg-[#FEF2F2] px-2.5 py-2 text-[13px] text-[#B91C1C]">
                    {domainGate.error}
                  </p>
                )}

                {gate1Passed && domainGate && (
                  <p className="rounded-lg bg-white px-2.5 py-2 font-mono text-[12px] text-[#1D4ED8]">
                    Verified {domainGate.domain} ({domainGate.method})
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleVerifyDomainClick()}
              disabled={
                !activeAddress || !domainInput.trim() || busyAction !== null
              }
              className="kite-btn mt-3.5 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full border border-[#18181B] bg-[#18181B] px-3 text-[12px] font-medium text-white hover:bg-[#262626] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isVerifyingDomain ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Checking Domain...</span>
                </>
              ) : domainSandboxMode ? (
                <>
                  <FlaskConical className="h-3.5 w-3.5" />
                  <span>Verify Devnet Sandbox</span>
                </>
              ) : (
                <>
                  <Globe className="h-3.5 w-3.5" />
                  <span>Verify Live Domain</span>
                </>
              )}
            </button>
          </div>

          {/* GATE 2: Read-Only Revenue Proof */}
          <form
            onSubmit={handleVerifyRevenueSubmit}
            className={`flex min-w-0 flex-col justify-between rounded-xl p-4 transition ${
              gate2Passed ? "bg-[#EFF6FF]/75" : "bg-[#FAFAFA]"
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      gate2Passed
                        ? "bg-white text-[#1D4ED8]"
                        : "bg-white text-[#18181B]"
                    }`}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <div className="font-mono text-[11px] font-medium uppercase tracking-wide text-[#52525B]">
                      Gate 2
                    </div>
                    <h4 className="text-[14px] font-medium text-[#18181B]">
                      Read-Only Revenue Proof
                    </h4>
                  </div>
                </div>
                <GateStatusBadge
                  verified={gate2Passed}
                  sandbox={Boolean(revenueGate?.isSandbox)}
                />
              </div>

              <div className="mt-3 space-y-2.5">
                <div>
                  <span className="text-[12px] font-medium text-[#52525B]">
                    Payment provider
                  </span>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {REVENUE_PROVIDERS.map((p) => {
                      const active = revenueProvider === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setRevenueProvider(p.id)}
                          disabled={busyAction !== null}
                          className={`inline-flex min-h-8 items-center rounded-full border px-3 py-1 text-[12px] font-medium transition ${
                            active
                              ? "border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]"
                              : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#18181B] hover:text-[#18181B]"
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {revenueProvider === "sandbox" ? (
                  <div className="rounded-lg bg-[#EFF6FF] p-2.5 text-[13px] text-[#1D4ED8]">
                    <div className="flex items-center gap-1.5 font-medium">
                      <FlaskConical className="h-3.5 w-3.5 shrink-0" />
                      <span>Devnet Sandbox Revenue Sample</span>
                    </div>
                    <p className="mt-1 text-[13px] text-[#1E40AF]">
                      Deterministic $4,200/mo verified 30-day revenue sample
                      (Starter Cap: $2,000 kUSDC) for hackathon judging.
                    </p>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="kite-gate-rev-key"
                      className="text-[12px] font-medium text-[#52525B]"
                    >
                      {selectedProviderMeta.label} read-only API key
                    </label>
                    <input
                      id="kite-gate-rev-key"
                      type="password"
                      autoComplete="off"
                      value={revenueApiKey}
                      onChange={(e) => setRevenueApiKey(e.target.value)}
                      placeholder={selectedProviderMeta.placeholder}
                      className="mt-1 h-9 w-full rounded-lg border border-[#D4D4D8] bg-white px-2.5 font-mono text-[12px] text-[#18181B] placeholder:text-[#52525B] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                )}

                <div className="flex items-center gap-1.5 text-[13px] text-[#52525B]">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
                  <span>Checked in memory, never stored or logged.</span>
                </div>

                {revenueGate && !revenueGate.verified && revenueGate.error && (
                  <p className="rounded-lg bg-[#FEF2F2] px-2.5 py-2 text-[13px] text-[#B91C1C]">
                    {revenueGate.error}
                  </p>
                )}

                {gate2Passed && revenueGate && (
                  <div className="rounded-lg bg-white px-2.5 py-2 font-mono text-[12px] text-[#1D4ED8] tabular-nums">
                    <div>
                      30d Rev:{" "}
                      <strong>
                        {formatUsdc(revenueGate.verifiedMonthlyRevenueUsd)}
                      </strong>
                    </div>
                    <div>
                      Starter Cap:{" "}
                      <strong>
                        {formatUsdc(revenueGate.starterCapUsdc)} kUSDC
                      </strong>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={
                !activeAddress ||
                (revenueProvider !== "sandbox" && !revenueApiKey.trim()) ||
                busyAction !== null
              }
              className="kite-btn mt-3.5 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full border border-[#18181B] bg-[#18181B] px-3 text-[12px] font-medium text-white hover:bg-[#262626] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isVerifyingRevenue ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Checking 30d Revenue...</span>
                </>
              ) : (
                <>
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>
                    {revenueProvider === "sandbox"
                      ? "Use Sandbox Revenue"
                      : `Verify ${selectedProviderMeta.label}`}
                  </span>
                </>
              )}
            </button>
          </form>

          {/* GATE 3: Personal KYC (Solo Founder Friendly) */}
          <form
            onSubmit={handleVerifyKycSubmit}
            className={`flex min-w-0 flex-col justify-between rounded-xl p-4 transition ${
              gate3Passed ? "bg-[#EFF6FF]/75" : "bg-[#FAFAFA]"
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      gate3Passed
                        ? "bg-white text-[#1D4ED8]"
                        : "bg-white text-[#18181B]"
                    }`}
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <div className="font-mono text-[11px] font-medium uppercase tracking-wide text-[#52525B]">
                      Gate 3
                    </div>
                    <h4 className="text-[14px] font-medium text-[#18181B]">
                      Personal KYC
                    </h4>
                  </div>
                </div>
                <GateStatusBadge verified={gate3Passed} />
              </div>

              <p className="mt-2 text-[13px] text-[#52525B]">
                Solo founder friendly — no LLC or company incorporation required.
              </p>

              <div className="mt-2.5 space-y-2">
                <div>
                  <label
                    htmlFor="kite-kyc-name"
                    className="text-[12px] font-medium text-[#52525B]"
                  >
                    Legal full name
                  </label>
                  <input
                    id="kite-kyc-name"
                    type="text"
                    value={kycFullName}
                    onChange={(e) => setKycFullName(e.target.value)}
                    placeholder="Ada Lovelace"
                    minLength={2}
                    required
                    className="mt-0.5 h-9 w-full rounded-lg border border-[#D4D4D8] bg-white px-2.5 text-[12px] text-[#18181B] placeholder:text-[#52525B] focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="kite-kyc-country"
                      className="text-[12px] font-medium text-[#52525B]"
                    >
                      Country
                    </label>
                    <input
                      id="kite-kyc-country"
                      type="text"
                      value={kycCountry}
                      onChange={(e) => setKycCountry(e.target.value)}
                      placeholder="India / US"
                      minLength={2}
                      required
                      className="mt-0.5 h-9 w-full rounded-lg border border-[#D4D4D8] bg-white px-2.5 text-[12px] text-[#18181B] placeholder:text-[#52525B] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="kite-kyc-id4"
                      className="text-[12px] font-medium text-[#52525B]"
                    >
                      ID last 4
                    </label>
                    <input
                      id="kite-kyc-id4"
                      type="text"
                      maxLength={4}
                      value={kycIdLast4}
                      onChange={(e) =>
                        setKycIdLast4(
                          e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase()
                        )
                      }
                      placeholder="4821"
                      required
                      className="mt-0.5 h-9 w-full rounded-lg border border-[#D4D4D8] bg-white px-2.5 font-mono text-[12px] uppercase text-[#18181B] placeholder:text-[#52525B] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                </div>

                {kycGate && !kycGate.verified && kycGate.error && (
                  <p className="rounded-lg bg-[#FEF2F2] px-2.5 py-2 text-[13px] text-[#B91C1C]">
                    {kycGate.error}
                  </p>
                )}

                {gate3Passed && kycGate && (
                  <p className="rounded-lg bg-white px-2.5 py-2 font-mono text-[12px] text-[#1D4ED8]">
                    Verified ({kycGate.mode}) · {kycGate.country} · ****
                    {kycGate.idLast4}
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={
                !activeAddress ||
                kycFullName.trim().length < 2 ||
                kycCountry.trim().length < 2 ||
                kycIdLast4.trim().length !== 4 ||
                busyAction !== null
              }
              className="kite-btn mt-3.5 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full border border-[#18181B] bg-[#18181B] px-3 text-[12px] font-medium text-white hover:bg-[#262626] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isVerifyingKyc ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Verifying Identity...</span>
                </>
              ) : (
                <>
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Verify Personal KYC</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Final Action Bar: Unlock On-Chain Credit Update */}
      <div className="mt-5 flex flex-col justify-between gap-3 rounded-xl bg-[#F5F5F5]/80 p-4 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-[#18181B]">
            <BadgeCheck
              className={`h-4 w-4 shrink-0 ${
                allGatesVerified ? "text-[#1D4ED8]" : "text-[#52525B]"
              }`}
            />
            <span>
              {allGatesVerified
                ? "All 3 verification gates passed — ready to apply on-chain"
                : `Complete ${3 - verifiedGatesCount} remaining gate${3 - verifiedGatesCount === 1 ? "" : "s"} to unlock on-chain credit`}
            </span>
          </div>
          <p className="mt-0.5 text-[13px] text-[#52525B]">
            {effectivePreviewCap !== null && revenueGate
              ? `Starter Cap enforced: min(${formatUsdc(result?.suggestedLimitUsdc ?? 0)} Firecrawl score estimate, ${formatUsdc(revenueGate.starterCapUsdc)} cap) = ${formatUsdc(effectivePreviewCap)} kUSDC.`
              : revenueGate?.verified
                ? `Verified Starter Cap: ${formatUsdc(revenueGate.starterCapUsdc)} kUSDC (50% of 30-day revenue, clamped $1k–$10k).`
                : "On-chain credit limit is capped by your verified 30-day revenue Starter Cap."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleApplyOnChain()}
          disabled={
            !allGatesVerified ||
            !activeAddress ||
            !merchantVault ||
            !siteUrl.trim() ||
            busyAction !== null
          }
          className="kite-btn inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#1D4ED8] px-5 text-[13px] font-medium text-white hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {isUnderwriting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Applying On-Chain...</span>
            </>
          ) : !merchantVault ? (
            <>
              <Lock className="h-4 w-4" />
              <span>Register Vault to Apply</span>
            </>
          ) : !allGatesVerified ? (
            <>
              <Lock className="h-4 w-4" />
              <span>Apply Verified Credit Limit On-Chain</span>
            </>
          ) : (
            <>
              <ShieldCheck className="h-4 w-4" />
              <span>Apply Verified Credit Limit On-Chain</span>
            </>
          )}
        </button>
      </div>

      {/* Error State */}
      {result && !result.ok && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-lg bg-[#FEF2F2] px-3.5 py-3 text-[13px] text-[#B91C1C]"
        >
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="min-w-0 break-words">{result.message}</span>
        </div>
      )}

      {/* Scoring & On-Chain Update Result */}
      {result && result.ok && (
        <div className="mt-5 space-y-4 rounded-xl bg-[#F5F5F5]/80 p-4 sm:p-5">
          {/* Summary Banner: Score Badge + Previous -> New Limit + Explorer */}
          <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4E7] pb-4 md:flex-row md:items-center">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
                <span className="font-mono text-[20px] font-semibold leading-none tabular-nums">
                  {result.score ?? 0}
                </span>
                <span className="mt-0.5 font-mono text-[11px] font-medium text-[#1D4ED8]">
                  / 100
                </span>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-[14px] font-medium text-[#18181B]">
                    {result.scrapedTitle || "Analyzed Site"}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-medium ${
                      result.appliedOnChain
                        ? "bg-[#1D4ED8] text-white"
                        : "bg-white text-[#52525B]"
                    }`}
                  >
                    {result.appliedOnChain ? "Applied On-Chain" : "Estimate Only"}
                  </span>
                  {result.appliedOnChain && result.isSandbox && (
                    <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 font-mono text-[11px] font-medium text-[#1D4ED8]">
                      Devnet Sandbox
                    </span>
                  )}
                </div>

                {/* Previous -> New Limit Readout */}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[13px] tabular-nums">
                  {result.appliedOnChain &&
                  result.previousLimitUsdc !== undefined &&
                  result.newLimitUsdc !== undefined ? (
                    <>
                      <span className="text-[#52525B]">
                        {formatUsdc(result.previousLimitUsdc)}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
                      <span className="font-semibold text-[#1D4ED8]">
                        {formatUsdc(result.newLimitUsdc)} kUSDC
                      </span>
                      {result.starterCapUsdc !== undefined && (
                        <span className="text-[12px] text-[#52525B]">
                          (cap: {formatUsdc(result.starterCapUsdc)})
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="text-[#52525B]">Estimated limit:</span>
                      <span className="font-semibold text-[#1D4ED8]">
                        {formatUsdc(result.suggestedLimitUsdc ?? 0)} kUSDC
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {result.appliedOnChain && result.explorerUrl && result.signature && (
              <a
                href={result.explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="kite-btn inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#BFDBFE] bg-white px-3.5 font-mono text-[12px] font-medium text-[#1D4ED8] hover:border-[#1D4ED8]"
              >
                <span>Tx {shortenAddress(result.signature, 5)}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          {/* Rationale */}
          {result.rationale && (
            <p className="text-[13px] leading-relaxed text-[#262626] break-words">
              {result.rationale}
            </p>
          )}

          {!result.appliedOnChain && result.reason && (
            <div className="flex items-start gap-2 rounded-lg bg-white px-3 py-2 text-[13px] text-[#52525B]">
              <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
              <span className="min-w-0 break-words">{result.reason}</span>
            </div>
          )}

          {/* Signals Checklist */}
          {result.signals && result.signals.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between text-[12px] font-medium text-[#52525B]">
                <span>Transparent Underwriting Signals</span>
                <span className="font-mono text-[#18181B] tabular-nums">
                  {result.signals.filter((s) => s.passed).length}/
                  {result.signals.length} passed
                </span>
              </div>
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {result.signals.map((signal) => (
                  <li
                    key={signal.label}
                    className="flex min-w-0 items-start justify-between gap-2.5 rounded-lg bg-white p-3"
                  >
                    <div className="flex min-w-0 items-start gap-2">
                      {signal.passed ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                      ) : (
                        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#52525B]" />
                      )}
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[#18181B]">
                          {signal.label}
                        </div>
                        <p className="mt-0.5 text-[13px] text-[#52525B] break-words">
                          {signal.detail}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
                        signal.passed
                          ? "bg-[#EFF6FF] text-[#1D4ED8]"
                          : "bg-[#F5F5F5] text-[#52525B]"
                      }`}
                    >
                      +{signal.points}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function GateStatusBadge({
  verified,
  sandbox,
}: {
  verified: boolean;
  sandbox?: boolean;
}) {
  if (verified) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#1D4ED8] px-2 py-0.5 font-mono text-[11px] font-medium text-white">
        <AnimatedCheckIcon size={13} className="shrink-0" />
        <span>{sandbox ? "Sandbox" : "Verified"}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-[#EFEFEF] px-2 py-0.5 font-mono text-[11px] font-medium text-[#52525B]">
      Required
    </span>
  );
}
