"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  Landmark,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { DEFAULT_KITE_PROGRAM_ID } from "@/lib/kite-program";
import { getExplorerAccountUrl } from "@/lib/format";
import { LandingReveal } from "@/components/LandingReveal";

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

        {/* Crisp white 3-column architectural pillar strip */}
        <LandingReveal delayMs={80}>
          <div className="mt-12 grid grid-cols-1 divide-y divide-[#E4E4E7] overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white md:grid-cols-3 md:divide-x md:divide-y-0">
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
