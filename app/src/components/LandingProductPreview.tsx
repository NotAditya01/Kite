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

  return (
    <ContainerScrollFrame className="kite-hero-enter-3 mx-auto mt-12 w-full max-w-[1060px] lg:mt-16">
      {/* Outer monochrome architectural tray */}
      <div className="rounded-[24px] border border-[#E4E4E7] bg-[#EFEFEF]/90 p-2 shadow-[0_30px_70px_-32px_rgba(24,24,27,0.16),0_4px_16px_-4px_rgba(24,24,27,0.05)] backdrop-blur-sm sm:p-3">
        {/* Inner crisp white application frame */}
        <div className="overflow-hidden rounded-[18px] border border-[#E4E4E7] bg-white">
          {/* Application Window Chrome + Sliding Tab Switcher */}
          <div className="flex flex-col gap-3 border-b border-[#E4E4E7] bg-[#FAFAFA] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D4D4D8]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#D4D4D8]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#D4D4D8]" />
              </div>
              <span className="h-4 w-px bg-[#E4E4E7]" aria-hidden="true" />
              <div className="flex items-center gap-2 text-[13px] font-medium text-[#18181B]">
                <ShieldCheck className="h-4 w-4 text-[#1D4ED8]" strokeWidth={1.75} />
                <span>Kite Merchant Vault</span>
              </div>
              <span className="hidden items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[12px] font-medium text-[#1D4ED8] sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-[#1D4ED8]" />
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
          <div className="p-5 sm:p-7">
            {/* Active state header (TransitionPanel) + interactive checkout trigger */}
            <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4E7] pb-6 md:flex-row md:items-center">
              <TransitionPanel activeKey={mode} className="max-w-xl">
                <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-[#1D4ED8]">
                  <span className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 font-mono tabular-nums">
                    {PREVIEW_TABS.find((t) => t.id === mode)?.instruction}
                  </span>
                  <span className="text-[#A1A1AA]">·</span>
                  <span className="text-[#52525B]">Solana Devnet Preview</span>
                </div>
                <h2 className="font-editorial mt-2 text-[22px] leading-[1.2] text-[#18181B] sm:text-[26px]">
                  {state.headline}
                </h2>
                <p className="mt-1.5 text-[14px] leading-[1.55] text-[#52525B]">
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
                        className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#E4E4E7] bg-[#F5F5F5] text-[#52525B] transition hover:border-[#D4D4D8] hover:text-[#18181B]"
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

            {/* 3 Crisp Vault KPI Tiles with SlidingNumber animated counters */}
            <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div className="rounded-xl border border-[#E4E4E7] bg-[#F5F5F5]/70 p-4">
                <div className="flex items-center justify-between text-[13px] text-[#52525B]">
                  <span>Founder Wallet</span>
                  <span className="font-mono text-[12px] font-medium text-[#1D4ED8] tabular-nums">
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
                <div className="mt-1 text-[12px] text-[#71717A] tabular-nums">
                  Cumulative kUSDC settled
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E4E7] bg-[#F5F5F5]/70 p-4">
                <div className="flex items-center justify-between text-[13px] text-[#52525B]">
                  <span>Remaining Debt</span>
                  <span className="font-mono text-[12px] text-[#71717A] tabular-nums">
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
                <div className="mt-1 flex items-center gap-1.5 text-[12px] text-[#1D4ED8] tabular-nums">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span>
                    {state.remainingDebt <= 0
                      ? "Obligation cleared"
                      : `${formatUsdc(state.repaidToPool)} auto-repaid`}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E4E7] bg-[#F5F5F5]/70 p-4">
                <div className="flex items-center justify-between text-[13px] text-[#52525B]">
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
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E4E4E7]">
                  <div
                    className="h-full rounded-full bg-[#1D4ED8] transition-[width] duration-300 ease-out"
                    style={{ width: `${state.repaidPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Animated Beam Money-Flow Diagram + Animated List Settlement Ledger */}
            <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left 6 cols: Magic UI AnimatedBeam money-flow diagram */}
              <div className="flex flex-col justify-between rounded-xl border border-[#E4E4E7] bg-white p-4 sm:p-5 lg:col-span-6">
                <div>
                  <div className="flex items-center justify-between text-[13px] font-medium text-[#18181B]">
                    <span>Atomic On-Chain Routing</span>
                    <span className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#1D4ED8] tabular-nums">
                      {state.founderSplitPct}% / {state.poolSplitPct}%
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-[#52525B]">
                    Single-slot SPL transfer split inside Kite MerchantVault.
                  </p>

                  {/* Interactive AnimatedBeam Flow Canvas */}
                  <div
                    ref={beamContainerRef}
                    className="relative mt-4 flex min-h-[168px] items-center justify-between gap-2 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-4 sm:px-4"
                  >
                    {/* Beam 1: Source -> Kite MerchantVault */}
                    <AnimatedBeam
                      containerRef={beamContainerRef}
                      fromRef={sourceNodeRef}
                      toRef={vaultNodeRef}
                      curvature={0}
                      duration={2.4}
                      pathColor="#E4E4E7"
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
                      pathColor="#E4E4E7"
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
                      pathColor="#E4E4E7"
                      gradientStartColor="#18181B"
                      gradientStopColor="#71717A"
                      active={poolBeamActive}
                    />

                    {/* Source Node: Customer Checkout ($250) */}
                    <div
                      ref={sourceNodeRef}
                      className="relative z-10 flex w-[112px] shrink-0 flex-col rounded-xl border border-[#E4E4E7] bg-white p-2.5 shadow-[0_2px_8px_-4px_rgba(24,24,27,0.08)] sm:w-[132px]"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#52525B]">
                        <ShoppingBag
                          className="h-3.5 w-3.5 shrink-0 text-[#18181B]"
                          strokeWidth={1.75}
                        />
                        <span className="truncate">{state.sourceLabel}</span>
                      </div>
                      <div className="mt-1 font-mono text-[14px] font-semibold text-[#18181B] tabular-nums">
                        {formatUsdc(state.sourceAmount)}
                      </div>
                    </div>

                    {/* Center Hub Node: Kite MerchantVault */}
                    <div
                      ref={vaultNodeRef}
                      className="relative z-10 flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_4px_14px_-6px_rgba(29,78,216,0.3)] sm:h-14 sm:w-14"
                      title="Kite MerchantVault PDA"
                    >
                      <svg
                        width="20"
                        height="20"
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
                      <span className="mt-0.5 text-[9px] font-semibold tracking-tight text-[#1D4ED8]">
                        Vault
                      </span>
                    </div>

                    {/* Right Output Nodes: Founder Payout + Pool Repay */}
                    <div className="relative z-10 flex w-[116px] shrink-0 flex-col gap-2.5 sm:w-[136px]">
                      <div
                        ref={founderNodeRef}
                        className="rounded-xl border border-[#BFDBFE] bg-white p-2.5 shadow-[0_2px_8px_-4px_rgba(29,78,216,0.12)]"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#1D4ED8]">
                          <Wallet
                            className="h-3.5 w-3.5 shrink-0"
                            strokeWidth={1.75}
                          />
                          <span className="truncate">Founder Payout</span>
                        </div>
                        <div className="mt-1 font-mono text-[14px] font-semibold text-[#18181B] tabular-nums">
                          {formatUsdc(state.lastCheckoutFounder)}
                        </div>
                      </div>

                      <div
                        ref={poolNodeRef}
                        className={`rounded-xl border p-2.5 transition-opacity duration-200 ${
                          poolBeamActive
                            ? "border-[#E4E4E7] bg-white shadow-[0_2px_8px_-4px_rgba(24,24,27,0.08)]"
                            : "border-[#E4E4E7] bg-[#F5F5F5] opacity-70"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#52525B]">
                          <Landmark
                            className="h-3.5 w-3.5 shrink-0"
                            strokeWidth={1.75}
                          />
                          <span className="truncate">{state.poolNodeLabel}</span>
                        </div>
                        <div className="mt-1 font-mono text-[14px] font-semibold text-[#18181B] tabular-nums">
                          {formatUsdc(state.poolNodeAmount)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 border-t border-[#E4E4E7] pt-3 text-[12px] text-[#52525B]">
                  5.0% flat protocol fee · Zero compounding interest · Exact
                  payoff cap
                </div>
              </div>

              {/* Right 6 cols: Magic UI AnimatedList Settlement Ledger */}
              <div className="overflow-hidden rounded-xl border border-[#E4E4E7] bg-white lg:col-span-6">
                <div className="flex items-center justify-between border-b border-[#E4E4E7] bg-[#FAFAFA] px-4 py-2.5 text-[12px] font-medium text-[#52525B]">
                  <span>Recent Vault Activity</span>
                  <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
                    Settlement Ledger
                  </span>
                </div>
                <AnimatedList className="divide-y divide-[#E4E4E7]">
                  {state.events.map((ev) => (
                    <AnimatedListItem
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-3 text-[13px]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="shrink-0 rounded border border-[#E4E4E7] bg-[#F5F5F5] px-2 py-0.5 font-mono text-[11px] font-medium text-[#18181B] tabular-nums">
                            {ev.instruction}
                          </span>
                          <span className="truncate text-[#52525B]">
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
                        <span className="text-[#71717A]">{ev.poolDelta}</span>
                      </div>
                    </AnimatedListItem>
                  ))}
                </AnimatedList>
              </div>
            </div>
          </div>
        </div>
      </div>
    </ContainerScrollFrame>
  );
}
