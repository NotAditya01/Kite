"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Landmark,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import { baseUnitsToUsdc, computeRevenueSplit } from "@/lib/kite-program";
import { formatUsdc, usdcNumberToBigInt } from "@/lib/format";
import { AnimatedBeam } from "@/components/ui/animated-beam";
import { SlidingNumber } from "@/components/ui/sliding-number";
import { SlidingTabs, TransitionPanel } from "@/components/ui/transition-panel";
import { AnimatedList, AnimatedListItem } from "@/components/ui/animated-list";
import { ContainerScrollFrame } from "@/components/ui/container-scroll-frame";
import { AnimatedCheckIcon } from "@/components/AnimatedCheckIcon";

type PreviewMode = "draw" | "split" | "cleared";

interface PreviewTab {
  id: PreviewMode;
  label: string;
  instruction: string;
}

const PREVIEW_TABS: readonly PreviewTab[] = [
  { id: "draw", label: "Draw Advance", instruction: "request_advance" },
  { id: "split", label: "Auto-Repay Split", instruction: "pay_checkout" },
  { id: "cleared", label: "Debt Cleared", instruction: "payoff_cap" },
];

const INITIAL_ADVANCE = 500;
const INITIAL_OBLIGATION = 525; // 5% flat fee
const SIM_CHECKOUT_STEP = 250;
const REPAYMENT_BPS = 2000; // 20% repayment split example inside simulator

interface LedgerEvent {
  id: string;
  instruction: string;
  detail: string;
  founderDelta: string;
  poolDelta: string;
  positive?: boolean;
}

export function LandingProductPreview() {
  const [mode, setMode] = useState<PreviewMode>("split");
  const [simulatedCheckouts, setSimulatedCheckouts] = useState<number>(3);

  // Refs for the Magic UI AnimatedBeam money-flow diagram
  const beamContainerRef = useRef<HTMLDivElement | null>(null);
  const sourceNodeRef = useRef<HTMLDivElement | null>(null);
  const vaultNodeRef = useRef<HTMLDivElement | null>(null);
  const founderNodeRef = useRef<HTMLDivElement | null>(null);
  const poolNodeRef = useRef<HTMLDivElement | null>(null);

  const state = useMemo(() => {
    const obligationBase = usdcNumberToBigInt(INITIAL_OBLIGATION);
    const stepCheckoutBase = usdcNumberToBigInt(SIM_CHECKOUT_STEP);

    if (mode === "draw") {
      return {
        statusText: "Advance Disbursed",
        headline: "500.00 kUSDC settled to your payout wallet",
        subcopy:
          "Single-signature request_advance transfers principal from LenderPool and records a 5.0% flat fee ($525.00 obligation).",
        founderWallet: INITIAL_ADVANCE,
        remainingDebt: INITIAL_OBLIGATION,
        repaidToPool: 0,
        repaidPct: 0,
        founderSplitPct: 100,
        poolSplitPct: 0,
        sourceLabel: "LenderPool PDA",
        sourceAmount: INITIAL_ADVANCE,
        lastCheckoutFounder: INITIAL_ADVANCE,
        lastCheckoutPool: 0,
        poolNodeLabel: "Obligation",
        poolNodeAmount: INITIAL_OBLIGATION,
        events: [
          {
            id: "e1",
            instruction: "request_advance",
            detail: "Principal disbursed from LenderPool PDA",
            founderDelta: "+$500.00",
            poolDelta: "$525.00 debt",
            positive: true,
          },
          {
            id: "e2",
            instruction: "register_merchant",
            detail: "MerchantVault initialized · 20% repayment split (2000 bps)",
            founderDelta: "Active",
            poolDelta: "$2,500 limit",
          },
          {
            id: "e3",
            instruction: "awaiting_checkout",
            detail: "Next customer sale auto-routes 80% founder / 20% pool",
            founderDelta: "80% founder",
            poolDelta: "20% repay",
          },
        ] as LedgerEvent[],
      };
    }

    if (mode === "cleared") {
      return {
        statusText: "Obligation Settled",
        headline: "Zero debt remaining — 100% of every sale is yours",
        subcopy:
          "compute_split enforces an exact payoff cap on the final checkout. Zero overpayment occurs and your vault resets to 100% founder payout.",
        founderWallet: 3100,
        remainingDebt: 0,
        repaidToPool: INITIAL_OBLIGATION,
        repaidPct: 100,
        founderSplitPct: 100,
        poolSplitPct: 0,
        sourceLabel: "Customer Checkout",
        sourceAmount: SIM_CHECKOUT_STEP,
        lastCheckoutFounder: SIM_CHECKOUT_STEP,
        lastCheckoutPool: 0,
        poolNodeLabel: "Pool Repay",
        poolNodeAmount: 0,
        events: [
          {
            id: "c1",
            instruction: "pay_checkout",
            detail: "$250.00 post-payoff customer checkout",
            founderDelta: "+$250.00 (100%)",
            poolDelta: "$0.00",
            positive: true,
          },
          {
            id: "c2",
            instruction: "payoff_cap",
            detail: "Final $250.00 checkout capped at $25.00 remaining debt",
            founderDelta: "+$225.00",
            poolDelta: "+$25.00 repaid",
            positive: true,
          },
          {
            id: "c3",
            instruction: "request_advance",
            detail: "Original $500.00 advance + $25.00 flat fee fully cleared",
            founderDelta: "Settled",
            poolDelta: "$525.00 / $525.00",
          },
        ] as LedgerEvent[],
      };
    }

    // Interactive "split" mode driven by computeRevenueSplit
    let debtBase = obligationBase;
    let founderTotalBase = usdcNumberToBigInt(INITIAL_ADVANCE);
    let repaidTotalBase = 0n;
    let lastFounderBase = 0n;
    let lastPoolBase = 0n;
    let cappedOnLast = false;

    const checkoutEvents: LedgerEvent[] = [];

    for (let i = 1; i <= simulatedCheckouts; i++) {
      const beforeDebt = debtBase;
      const { lenderShare, merchantShare } = computeRevenueSplit(
        stepCheckoutBase,
        debtBase,
        REPAYMENT_BPS
      );
      const rawPool = (stepCheckoutBase * BigInt(REPAYMENT_BPS)) / 10_000n;
      const wasCapped = beforeDebt > 0n && rawPool > beforeDebt;

      debtBase = debtBase > lenderShare ? debtBase - lenderShare : 0n;
      founderTotalBase += merchantShare;
      repaidTotalBase += lenderShare;
      lastFounderBase = merchantShare;
      lastPoolBase = lenderShare;
      cappedOnLast = wasCapped;

      checkoutEvents.unshift({
        id: `sim-${i}`,
        instruction: wasCapped ? "payoff_cap" : "pay_checkout",
        detail:
          beforeDebt === 0n
            ? `Checkout #${i} · $250.00 (debt cleared, 100% founder)`
            : wasCapped
              ? `Checkout #${i} · $250.00 (final cap at ${formatUsdc(baseUnitsToUsdc(lenderShare))})`
              : `Checkout #${i} · $250.00 customer settlement`,
        founderDelta: `+${formatUsdc(baseUnitsToUsdc(merchantShare))}`,
        poolDelta:
          lenderShare > 0n
            ? `+${formatUsdc(baseUnitsToUsdc(lenderShare))} repay`
            : "$0.00",
        positive: true,
      });
    }

    const repaidPct = Math.min(
      100,
      (baseUnitsToUsdc(repaidTotalBase) / INITIAL_OBLIGATION) * 100
    );
    const isZeroNow = debtBase === 0n;
    const founderSplitPct =
      lastFounderBase + lastPoolBase > 0n
        ? Math.round(
            (Number(lastFounderBase) / Number(lastFounderBase + lastPoolBase)) *
              100
          )
        : 80;
    const poolSplitPct = 100 - founderSplitPct;

    return {
      statusText: isZeroNow
        ? "Debt Cleared Live"
        : cappedOnLast
          ? "Payoff Cap Reached"
          : "Auto-Repay Active",
      headline: isZeroNow
        ? "Advance repaid — future checkouts route 100% to founder"
        : "Every $250 checkout routes $200 to you and $50 to repay",
      subcopy:
        "Click + Simulate $250 checkout to run exact on-chain compute_split math (20% repayment split) and watch remainingDebt decline to zero.",
      founderWallet: baseUnitsToUsdc(founderTotalBase),
      remainingDebt: baseUnitsToUsdc(debtBase),
      repaidToPool: baseUnitsToUsdc(repaidTotalBase),
      repaidPct,
      founderSplitPct,
      poolSplitPct,
      sourceLabel: "Customer Checkout",
      sourceAmount: SIM_CHECKOUT_STEP,
      lastCheckoutFounder: baseUnitsToUsdc(lastFounderBase),
      lastCheckoutPool: baseUnitsToUsdc(lastPoolBase),
      poolNodeLabel: "Pool Repay",
      poolNodeAmount: baseUnitsToUsdc(lastPoolBase),
      events: checkoutEvents.slice(0, 3),
    };
  }, [mode, simulatedCheckouts]);

  const handleSimulateCheckout = () => {
    setMode("split");
    setSimulatedCheckouts((prev) => Math.min(prev + 1, 12));
  };

  const handleResetSimulation = () => {
    setMode("split");
    setSimulatedCheckouts(3);
  };

  const poolBeamActive = state.poolNodeAmount > 0;
  const isDebtCleared = state.remainingDebt <= 0;

  return (
    <ContainerScrollFrame className="kite-hero-enter-3 mx-auto mt-8 w-full max-w-[1060px] lg:mt-10">
      {/* Crisp white application frame */}
      <div className="overflow-hidden rounded-[20px] border border-[#D4D4D8] bg-white shadow-[0_30px_70px_-32px_rgba(24,24,27,0.18),0_4px_16px_-4px_rgba(24,24,27,0.06)] transition-shadow duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:shadow-[0_34px_76px_-30px_rgba(24,24,27,0.22),0_6px_20px_-4px_rgba(29,78,216,0.08)]">
        {/* Application Window Chrome + Sliding Tab Switcher */}
        <div className="flex flex-col gap-3 border-b border-[#E4E4E7] bg-[#F5F5F5] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-[#A1A1AA]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#A1A1AA]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#A1A1AA]" />
            </div>
            <span className="h-4 w-px shrink-0 bg-[#D4D4D8]" aria-hidden="true" />
            <div className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-[#18181B]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#1D4ED8]" strokeWidth={1.75} />
              <span className="truncate">Kite Merchant Vault</span>
            </div>
            <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[12px] font-medium text-[#1D4ED8] sm:inline-flex">
              {isDebtCleared ? (
                <AnimatedCheckIcon
                  key={`chrome-badge-${mode}`}
                  size={13}
                  className="shrink-0"
                />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-[#1D4ED8]" />
              )}
              {state.statusText}
            </span>
          </div>

          {/* Interactive 3-mode switcher with animated sliding indicator */}
          <SlidingTabs
            tabs={PREVIEW_TABS}
            activeId={mode}
            onChange={setMode}
            layoutId="kite-preview-mode-pill"
            ariaLabel="Preview vault lifecycle state"
          />
        </div>

        {/* Preview Interior */}
        <div className="p-4 sm:p-7">
          {/* Active state header (TransitionPanel) + interactive checkout trigger */}
          <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4E7] pb-6 md:flex-row md:items-center">
            <TransitionPanel activeKey={mode} className="max-w-xl">
              <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-[#1D4ED8]">
                <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 font-mono tabular-nums">
                  {PREVIEW_TABS.find((t) => t.id === mode)?.instruction}
                </span>
                {isDebtCleared && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8] sm:hidden">
                    <AnimatedCheckIcon
                      key={`mobile-badge-${mode}`}
                      size={12}
                      className="shrink-0"
                    />
                    <span>{state.statusText}</span>
                  </span>
                )}
                <span className="text-[#52525B]" aria-hidden="true">·</span>
                <span className="text-[#52525B]">Solana Devnet Preview</span>
              </div>
              <h2 className="font-editorial mt-2 text-[22px] leading-[1.2] text-[#18181B] sm:text-[26px]">
                {state.headline}
              </h2>
              <p className="mt-1.5 text-[14px] leading-[1.55] text-[#3F3F46]">
                {state.subcopy}
              </p>
            </TransitionPanel>

            {/* Interactive preview action */}
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {mode === "split" ? (
                <>
                  <button
                    type="button"
                    onClick={handleSimulateCheckout}
                    className="kite-cobalt-cta inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-[#1D4ED8] px-4 text-[13px] font-medium text-white"
                  >
                    <span>+ Simulate $250 checkout</span>
                  </button>
                  {simulatedCheckouts !== 3 && (
                    <button
                      type="button"
                      onClick={handleResetSimulation}
                      aria-label="Reset preview simulation"
                      className="kite-arch-cta inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#D4D4D8] bg-[#F5F5F5] text-[#3F3F46] hover:border-[#18181B] hover:text-[#18181B]"
                    >
                      <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  )}
                </>
              ) : (
                <Link
                  href="/dashboard"
                  className="kite-paper-cta inline-flex h-10 items-center gap-1.5 rounded-full border border-[#D4D4D8] bg-[#F5F5F5] px-4 text-[13px] font-medium text-[#18181B]"
                >
                  <span>Try live on Devnet</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </Link>
              )}
            </div>
          </div>

          {/* 3 Hairline-Divided Vault KPI Readouts with SlidingNumber animated counters */}
          <div className="mt-6 grid grid-cols-1 divide-y divide-[#E4E4E7] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="pb-4 sm:pr-6 sm:pb-0">
              <div className="flex items-center justify-between text-[13px] font-medium text-[#3F3F46]">
                <span>Founder Wallet</span>
                <span className="font-mono text-[12px] font-semibold text-[#1D4ED8] tabular-nums">
                  {state.founderSplitPct}% share
                </span>
              </div>
              <div className="mt-2 font-mono text-[27px] font-semibold tracking-[-0.02em] text-[#18181B]">
                <SlidingNumber
                  value={state.founderWallet}
                  prefix="$"
                  decimals={2}
                />
              </div>
              <div className="mt-1 text-[13px] text-[#52525B] tabular-nums">
                Cumulative kUSDC settled
              </div>
            </div>

            <div className="py-4 sm:px-6 sm:py-0">
              <div className="flex items-center justify-between text-[13px] font-medium text-[#3F3F46]">
                <span>Remaining Debt</span>
                <span className="font-mono text-[12px] text-[#52525B] tabular-nums">
                  of $525.00
                </span>
              </div>
              <div className="mt-2 font-mono text-[27px] font-semibold tracking-[-0.02em] text-[#18181B]">
                <SlidingNumber
                  value={state.remainingDebt}
                  prefix="$"
                  decimals={2}
                />
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[13px] font-medium text-[#1D4ED8] tabular-nums">
                {isDebtCleared ? (
                  <AnimatedCheckIcon
                    key={`kpi-cleared-${mode}`}
                    size={15}
                    className="shrink-0 text-[#1D4ED8]"
                  />
                ) : (
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0"
                    strokeWidth={1.75}
                  />
                )}
                <span>
                  {isDebtCleared
                    ? "Obligation cleared"
                    : `${formatUsdc(state.repaidToPool)} auto-repaid`}
                </span>
              </div>
            </div>

            <div className="pt-4 sm:pl-6 sm:pt-0">
              <div className="flex items-center justify-between text-[13px] font-medium text-[#3F3F46]">
                <span>Repayment Progress</span>
                <span className="font-mono text-[12px] font-semibold text-[#1D4ED8]">
                  <SlidingNumber
                    value={Math.round(state.repaidPct)}
                    suffix="%"
                    decimals={0}
                  />
                </span>
              </div>
              <div className="mt-2 font-mono text-[27px] font-semibold tracking-[-0.02em] text-[#1D4ED8]">
                <SlidingNumber
                  value={state.repaidToPool}
                  prefix="$"
                  decimals={2}
                />
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#D4D4D8]">
                <div
                  className="h-full rounded-full bg-[#1D4ED8] transition-[width] duration-300 ease-out"
                  style={{ width: `${state.repaidPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Animated Beam Money-Flow Diagram + Animated List Settlement Ledger */}
          <div className="mt-6 grid grid-cols-1 gap-6 border-t border-[#E4E4E7] pt-6 lg:grid-cols-12">
            {/* Left 6 cols: Magic UI AnimatedBeam money-flow diagram */}
            <div className="flex min-w-0 flex-col justify-between lg:col-span-6">
              <div>
                <div className="flex items-center justify-between gap-2 text-[14px] font-medium text-[#18181B]">
                  <span>Atomic On-Chain Routing</span>
                  <span className="shrink-0 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#1D4ED8] tabular-nums">
                    {state.founderSplitPct}% / {state.poolSplitPct}%
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-[#52525B]">
                  Single-slot SPL transfer split inside Kite MerchantVault.
                </p>

                {/* Interactive AnimatedBeam Flow Canvas */}
                <div
                  ref={beamContainerRef}
                  className="relative mt-4 flex min-h-[168px] items-center justify-between gap-1.5 overflow-hidden border-y border-[#E4E4E7] bg-white py-4 sm:gap-2"
                >
                  {/* Beam 1: Source -> Kite MerchantVault */}
                  <AnimatedBeam
                    containerRef={beamContainerRef}
                    fromRef={sourceNodeRef}
                    toRef={vaultNodeRef}
                    curvature={0}
                    duration={2.4}
                    pathColor="#D4D4D8"
                    gradientStartColor="#1D4ED8"
                    gradientStopColor="#60A5FA"
                    active
                  />
                  {/* Beam 2: Kite MerchantVault -> Founder Payout */}
                  <AnimatedBeam
                    containerRef={beamContainerRef}
                    fromRef={vaultNodeRef}
                    toRef={founderNodeRef}
                    curvature={-26}
                    duration={2.4}
                    delay={0.35}
                    pathColor="#D4D4D8"
                    gradientStartColor="#1D4ED8"
                    gradientStopColor="#3B82F6"
                    active
                  />
                  {/* Beam 3: Kite MerchantVault -> Pool Repay */}
                  <AnimatedBeam
                    containerRef={beamContainerRef}
                    fromRef={vaultNodeRef}
                    toRef={poolNodeRef}
                    curvature={26}
                    duration={2.6}
                    delay={0.55}
                    pathColor="#D4D4D8"
                    gradientStartColor="#18181B"
                    gradientStopColor="#52525B"
                    active={poolBeamActive}
                  />

                  {/* Source Node: Customer Checkout ($250) */}
                  <div
                    ref={sourceNodeRef}
                    className="relative z-10 flex w-[96px] shrink-0 flex-col rounded-md bg-[#F5F5F5] p-2 sm:w-[132px] sm:p-2.5"
                  >
                    <div className="flex items-center gap-1 text-[11px] font-medium text-[#3F3F46] sm:gap-1.5 sm:text-[12px]">
                      <ShoppingBag
                        className="h-3.5 w-3.5 shrink-0 text-[#18181B]"
                        strokeWidth={1.75}
                      />
                      <span className="truncate">{state.sourceLabel}</span>
                    </div>
                    <div className="mt-1 font-mono text-[13px] font-semibold text-[#18181B] tabular-nums sm:text-[14px]">
                      {formatUsdc(state.sourceAmount)}
                    </div>
                  </div>

                  {/* Center Hub Node: Kite MerchantVault */}
                  <div
                    ref={vaultNodeRef}
                    className="relative z-10 flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-md bg-[#EFF6FF] text-[#1D4ED8] sm:h-14 sm:w-14"
                    title="Kite MerchantVault PDA"
                  >
                    <svg
                      width="19"
                      height="19"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M12 2.5L20.5 10.5L12 21.5L3.5 10.5L12 2.5Z"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M12 2.5V21.5M3.5 10.5H20.5"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeOpacity="0.65"
                      />
                    </svg>
                    <span className="mt-0.5 text-[11px] font-semibold leading-none tracking-tight text-[#1D4ED8]">
                      Vault
                    </span>
                  </div>

                  {/* Right Output Nodes: Founder Payout + Pool Repay */}
                  <div className="relative z-10 flex w-[100px] shrink-0 flex-col gap-2 sm:w-[136px] sm:gap-2.5">
                    <div
                      ref={founderNodeRef}
                      className="rounded-md bg-[#EFF6FF]/75 p-2 sm:p-2.5"
                    >
                      <div className="flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] sm:gap-1.5 sm:text-[12px]">
                        <Wallet
                          className="h-3.5 w-3.5 shrink-0"
                          strokeWidth={1.75}
                        />
                        <span className="truncate">Founder Payout</span>
                      </div>
                      <div className="mt-1 font-mono text-[13px] font-semibold text-[#18181B] tabular-nums sm:text-[14px]">
                        {formatUsdc(state.lastCheckoutFounder)}
                      </div>
                    </div>

                    <div
                      ref={poolNodeRef}
                      className={`rounded-md p-2 transition-colors duration-200 sm:p-2.5 ${
                        poolBeamActive ? "bg-[#F5F5F5]" : "bg-[#FAFAFA]"
                      }`}
                    >
                      <div className="flex items-center gap-1 text-[11px] font-medium text-[#3F3F46] sm:gap-1.5 sm:text-[12px]">
                        <Landmark
                          className="h-3.5 w-3.5 shrink-0"
                          strokeWidth={1.75}
                        />
                        <span className="truncate">{state.poolNodeLabel}</span>
                      </div>
                      <div className="mt-1 font-mono text-[13px] font-semibold text-[#18181B] tabular-nums sm:text-[14px]">
                        {formatUsdc(state.poolNodeAmount)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 text-[13px] text-[#52525B]">
                5.0% flat protocol fee · Zero compounding interest · Exact
                payoff cap
              </div>
            </div>

            {/* Right 6 cols: Magic UI AnimatedList Settlement Ledger */}
            <div className="min-w-0 lg:col-span-6">
              <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-2.5 text-[13px] font-medium text-[#18181B]">
                <span>Recent Vault Activity</span>
                <span className="font-mono text-[12px] text-[#52525B] tabular-nums">
                  Settlement Ledger
                </span>
              </div>
              <AnimatedList className="mt-1 divide-y divide-[#E4E4E7]">
                {state.events.map((ev) => (
                  <AnimatedListItem
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 bg-white px-1 py-3 text-[13px]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="shrink-0 rounded bg-[#F5F5F5] px-2 py-0.5 font-mono text-[11px] font-medium text-[#18181B] tabular-nums">
                          {ev.instruction}
                        </span>
                        <span className="truncate text-[#3F3F46]">
                          {ev.detail}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 font-mono text-[12px] font-medium tabular-nums">
                      <span
                        className={
                          ev.positive ? "text-[#1D4ED8]" : "text-[#18181B]"
                        }
                      >
                        {ev.founderDelta}
                      </span>
                      <span className="text-[#52525B]">{ev.poolDelta}</span>
                    </div>
                  </AnimatedListItem>
                ))}
              </AnimatedList>
            </div>
          </div>
        </div>
      </div>
    </ContainerScrollFrame>
  );
}
