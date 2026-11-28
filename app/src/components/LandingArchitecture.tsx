"use client";

import { useState } from "react";
import {
  Activity,
  ArrowUpRight,
  Check,
  Copy,
  Flame,
  Landmark,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { DEFAULT_KITE_PROGRAM_ID } from "@/lib/kite-program";
import { getExplorerAccountUrl } from "@/lib/format";
import { LandingReveal } from "@/components/LandingReveal";

const TOPOLOGY_SPOKES = [
  {
    id: "firecrawl",
    side: "left" as const,
    icon: Flame,
    badge: "Underwriting",
    title: "Firecrawl v1",
    detail: "0–100 SaaS Pricing Score",
  },
  {
    id: "revenue-apis",
    side: "left" as const,
    icon: Activity,
    badge: "Verification",
    title: "3-Gate Revenue APIs",
    detail: "Stripe · Dodo · Lemon · Polar",
  },
  {
    id: "lender-pool",
    side: "right" as const,
    icon: Landmark,
    badge: "Liquidity",
    title: "LenderPool PDA",
    detail: '["lender_pool"] · 5% Flat Fee',
  },
  {
    id: "pollar-sdk",
    side: "right" as const,
    icon: Wallet,
    badge: "Settlement",
    title: "Pollar SDK & Ramp",
    detail: "Embedded Wallet · SPEI / ACH / PIX",
  },
] as const;

const LEFT_SPOKES = TOPOLOGY_SPOKES.filter((s) => s.side === "left");
const RIGHT_SPOKES = TOPOLOGY_SPOKES.filter((s) => s.side === "right");

const ARCHITECTURE_PILLARS = [
  {
    icon: Landmark,
    title: "Pooled liquidity in LenderPool",
    seed: 'PDA seed: ["lender_pool"]',
    body: "Holds kUSDC liquidity on-chain, enforces the 5% flat protocol fee, and disburses approved merchant advances in a single instruction.",
  },
  {
    icon: ShieldCheck,
    title: "Isolated credit in MerchantVault",
    seed: 'PDA seed: ["merchant", authority]',
    body: "Tracks your credit limit, repayment split between 1% and 50%, remaining debt, and escrow token account with an exact payoff cap.",
  },
  {
    icon: Wallet,
    title: "Pollar wallets and local off-ramps",
    seed: "Pollar SDK & Solana Wallet Adapter",
    body: "Sign in with Pollar or connect Phantom or Solflare to sign vault transactions, then move settled kUSDC out over SPEI, ACH, or PIX.",
  },
] as const;

const CONTRACT_SPECS = [
  {
    label: "Anchor program ID",
    value: DEFAULT_KITE_PROGRAM_ID,
    copyable: true,
    explorerUrl: getExplorerAccountUrl(DEFAULT_KITE_PROGRAM_ID),
  },
  {
    label: "Cluster & test token",
    value: "Solana Devnet · kUSDC (6 decimals) · POST /api/faucet",
    copyable: false,
    explorerUrl: null,
  },
  {
    label: "On-chain instructions",
    value: "register_merchant, request_advance, pay_checkout, settle_split",
    copyable: false,
    explorerUrl: null,
  },
  {
    label: "Repayment bounds",
    value:
      "1% to 50% (100 to 5000 bps) · 5.0% flat fee · exact zero-overpayment cap",
    copyable: false,
    explorerUrl: null,
  },
] as const;

export function LandingArchitecture() {
  const [copied, setCopied] = useState(false);

  const handleCopyProgram = async () => {
    try {
      await navigator.clipboard.writeText(DEFAULT_KITE_PROGRAM_ID);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <section
      id="architecture"
      className="border-t border-[#E4E4E7] bg-[#EFEFEF] py-24 lg:py-28"
    >
      <div className="kite-wrap">
        <LandingReveal>
          <div className="max-w-2xl">
            <div className="landing-sm font-medium text-[#1D4ED8]">
              Protocol Architecture
            </div>
            <h2 className="landing-heading mt-2 text-[#18181B]">
              Built on deterministic Solana vaults and Pollar rails
            </h2>
            <p className="landing-body mt-4 max-w-[60ch] text-[#52525B]">
              Every advance disbursement and checkout split settles through
              verifiable Anchor PDAs on Solana Devnet, paired with Pollar
              sign-in and local fiat off-ramps.
            </p>
          </div>
        </LandingReveal>

        {/* Hub-and-Spoke Protocol Topology Card */}
        <LandingReveal delayMs={60}>
          <div className="mt-12 overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white p-6 sm:p-8 lg:p-10">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E7] pb-5">
              <div>
                <div className="text-[13px] font-medium text-[#1D4ED8]">
                  Hub-and-Spoke Protocol Topology
                </div>
                <p className="mt-0.5 text-[14px] text-[#52525B]">
                  Four deterministic protocol rails converging into one isolated
                  merchant vault PDA.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#F5F5F5] px-3 py-1 font-mono text-[11.5px] font-medium text-[#52525B] tabular-nums">
                <span className="h-1.5 w-1.5 rounded-full bg-[#1D4ED8]" />
                <span>4 Spokes · 1 Core PDA</span>
              </span>
            </div>

            {/* Desktop (md+) Hub-and-Spoke Diagram with SVG connector lines */}
            <div className="relative mt-8 hidden items-center md:grid md:grid-cols-[minmax(0,1fr)_minmax(240px,296px)_minmax(0,1fr)] md:gap-x-10 lg:gap-x-16">
              {/* Crisp curved SVG connector lines between spokes and center hub */}
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full"
                viewBox="0 0 1000 280"
                preserveAspectRatio="none"
                fill="none"
              >
                {/* Top-left spoke -> Center Hub */}
                <path
                  d="M 280 68 C 355 68, 355 124, 430 124"
                  stroke="#D4D4D8"
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d="M 280 68 C 355 68, 355 124, 430 124"
                  stroke="#1D4ED8"
                  strokeOpacity="0.45"
                  strokeWidth="1.5"
                  strokeDasharray="4 6"
                  vectorEffect="non-scaling-stroke"
                />

                {/* Bottom-left spoke -> Center Hub */}
                <path
                  d="M 280 212 C 355 212, 355 156, 430 156"
                  stroke="#D4D4D8"
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d="M 280 212 C 355 212, 355 156, 430 156"
                  stroke="#1D4ED8"
                  strokeOpacity="0.45"
                  strokeWidth="1.5"
                  strokeDasharray="4 6"
                  vectorEffect="non-scaling-stroke"
                />

                {/* Top-right spoke -> Center Hub */}
                <path
                  d="M 720 68 C 645 68, 645 124, 570 124"
                  stroke="#D4D4D8"
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d="M 720 68 C 645 68, 645 124, 570 124"
                  stroke="#1D4ED8"
                  strokeOpacity="0.45"
                  strokeWidth="1.5"
                  strokeDasharray="4 6"
                  vectorEffect="non-scaling-stroke"
                />

                {/* Bottom-right spoke -> Center Hub */}
                <path
                  d="M 720 212 C 645 212, 645 156, 570 156"
                  stroke="#D4D4D8"
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d="M 720 212 C 645 212, 645 156, 570 156"
                  stroke="#1D4ED8"
                  strokeOpacity="0.45"
                  strokeWidth="1.5"
                  strokeDasharray="4 6"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>

              {/* Left Spokes Column */}
              <div className="relative z-10 flex flex-col gap-5">
                {LEFT_SPOKES.map((spoke) => {
                  const SpokeIcon = spoke.icon;
                  return (
                    <div
                      key={spoke.id}
                      className="kite-card-lift relative rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 lg:p-5"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute top-1/2 -right-1.5 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-[#1D4ED8] bg-white"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#1D4ED8]">
                          <SpokeIcon className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#52525B] ring-1 ring-[#E4E4E7]">
                          {spoke.badge}
                        </span>
                      </div>
                      <h3 className="mt-3 text-[15px] font-semibold tracking-[-0.01em] text-[#18181B]">
                        {spoke.title}
                      </h3>
                      <p className="mt-1 font-mono text-[12px] text-[#52525B] tabular-nums">
                        {spoke.detail}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Center Hub: MerchantVault PDA */}
              <div className="relative z-10 flex flex-col items-center justify-center py-4">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute h-[240px] w-[240px] rounded-full border border-[#1D4ED8]/12"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute h-[284px] w-[284px] rounded-full border border-dashed border-[#1D4ED8]/10"
                />

                <div className="relative w-full rounded-2xl border border-[#1D4ED8] bg-gradient-to-b from-[#1D4ED8] to-[#1E40AF] p-6 text-center text-white shadow-[0_22px_44px_-22px_rgba(29,78,216,0.58)]">
                  <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-white/15 text-white">
                    <ShieldCheck className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                  <div className="mt-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-blue-200">
                    Core Vault Hub
                  </div>
                  <h3 className="font-editorial mt-1 text-[23px] leading-[1.15] text-white">
                    MerchantVault PDA
                  </h3>
                  <div className="mt-2.5 font-mono text-[11.5px] text-blue-100/95 tabular-nums">
                    [&quot;merchant&quot;, authority]
                  </div>
                  <div className="mt-3 inline-flex items-center justify-center rounded-full border border-white/25 bg-white/12 px-3 py-1 text-[11.5px] font-medium text-white">
                    80/20 Split · Exact Payoff Cap
                  </div>
                </div>
              </div>

              {/* Right Spokes Column */}
              <div className="relative z-10 flex flex-col gap-5">
                {RIGHT_SPOKES.map((spoke) => {
                  const SpokeIcon = spoke.icon;
                  return (
                    <div
                      key={spoke.id}
                      className="kite-card-lift relative rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 lg:p-5"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute top-1/2 -left-1.5 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-[#1D4ED8] bg-white"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#1D4ED8]">
                          <SpokeIcon className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#52525B] ring-1 ring-[#E4E4E7]">
                          {spoke.badge}
                        </span>
                      </div>
                      <h3 className="mt-3 text-[15px] font-semibold tracking-[-0.01em] text-[#18181B]">
                        {spoke.title}
                      </h3>
                      <p className="mt-1 font-mono text-[12px] text-[#52525B] tabular-nums">
                        {spoke.detail}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Mobile (< md) Hub + Clean 2x2 Grid */}
            <div className="mt-6 md:hidden">
              <div className="rounded-2xl border border-[#1D4ED8] bg-gradient-to-b from-[#1D4ED8] to-[#1E40AF] p-5 text-center text-white shadow-[0_18px_36px_-20px_rgba(29,78,216,0.5)]">
                <div className="mx-auto inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/25 bg-white/15 text-white">
                  <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
                </div>
                <h3 className="font-editorial mt-2 text-[21px] leading-[1.15] text-white">
                  MerchantVault PDA
                </h3>
                <p className="mt-1.5 font-mono text-[11.5px] text-blue-100/95 tabular-nums">
                  [&quot;merchant&quot;, authority] · 80/20 Split · Exact Payoff
                  Cap
                </p>
              </div>

              <div
                aria-hidden="true"
                className="mx-auto h-5 w-px bg-[#D4D4D8]"
              />

              <div className="grid grid-cols-2 gap-3">
                {TOPOLOGY_SPOKES.map((spoke) => {
                  const SpokeIcon = spoke.icon;
                  return (
                    <div
                      key={spoke.id}
                      className="kite-card-lift rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-3.5"
                    >
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#1D4ED8]">
                        <SpokeIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </span>
                      <h4 className="mt-2.5 text-[13.5px] font-semibold leading-snug text-[#18181B]">
                        {spoke.title}
                      </h4>
                      <p className="mt-1 font-mono text-[11px] leading-relaxed text-[#52525B] tabular-nums">
                        {spoke.detail}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </LandingReveal>

        {/* Crisp white 3-column architectural pillar strip */}
        <LandingReveal delayMs={110}>
          <div className="mt-8 grid grid-cols-1 divide-y divide-[#E4E4E7] overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white md:grid-cols-3 md:divide-x md:divide-y-0">
            {ARCHITECTURE_PILLARS.map((pillar) => {
              const PillarIcon = pillar.icon;
              return (
                <article
                  key={pillar.title}
                  className="flex flex-col justify-between p-7 sm:p-8"
                >
                  <div>
                    <div className="flex items-start gap-2.5">
                      <PillarIcon
                        className="mt-1 h-5 w-5 shrink-0 text-[#1D4ED8]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <h3 className="font-editorial text-[22px] leading-[1.2] text-[#18181B]">
                        {pillar.title}
                      </h3>
                    </div>
                    <p className="landing-sm mt-3 leading-[1.6] text-[#52525B]">
                      {pillar.body}
                    </p>
                  </div>
                  <div className="mt-6 border-t border-[#E4E4E7] pt-4 font-mono text-[12px] font-medium text-[#52525B] tabular-nums">
                    {pillar.seed}
                  </div>
                </article>
              );
            })}
          </div>
        </LandingReveal>

        {/* Clean 1px-divider deployment ledger */}
        <LandingReveal delayMs={140}>
          <dl className="mt-8 divide-y divide-[#E4E4E7] overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white px-6 sm:px-8">
            {CONTRACT_SPECS.map((spec) => (
              <div
                key={spec.label}
                className="flex flex-col justify-between gap-2 py-5 sm:flex-row sm:items-center"
              >
                <dt className="landing-sm font-medium text-[#52525B]">
                  {spec.label}
                </dt>
                <dd className="landing-sm flex flex-wrap items-center gap-3 text-[#18181B] tabular-nums">
                  <span className="break-all font-mono text-[13px] font-medium">
                    {spec.value}
                  </span>
                  {spec.copyable && (
                    <button
                      type="button"
                      onClick={() => void handleCopyProgram()}
                      aria-label="Copy Anchor program ID"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#F5F5F5] px-2.5 py-0.5 text-[12px] font-medium text-[#52525B] transition-colors duration-150 hover:border-[#1D4ED8]/40 hover:text-[#1D4ED8]"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                      ) : (
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                      )}
                      <span>{copied ? "Copied" : "Copy"}</span>
                    </button>
                  )}
                  {spec.explorerUrl && (
                    <a
                      href={spec.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] transition-colors duration-150 hover:text-[#1E40AF]"
                    >
                      <span>Explorer</span>
                      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </a>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </LandingReveal>
      </div>
    </section>
  );
}
