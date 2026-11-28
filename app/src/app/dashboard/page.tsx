"use client";

import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Activity01Icon,
  AlertCircleIcon,
  ArrowDataTransferHorizontalIcon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  CheckmarkBadge01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Coins01Icon,
  FlashIcon,
  LinkSquare02Icon,
  Loading03Icon,
  MoneyReceive01Icon,
  ShieldBlockchainIcon,
  Store01Icon,
} from "@hugeicons/core-free-icons";
import { useKiteDashboardContext } from "@/components/KiteDashboardProvider";
import { DashboardKpis } from "@/components/DashboardKpis";
import { ShareCheckoutCard } from "@/components/ShareCheckoutCard";
import { baseUnitsToUsdc } from "@/lib/kite-program";
import {
  bnToBigInt,
  formatRelativeTime,
  formatUsdc,
  shortenAddress,
} from "@/lib/format";
import type { ActivityItem, ActivityType } from "@/hooks/useKiteDashboard";

const ACTIVITY_META: Record<
  ActivityType,
  { icon: typeof Coins01Icon; label: string }
> = {
  mint: { icon: Coins01Icon, label: "Faucet" },
  register: { icon: Store01Icon, label: "Vault" },
  advance: { icon: MoneyReceive01Icon, label: "Advance" },
  repay: { icon: Coins01Icon, label: "Repay" },
  underwrite: { icon: FlashIcon, label: "Underwrite" },
  devnet: { icon: LinkSquare02Icon, label: "Devnet" },
};

export default function DashboardOverviewPage() {
  const dashboard = useKiteDashboardContext();

  const activeAddress = dashboard.activePubkey?.toBase58() ?? null;
  const remainingDebtBase = dashboard.merchantVault
    ? bnToBigInt(dashboard.merchantVault.remainingDebt)
    : 0n;
  const remainingDebtUsdc = baseUnitsToUsdc(remainingDebtBase);
  const creditLimitUsdc = dashboard.merchantVault
    ? baseUnitsToUsdc(dashboard.merchantVault.creditLimit)
    : 0;

  const gate1Passed = Boolean(
    dashboard.domainGate?.verified && dashboard.domainGate.token
  );
  const gate2Passed = Boolean(
    dashboard.revenueGate?.verified && dashboard.revenueGate.token
  );
  const gate3Passed = Boolean(
    dashboard.kycGate?.verified && dashboard.kycGate.token
  );
  const verifiedGatesCount =
    (gate1Passed ? 1 : 0) + (gate2Passed ? 1 : 0) + (gate3Passed ? 1 : 0);

  const recentActivities = dashboard.activities.slice(0, 3);

  const nextStep = !dashboard.merchantVault
    ? {
        badge: `${verifiedGatesCount}/3 Gates Verified`,
        title: "Verify & Register Your MerchantVault",
        description:
          "Complete the 3-Gate verification checklist and register your on-chain vault to draw instant kUSDC advances.",
        ctaLabel: "Open Capital & Vault",
        ctaHref: "/dashboard/capital",
        highlight: false,
      }
    : remainingDebtBase > 0n
      ? {
          badge: `Active Debt · ${formatUsdc(remainingDebtUsdc)}`,
          title: "Repayment In Progress",
          description: `Your vault auto-repays from every customer sale, or you can clear ${formatUsdc(remainingDebtUsdc)} directly at any time.`,
          ctaLabel: "Direct Repay Advance",
          ctaHref: "/dashboard/capital#direct-repay",
          highlight: true,
        }
      : {
          badge: `${verifiedGatesCount}/3 Gates Verified`,
          title: "Vault Ready to Draw Capital",
          description: `Your MerchantVault is debt-free with a ${formatUsdc(creditLimitUsdc)} credit limit. Request a 5% flat-fee advance or boost your limit via 3-Gate underwriting.`,
          ctaLabel: "Request Advance",
          ctaHref: "/dashboard/capital",
          highlight: false,
        };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#52525B]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#1D4ED8]">
              <HugeiconsIcon
                icon={ShieldBlockchainIcon}
                size={14}
                strokeWidth={1.8}
              />
              <span>Founder Treasury</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[12px] text-[#18181B] tabular-nums">
              {shortenAddress(dashboard.programId.toBase58(), 6)}
            </span>
            {dashboard.merchantVault && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-[#1D4ED8]">
                  <HugeiconsIcon
                    icon={CheckmarkBadge01Icon}
                    size={14}
                    strokeWidth={1.8}
                  />
                  <span>Vault Active</span>
                </span>
              </>
            )}
          </div>

          <h1 className="font-editorial mt-1 text-[32px] leading-[1.12] text-[#18181B] sm:text-[38px]">
            Overview
          </h1>
          <p className="mt-1 text-[15px] text-[#52525B]">
            Live Devnet treasury balances, credit capacity, and repayment
            progress at a glance.
          </p>
        </div>
      </header>

      {/* Verdict Row: KPI Cards */}
      <DashboardKpis
        loading={dashboard.loading}
        activeAddress={activeAddress}
        activeAddressSource={dashboard.activeAddressSource}
        walletKusdcBase={dashboard.walletKusdcBase}
        walletSol={dashboard.walletSol}
        lenderPool={dashboard.lenderPool}
        poolLiquidityBase={dashboard.poolLiquidityBase}
        merchantVault={dashboard.merchantVault}
      />

      {/* Action Summary Strip (2-column clean cards) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ShareCheckoutCard
          merchantAuthority={
            dashboard.merchantVault?.merchantAuthority.toBase58() ??
            activeAddress
          }
          vaultRegistered={Boolean(dashboard.merchantVault)}
          variant="stacked"
        />

        {/* Right: Quick Status / Next Step Card */}
        <section
          aria-label="Next treasury action"
          className="flex h-full min-w-0 flex-col justify-between rounded-xl border border-[#E4E4E7] bg-white p-5"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]">
                  <HugeiconsIcon
                    icon={Store01Icon}
                    size={15}
                    strokeWidth={1.8}
                  />
                </span>
                <h2 className="text-[15px] font-medium text-[#18181B]">
                  {nextStep.title}
                </h2>
              </div>

              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
                  nextStep.highlight
                    ? "bg-[#FFFBEB] text-[#92400E] ring-1 ring-[#E6D5A9]"
                    : "bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#BFDBFE]"
                }`}
              >
                {nextStep.badge}
              </span>
            </div>

            <p className="mt-2 text-[13px] leading-relaxed text-[#52525B]">
              {nextStep.description}
            </p>

            {/* 3-Gate Verification Progress Pills */}
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              {[
                { label: "Domain", passed: gate1Passed },
                { label: "Revenue", passed: gate2Passed },
                { label: "KYC", passed: gate3Passed },
              ].map((gate) => (
                <span
                  key={gate.label}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                    gate.passed
                      ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                      : "border-[#E4E4E7] bg-[#F5F5F5] text-[#52525B]"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      gate.passed ? "bg-[#1D4ED8]" : "bg-[#A1A1AA]"
                    }`}
                  />
                  {gate.label}
                </span>
              ))}
              <span className="font-mono text-[11px] text-[#52525B] tabular-nums">
                {verifiedGatesCount}/3 verified
              </span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4E7] pt-4">
            <Link
              href={nextStep.ctaHref}
              className="kite-btn inline-flex h-10 items-center gap-1.5 rounded-full bg-[#18181B] px-4 text-[13px] font-medium text-white hover:bg-[#262626]"
            >
              <span>{nextStep.ctaLabel}</span>
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                size={14}
                strokeWidth={1.9}
              />
            </Link>

            <div className="flex flex-wrap items-center gap-3 text-[13px] font-medium">
              <Link
                href="/dashboard/split-engine"
                className="inline-flex items-center gap-1 text-[#52525B] transition hover:text-[#1D4ED8]"
              >
                <HugeiconsIcon
                  icon={ArrowDataTransferHorizontalIcon}
                  size={14}
                  strokeWidth={1.8}
                />
                <span>Split Engine</span>
              </Link>
              <Link
                href="/dashboard/ledger"
                className="inline-flex items-center gap-1 text-[#52525B] transition hover:text-[#1D4ED8]"
              >
                <HugeiconsIcon
                  icon={Activity01Icon}
                  size={14}
                  strokeWidth={1.8}
                />
                <span>Devnet Ledger</span>
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* Compact Recent Activity Preview */}
      <section
        aria-label="Recent Devnet activity preview"
        className="min-w-0 rounded-xl border border-[#E4E4E7] bg-white p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#F5F5F5] text-[#1D4ED8]">
              <HugeiconsIcon icon={Activity01Icon} size={17} strokeWidth={1.8} />
            </span>
            <div>
              <h2 className="text-[16px] font-medium text-[#18181B]">
                Recent Activity
              </h2>
              <p className="text-[13px] text-[#52525B]">
                Latest confirmed Devnet instructions and session actions
              </p>
            </div>
          </div>

          <Link
            href="/dashboard/ledger"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#F5F5F5] px-3.5 py-1.5 text-[13px] font-medium text-[#18181B] transition hover:border-[#1D4ED8] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
          >
            <span>Open Devnet Ledger</span>
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              size={14}
              strokeWidth={1.9}
            />
          </Link>
        </div>

        {recentActivities.length === 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F5F5F5]/80 px-4 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#52525B]">
                <HugeiconsIcon icon={Clock01Icon} size={15} strokeWidth={1.8} />
              </span>
              <div className="text-[13px]">
                <p className="font-medium text-[#18181B]">
                  {activeAddress
                    ? "No Devnet transactions recorded yet"
                    : "Connect a wallet to inspect Devnet activity"}
                </p>
                <p className="text-[#52525B]">
                  Mint kUSDC, register your vault, or draw an advance in Capital
                  &amp; Vault.
                </p>
              </div>
            </div>
            <Link
              href="/dashboard/capital"
              className="text-[13px] font-medium text-[#1D4ED8] hover:underline"
            >
              Go to Capital &amp; Vault →
            </Link>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-[#E4E4E7]">
            {recentActivities.map((item) => {
              const meta = ACTIVITY_META[item.type];
              return (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#F5F5F5] text-[#18181B]">
                      <HugeiconsIcon
                        icon={meta.icon}
                        size={15}
                        strokeWidth={1.8}
                      />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[13px] font-medium text-[#18181B]">
                          {item.label}
                        </span>
                        <span className="shrink-0 rounded bg-[#EFEFEF] px-1.5 py-0.5 text-[11px] text-[#52525B]">
                          {meta.label}
                        </span>
                      </div>
                      <p className="truncate text-[13px] text-[#52525B]">
                        {item.subtitle} ·{" "}
                        <span className="text-[#52525B] tabular-nums">
                          {formatRelativeTime(item.timestampMs)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    {item.amountUsdc !== undefined && (
                      <span className="font-mono text-[13px] font-medium text-[#18181B] tabular-nums">
                        {formatUsdc(item.amountUsdc)}
                      </span>
                    )}
                    <CompactStatusPill status={item.status} />
                    {item.explorerUrl && (
                      <a
                        href={item.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Inspect ${item.label} on Solana Explorer`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#E4E4E7] bg-white px-2.5 py-1 font-mono text-[11px] font-medium text-[#18181B] transition hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
                      >
                        <span>Tx</span>
                        <HugeiconsIcon
                          icon={ArrowUpRight01Icon}
                          size={11}
                          strokeWidth={1.8}
                        />
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function CompactStatusPill({ status }: { status: ActivityItem["status"] }) {
  if (status === "confirmed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-medium text-[#1D4ED8]">
        <HugeiconsIcon
          icon={CheckmarkCircle02Icon}
          size={11}
          strokeWidth={1.9}
        />
        Confirmed
      </span>
    );
  }
  if (status === "pending") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#EFEFEF] px-2.5 py-0.5 text-[11px] font-medium text-[#18181B]">
        <HugeiconsIcon
          icon={Loading03Icon}
          size={11}
          strokeWidth={1.9}
          className="animate-spin"
        />
        Pending
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-medium text-[#B91C1C]">
      <HugeiconsIcon icon={AlertCircleIcon} size={11} strokeWidth={1.9} />
      Failed
    </span>
  );
}
