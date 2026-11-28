"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Coins,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  Zap,
} from "lucide-react";
import { formatUsdc } from "@/lib/format";

interface VaultStageMeta {
  index: 0 | 1 | 2;
  stepLabel: string;
  title: string;
  instruction: string;
  summary: string;
  anchorProgress: number;
  icon: typeof Coins;
}

const VAULT_STAGES: readonly VaultStageMeta[] = [
  {
    index: 0,
    stepLabel: "Stage 1",
    title: "Draw 500 kUSDC advance",
    instruction: "request_advance",
    summary:
      "LenderPool sends 500.00 kUSDC straight to your payout wallet in one signature. A single 5% flat fee sets remainingDebt to 525.00 kUSDC.",
    anchorProgress: 0.14,
    icon: Coins,
  },
  {
    index: 1,
    stepLabel: "Stage 2",
    title: "Customer checkouts repay automatically",
    instruction: "pay_checkout",
    summary:
      "Every incoming payment routes atomically through compute_split. For example, at a 20% repayment split, 80% settles instantly to your founder wallet while 20% reduces remainingDebt.",
    anchorProgress: 0.52,
    icon: Zap,
  },
  {
    index: 2,
    stepLabel: "Stage 3",
    title: "Debt hits zero, 100% goes to founder",
    instruction: "compute_split payoff cap",
    summary:
      "On the final checkout, pool repayment stops at the exact remaining balance. Zero overpayment occurs, and every future sale routes 100% to your wallet.",
    anchorProgress: 0.92,
    icon: CheckCircle2,
  },
] as const;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * clamp(t, 0, 1);
}

export function LandingScrollStage() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [progress, setProgress] = useState(0);
  const manualOverrideRef = useRef<number | null>(null);
  const manualLockUntilRef = useRef<number>(0);

  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let rafId = 0;
    let current = 0;

    const getScrollProgress = (): number => {
      const el = trackRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const scrollable = el.offsetHeight - window.innerHeight;
      if (scrollable <= 40) return manualOverrideRef.current ?? current;
      const raw = -rect.top / scrollable;
      return clamp(raw, 0, 1);
    };

    const tick = () => {
      const now = performance.now();
      const isLocked =
        now < manualLockUntilRef.current && manualOverrideRef.current !== null;
      const target = isLocked
        ? (manualOverrideRef.current as number)
        : getScrollProgress();

      if (motionQuery.matches) {
        current = target;
      } else {
        current += (target - current) * 0.16;
        if (Math.abs(target - current) < 0.0008) {
          current = target;
        }
      }

      setProgress((prev) => (Math.abs(prev - current) > 0.0005 ? current : prev));

      if (Math.abs(target - current) > 0.0008 || isLocked) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const scheduleTick = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const onScroll = () => {
      if (performance.now() >= manualLockUntilRef.current) {
        manualOverrideRef.current = null;
      }
      scheduleTick();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", scheduleTick, { passive: true });
    scheduleTick();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", scheduleTick);
    };
  }, []);

  const jumpToProgress = (targetProgress: number, syncScroll: boolean) => {
    const clamped = clamp(targetProgress, 0, 1);
    manualOverrideRef.current = clamped;
    manualLockUntilRef.current = performance.now() + 650;
    setProgress(clamped);

    if (syncScroll && trackRef.current) {
      const el = trackRef.current;
      const scrollable = el.offsetHeight - window.innerHeight;
      if (scrollable > 40) {
        const rectTop = el.getBoundingClientRect().top + window.scrollY;
        const targetScrollY = rectTop + scrollable * clamped;
        const prefersReduced = window.matchMedia(
          "(prefers-reduced-motion: reduce)"
        ).matches;
        window.scrollTo({
          top: targetScrollY,
          behavior: prefersReduced ? "auto" : "smooth",
        });
      }
    }
  };

  // Derive live on-chain vault figures from continuous progress [0..1]
  const metrics = useMemo(() => {
    const activeStageIndex: 0 | 1 | 2 =
      progress < 0.34 ? 0 : progress < 0.68 ? 1 : 2;

    let founderWalletUsdc = 500;
    let remainingDebtUsdc = 525;
    let repaidToPoolUsdc = 0;
    let checkoutVolumeUsdc = 0;
    let founderSplitPct = 100;
    let poolSplitPct = 0;
    let payoffCapActive = false;

    if (progress < 0.34) {
      const t = clamp(progress / 0.34, 0, 1);
      founderWalletUsdc = lerp(0, 500, Math.min(1, t * 1.4));
      remainingDebtUsdc = lerp(0, 525, Math.min(1, t * 1.4));
      repaidToPoolUsdc = 0;
      checkoutVolumeUsdc = 0;
      founderSplitPct = 100;
      poolSplitPct = 0;
    } else if (progress < 0.68) {
      const t = clamp((progress - 0.34) / 0.34, 0, 1);
      checkoutVolumeUsdc = lerp(0, 1500, t);
      const poolShare = checkoutVolumeUsdc * 0.2;
      const founderShare = checkoutVolumeUsdc * 0.8;
      repaidToPoolUsdc = poolShare;
      remainingDebtUsdc = Math.max(0, 525 - poolShare);
      founderWalletUsdc = 500 + founderShare;
      founderSplitPct = 80;
      poolSplitPct = 20;
    } else {
      const t = clamp((progress - 0.68) / 0.32, 0, 1);
      const finalCheckout = lerp(0, 1500, Math.min(1, t * 1.25));
      checkoutVolumeUsdc = 1500 + finalCheckout;
      const rawFinalPool = finalCheckout * 0.2;
      const cappedFinalPool = Math.min(225, rawFinalPool);
      const finalFounder = finalCheckout - cappedFinalPool;
      repaidToPoolUsdc = 300 + cappedFinalPool;
      remainingDebtUsdc = Math.max(0, 525 - repaidToPoolUsdc);
      founderWalletUsdc = 1700 + finalFounder;
      payoffCapActive = rawFinalPool >= 225 || remainingDebtUsdc <= 0.01;
      if (remainingDebtUsdc <= 0.01) {
        founderSplitPct = 100;
        poolSplitPct = 0;
      } else {
        founderSplitPct = 80;
        poolSplitPct = 20;
      }
    }

    const debtClearedPct = clamp((repaidToPoolUsdc / 525) * 100, 0, 100);

    return {
      activeStageIndex,
      activeStage: VAULT_STAGES[activeStageIndex],
      founderWalletUsdc,
      remainingDebtUsdc,
      repaidToPoolUsdc,
      checkoutVolumeUsdc,
      founderSplitPct,
      poolSplitPct,
      debtClearedPct,
      payoffCapActive,
    };
  }, [progress]);

  const founderStroke =
    metrics.activeStageIndex === 2 && metrics.remainingDebtUsdc <= 0.01
      ? 7.5
      : metrics.activeStageIndex === 1
        ? 6
        : 4.5;
  const poolStroke =
    metrics.activeStageIndex === 1
      ? 3.5
      : metrics.activeStageIndex === 2 && !metrics.payoffCapActive
        ? 2.5
        : 1.5;
  const poolOpacity =
    metrics.activeStageIndex === 1
      ? 0.9
      : metrics.activeStageIndex === 2 && metrics.remainingDebtUsdc <= 0.01
        ? 0.24
        : 0.45;
  const advanceFlowActive = metrics.activeStageIndex === 0;

  return (
    <section
      id="how-it-works"
      aria-label="Interactive vault lifecycle"
      className="border-t border-[#E4E4E7] bg-[#EFEFEF]"
    >
      {/* Tall scroll track on desktop so the sticky stage scrubs smoothly with scroll */}
      <div ref={trackRef} className="relative lg:h-[245vh]">
        <div className="py-20 lg:sticky lg:top-[72px] lg:flex lg:min-h-[calc(100dvh-72px)] lg:items-center lg:py-12">
          <div className="kite-wrap w-full">
            {/* Section heading */}
            <div className="flex flex-col justify-between gap-6 pb-8 lg:flex-row lg:items-end">
              <div className="max-w-2xl">
                <div className="landing-sm font-medium text-[#1D4ED8]">
                  How It Works
                </div>
                <h2 className="landing-heading mt-2 text-[#18181B]">
                  How a Kite advance moves from draw to zero
                </h2>
                <p className="landing-body mt-3 max-w-[58ch] text-[#52525B]">
                  Scroll through the vault lifecycle or scrub the timeline to
                  watch liquidity disburse, repay from each checkout, and stop
                  automatically at zero debt.
                </p>
              </div>

              {/* Connected segmented radio control for direct stage interaction */}
              <fieldset
                aria-label="Select vault lifecycle stage"
                className="w-full max-w-md lg:w-auto lg:min-w-[340px]"
              >
                <legend className="sr-only">Vault lifecycle stage</legend>
                <div className="grid grid-cols-3 rounded-md border border-[#D4D4D8] bg-[#E4E4E7]/80 p-[3px]">
                  {VAULT_STAGES.map((stage) => {
                    const checked = metrics.activeStageIndex === stage.index;
                    return (
                      <label
                        key={stage.stepLabel}
                        data-checked={checked}
                        className={`landing-sm flex min-h-[36px] cursor-pointer items-center justify-center rounded-[4px] px-3 py-1.5 font-medium transition-colors duration-150 ${
                          checked
                            ? "bg-white text-[#1D4ED8] shadow-[0_1px_2px_rgba(24,24,27,0.06)] ring-1 ring-inset ring-[#D4D4D8]"
                            : "text-[#52525B] hover:text-[#18181B]"
                        }`}
                      >
                        <input
                          type="radio"
                          name="vault-lifecycle-stage"
                          value={stage.index}
                          checked={checked}
                          onChange={() =>
                            jumpToProgress(stage.anchorProgress, true)
                          }
                          className="sr-only"
                        />
                        <span>{stage.stepLabel}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            </div>

            {/* Crisp White Editorial Stage Container */}
            <div className="grid grid-cols-1 overflow-hidden rounded-md border border-[#D4D4D8] bg-white shadow-[0_14px_36px_-28px_rgba(24,24,27,0.16)] lg:grid-cols-12">
              {/* Left 5 columns: Active stage narrative + clickable 3-stage vertical rail */}
              <div className="flex flex-col justify-between border-b border-[#D4D4D8] p-6 sm:p-8 lg:col-span-5 lg:border-r lg:border-b-0">
                <div className="divide-y divide-[#D4D4D8]/80">
                  {VAULT_STAGES.map((stage) => {
                    const isActive = metrics.activeStageIndex === stage.index;
                    const StageIcon = stage.icon;
                    return (
                      <div
                        key={stage.stepLabel}
                        onClick={() =>
                          jumpToProgress(stage.anchorProgress, true)
                        }
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            jumpToProgress(stage.anchorProgress, true);
                          }
                        }}
                        className={`cursor-pointer py-5 transition-opacity duration-200 first:pt-0 last:pb-0 ${
                          isActive
                            ? "opacity-100"
                            : "opacity-50 hover:opacity-85"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span
                            className={`landing-sm inline-flex items-center gap-2 font-medium ${
                              isActive ? "text-[#1D4ED8]" : "text-[#52525B]"
                            }`}
                          >
                            <span
                              className={`inline-flex h-6 w-6 items-center justify-center rounded-[4px] border ${
                                isActive
                                  ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                                  : "border-[#D4D4D8] bg-[#F5F5F5] text-[#52525B]"
                              }`}
                            >
                              <StageIcon
                                className="h-3.5 w-3.5"
                                strokeWidth={1.75}
                              />
                            </span>
                            <span>{stage.stepLabel}</span>
                          </span>
                          <span className="rounded-[4px] border border-[#D4D4D8] bg-[#F5F5F5] px-2 py-0.5 font-mono text-[11px] font-medium text-[#52525B] tabular-nums">
                            {stage.instruction}
                          </span>
                        </div>
                        <h3 className="font-editorial mt-2.5 text-[21px] leading-[1.2] text-[#18181B]">
                          {stage.title}
                        </h3>
                        <p className="landing-sm mt-2 max-w-[48ch] text-[#52525B]">
                          {stage.summary}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Direct interactive timeline scrubber */}
                <div className="mt-7 border-t border-[#D4D4D8] pt-5">
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="vault-story-scrubber"
                      className="landing-sm inline-flex items-center gap-2 font-medium text-[#18181B]"
                    >
                      <SlidersHorizontal
                        className="h-3.5 w-3.5 text-[#1D4ED8]"
                        strokeWidth={1.75}
                      />
                      <span>Scrub lifecycle progress</span>
                    </label>
                    <span className="font-mono text-[13px] font-semibold text-[#1D4ED8] tabular-nums">
                      {Math.round(progress * 100)}%
                    </span>
                  </div>
                  <div className="mt-3">
                    <input
                      id="vault-story-scrubber"
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(progress * 100)}
                      onChange={(e) =>
                        jumpToProgress(Number(e.target.value) / 100, false)
                      }
                      aria-label="Scrub through the 3-stage Kite advance lifecycle"
                      className="kite-editorial-slider"
                    />
                  </div>
                </div>
              </div>

              {/* Right 7 columns: Subtle textured Cobalt mat framing the white live walkthrough card */}
              <div className="bg-[#FAFAFA] p-3.5 sm:p-5 lg:col-span-7">
                <div
                  className="h-full rounded-md border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 sm:p-5"
                  style={{
                    backgroundImage:
                      "radial-gradient(rgba(29, 78, 216, 0.16) 1px, transparent 1px), repeating-linear-gradient(-45deg, rgba(29, 78, 216, 0.025) 0px, rgba(29, 78, 216, 0.025) 1px, transparent 1px, transparent 10px)",
                    backgroundSize: "14px 14px, 14px 14px",
                  }}
                >
                  <div className="flex h-full flex-col justify-between rounded-md border border-[#D4D4D8] bg-white p-5 shadow-[0_10px_28px_-16px_rgba(29,78,216,0.22),0_1px_3px_rgba(24,24,27,0.06)] sm:p-6">
                    {/* Live SVG liquidity routing diagram */}
                    <div className="relative border-b border-[#D4D4D8] pb-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="landing-sm font-medium text-[#52525B]">
                          Live on-chain liquidity routing
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[12px] font-medium text-[#1D4ED8] tabular-nums">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#1D4ED8]" />
                          {metrics.activeStageIndex === 0
                            ? "Disbursing 500.00 kUSDC"
                            : metrics.remainingDebtUsdc <= 0.01
                              ? "Debt cleared: 100% to founder"
                              : `${metrics.founderSplitPct}% founder / ${metrics.poolSplitPct}% pool`}
                        </span>
                      </div>

                      <svg
                        viewBox="0 0 640 240"
                        role="img"
                        aria-label="Interactive diagram showing capital flowing between LenderPool, MerchantVault, and Founder Wallet"
                        className="mt-5 h-auto w-full"
                      >
                        <defs>
                          <linearGradient
                            id="kiteCobaltStream"
                            x1="0%"
                            y1="0%"
                            x2="100%"
                            y2="0%"
                          >
                            <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.35" />
                            <stop offset="55%" stopColor="#1D4ED8" stopOpacity="0.95" />
                            <stop offset="100%" stopColor="#3B82F6" stopOpacity="1" />
                          </linearGradient>
                          <linearGradient
                            id="kiteRepayStream"
                            x1="0%"
                            y1="0%"
                            x2="100%"
                            y2="0%"
                          >
                            <stop offset="0%" stopColor="#52525B" stopOpacity="0.25" />
                            <stop offset="100%" stopColor="#18181B" stopOpacity="0.85" />
                          </linearGradient>
                        </defs>

                        {/* Background guide tracks */}
                        <path
                          d="M 164 120 C 240 120, 260 66, 336 66 L 474 66"
                          fill="none"
                          stroke="#E4E4E7"
                          strokeWidth="12"
                          strokeLinecap="round"
                        />
                        <path
                          d="M 164 120 C 240 120, 260 174, 336 174 L 474 174"
                          fill="none"
                          stroke="#E4E4E7"
                          strokeWidth="8"
                          strokeLinecap="round"
                        />

                        {/* Upper stream: Founder Wallet */}
                        <path
                          d="M 164 120 C 240 120, 260 66, 336 66 L 474 66"
                          fill="none"
                          stroke="url(#kiteCobaltStream)"
                          strokeWidth={founderStroke}
                          strokeLinecap="round"
                          style={{
                            transition:
                              "stroke-width 200ms cubic-bezier(0.22, 1, 0.36, 1)",
                          }}
                        />

                        {/* Lower stream: LenderPool Repayment */}
                        <path
                          d="M 164 120 C 240 120, 260 174, 336 174 L 474 174"
                          fill="none"
                          stroke="url(#kiteRepayStream)"
                          strokeWidth={poolStroke}
                          strokeOpacity={poolOpacity}
                          strokeLinecap="round"
                          style={{
                            transition:
                              "stroke-width 200ms cubic-bezier(0.22, 1, 0.36, 1), stroke-opacity 200ms cubic-bezier(0.22, 1, 0.36, 1)",
                          }}
                        />

                        {/* Position-driven liquidity pulse dots */}
                        {(() => {
                          const pulseT = (progress * 3) % 1;
                          const px = lerp(176, 464, pulseT);
                          const pyUpper =
                            pulseT < 0.45 ? lerp(120, 66, pulseT / 0.45) : 66;
                          const pyLower =
                            pulseT < 0.45 ? lerp(120, 174, pulseT / 0.45) : 174;
                          return (
                            <>
                              <circle
                                cx={px}
                                cy={pyUpper}
                                r="5.5"
                                fill="#1D4ED8"
                                stroke="#FFFFFF"
                                strokeWidth="2"
                              />
                              {metrics.poolSplitPct > 0 && (
                                <circle
                                  cx={px}
                                  cy={pyLower}
                                  r="4.5"
                                  fill="#18181B"
                                  stroke="#FFFFFF"
                                  strokeWidth="1.5"
                                />
                              )}
                            </>
                          );
                        })()}

                        {/* Left Node: Source */}
                        <rect
                          x="12"
                          y="78"
                          width="152"
                          height="84"
                          rx="6"
                          fill="#FFFFFF"
                          stroke={advanceFlowActive ? "#1D4ED8" : "#D4D4D8"}
                          strokeWidth="1.25"
                        />
                        <text
                          x="28"
                          y="108"
                          fill="#52525B"
                          fontSize="12.5"
                          fontWeight="500"
                        >
                          {advanceFlowActive ? "Liquidity source" : "Customer checkout"}
                        </text>
                        <text
                          x="28"
                          y="136"
                          fill="#18181B"
                          fontSize="16"
                          fontWeight="600"
                        >
                          {advanceFlowActive
                            ? "LenderPool PDA"
                            : formatUsdc(metrics.checkoutVolumeUsdc)}
                        </text>

                        {/* Center Junction: MerchantVault compute_split */}
                        <rect
                          x="226"
                          y="98"
                          width="44"
                          height="44"
                          rx="6"
                          fill="#FFFFFF"
                          stroke="#1D4ED8"
                          strokeWidth="1.5"
                        />
                        <path
                          d="M248 110L256 118.5L248 129L240 118.5L248 110Z"
                          stroke="#1D4ED8"
                          strokeWidth="1.7"
                          fill="#EFF6FF"
                        />

                        {/* Upper Right Node: Founder Payout Wallet */}
                        <rect
                          x="474"
                          y="24"
                          width="154"
                          height="84"
                          rx="6"
                          fill="#FFFFFF"
                          stroke="#1D4ED8"
                          strokeWidth="1.35"
                        />
                        <text
                          x="490"
                          y="54"
                          fill="#1D4ED8"
                          fontSize="12.5"
                          fontWeight="600"
                        >
                          Founder wallet ({metrics.founderSplitPct}%)
                        </text>
                        <text
                          x="490"
                          y="82"
                          fill="#18181B"
                          fontSize="16"
                          fontWeight="600"
                        >
                          {formatUsdc(metrics.founderWalletUsdc)}
                        </text>

                        {/* Lower Right Node: LenderPool Repayment */}
                        <rect
                          x="474"
                          y="132"
                          width="154"
                          height="84"
                          rx="6"
                          fill="#FFFFFF"
                          stroke={
                            metrics.remainingDebtUsdc <= 0.01
                              ? "#BFDBFE"
                              : "#D4D4D8"
                          }
                          strokeWidth="1.25"
                        />
                        <text
                          x="490"
                          y="162"
                          fill={
                            metrics.remainingDebtUsdc <= 0.01
                              ? "#1D4ED8"
                              : "#52525B"
                          }
                          fontSize="12.5"
                          fontWeight="500"
                        >
                          {metrics.remainingDebtUsdc <= 0.01
                            ? "Obligation settled"
                            : `Pool repay (${metrics.poolSplitPct}%)`}
                        </text>
                        <text
                          x="490"
                          y="190"
                          fill="#18181B"
                          fontSize="16"
                          fontWeight="600"
                        >
                          {formatUsdc(metrics.repaidToPoolUsdc)}
                        </text>
                      </svg>
                    </div>

                    {/* Live hairline-separated vault balance readouts */}
                    <div className="grid grid-cols-1 divide-y divide-[#D4D4D8] pt-6 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                      <div className="pb-5 sm:pr-5 sm:pb-0">
                        <div className="landing-sm text-[#52525B]">
                          Founder cumulative payout
                        </div>
                        <div className="mt-1 font-mono text-[25px] font-semibold tracking-[-0.02em] text-[#1D4ED8] tabular-nums">
                          {formatUsdc(metrics.founderWalletUsdc)}
                        </div>
                      </div>

                      <div className="py-5 sm:px-5 sm:py-0">
                        <div className="landing-sm text-[#52525B]">
                          Remaining debt
                        </div>
                        <div className="mt-1 font-mono text-[25px] font-semibold tracking-[-0.02em] text-[#18181B] tabular-nums">
                          {formatUsdc(metrics.remainingDebtUsdc)}
                        </div>
                      </div>

                      <div className="pt-5 sm:pl-5 sm:pt-0">
                        <div className="landing-sm text-[#52525B]">
                          Advance repaid
                        </div>
                        <div className="mt-1 font-mono text-[25px] font-semibold tracking-[-0.02em] text-[#1D4ED8] tabular-nums">
                          {metrics.debtClearedPct.toFixed(0)}%
                        </div>
                      </div>
                    </div>

                    {/* Debt repayment progress bar */}
                    <div className="mt-6">
                      <div className="h-2 w-full overflow-hidden rounded-[3px] bg-[#E4E4E7]">
                        <div
                          className="h-full rounded-[2px] bg-[#1D4ED8] transition-[width] duration-150 ease-out"
                          style={{ width: `${metrics.debtClearedPct}%` }}
                        />
                      </div>
                      <div className="landing-sm mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[#52525B] tabular-nums">
                        <span>
                          {formatUsdc(metrics.repaidToPoolUsdc)} repaid of $525.00
                          obligation
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#1D4ED8]">
                          {metrics.payoffCapActive ? (
                            <Lock
                              className="h-3.5 w-3.5 shrink-0"
                              strokeWidth={1.75}
                            />
                          ) : (
                            <ShieldCheck
                              className="h-3.5 w-3.5 shrink-0"
                              strokeWidth={1.75}
                            />
                          )}
                          <span>
                            {metrics.payoffCapActive
                              ? "Final payoff cap enforced on-chain"
                              : "5.0% flat fee included"}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
