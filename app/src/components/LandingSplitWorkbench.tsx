"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import {
  baseUnitsToUsdc,
  BPS_DENOMINATOR,
  computeRevenueSplit,
} from "@/lib/kite-program";
import { formatUsdc, usdcNumberToBigInt } from "@/lib/format";
import { LandingReveal } from "@/components/LandingReveal";

type VaultStateMode = "fresh" | "near_payoff" | "debt_free";

const SPLIT_MODES = [
  { label: "90 / 10", bps: 1000 },
  { label: "80 / 20", bps: 2000 },
  { label: "70 / 30", bps: 3000 },
] as const;

const VAULT_MODES: ReadonlyArray<{
  id: VaultStateMode;
  label: string;
}> = [
  { id: "fresh", label: "Active draw" },
  { id: "near_payoff", label: "Near payoff" },
  { id: "debt_free", label: "Debt free" },
];

const PROTOCOL_FEE_BPS = 500n; // 5.0% flat fee

export function LandingSplitWorkbench() {
  const [advanceUsdc, setAdvanceUsdc] = useState<number>(1000);
  const [checkoutUsdc, setCheckoutUsdc] = useState<number>(1250);
  const [repaymentBps, setRepaymentBps] = useState<number>(2000);
  const [vaultMode, setVaultMode] = useState<VaultStateMode>("fresh");

  const result = useMemo(() => {
    const principalBase = usdcNumberToBigInt(advanceUsdc);
    const feeBase = (principalBase * PROTOCOL_FEE_BPS) / BPS_DENOMINATOR;
    const totalObligationBase = principalBase + feeBase;

    const currentDebtBase =
      vaultMode === "debt_free"
        ? 0n
        : vaultMode === "near_payoff"
          ? (totalObligationBase * 18n) / 100n
          : totalObligationBase;

    const grossCheckoutBase = usdcNumberToBigInt(checkoutUsdc);
    const { lenderShare, merchantShare } = computeRevenueSplit(
      grossCheckoutBase,
      currentDebtBase,
      repaymentBps
    );

    const rawLenderShare =
      (grossCheckoutBase * BigInt(repaymentBps)) / BPS_DENOMINATOR;
    const isCapped = currentDebtBase > 0n && rawLenderShare > currentDebtBase;
    const remainingAfterBase =
      currentDebtBase > lenderShare ? currentDebtBase - lenderShare : 0n;

    const founderPct =
      grossCheckoutBase > 0n
        ? Number((merchantShare * 10_000n) / grossCheckoutBase) / 100
        : 100;
    const poolPct = Math.max(0, 100 - founderPct);

    let checkoutsToZero = 0;
    if (currentDebtBase > 0n && grossCheckoutBase > 0n) {
      let simulatedDebt = currentDebtBase;
      while (simulatedDebt > 0n && checkoutsToZero < 500) {
        const step = computeRevenueSplit(
          grossCheckoutBase,
          simulatedDebt,
          repaymentBps
        );
        if (step.lenderShare <= 0n) break;
        simulatedDebt -= step.lenderShare;
        checkoutsToZero += 1;
      }
    }

    return {
      feeUsdc: baseUnitsToUsdc(feeBase),
      totalObligationUsdc: baseUnitsToUsdc(totalObligationBase),
      currentDebtUsdc: baseUnitsToUsdc(currentDebtBase),
      founderUsdc: baseUnitsToUsdc(merchantShare),
      poolUsdc: baseUnitsToUsdc(lenderShare),
      remainingAfterUsdc: baseUnitsToUsdc(remainingAfterBase),
      founderPct,
      poolPct,
      isCapped,
      checkoutsToZero,
    };
  }, [advanceUsdc, checkoutUsdc, repaymentBps, vaultMode]);

  const configuredPoolPct = Math.round(repaymentBps / 100);
  const configuredFounderPct = 100 - configuredPoolPct;

  return (
    <section
      id="workbench"
      className="border-t border-[#E4E4E7] bg-[#F5F5F5] py-24 lg:py-28"
    >
      <div className="kite-wrap">
        <LandingReveal>
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <div className="landing-sm font-medium text-[#1D4ED8]">
                Advance &amp; Split Calculator
              </div>
              <h2 className="landing-heading mt-2 text-[#18181B]">
                Model your advance and checkout split
              </h2>
              <p className="landing-body mt-4 max-w-[60ch] text-[#52525B]">
                Every calculation runs through the exact integer floor division
                used on-chain in compute_split. Slide your advance draw,
                checkout volume, and repayment share to inspect real settlement
                figures.
              </p>
            </div>

            <Link
              href="/dashboard"
              className="kite-paper-cta landing-sm inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-full border border-[#D4D4D8] bg-white px-5 font-medium text-[#18181B] lg:self-end"
            >
              <span>Open Founder Dashboard</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </Link>
          </div>
        </LandingReveal>

        {/* Unified white calculator surface separated cleanly by 1px #E4E4E7 borders */}
        <LandingReveal delayMs={90}>
          <div className="mt-10 grid grid-cols-1 divide-y divide-[#E4E4E7] overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white shadow-[0_20px_50px_-34px_rgba(24,24,27,0.12)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            {/* Left 5 columns: Interactive sliders & segmented controls */}
            <div className="space-y-7 p-6 sm:p-8 lg:col-span-5">
              {/* Control 1: Advance principal slider */}
              <div>
                <div className="flex items-baseline justify-between gap-3">
                  <label
                    htmlFor="workbench-advance-slider"
                    className="landing-body font-medium text-[#18181B]"
                  >
                    Advance draw
                  </label>
                  <span className="font-mono text-[18px] font-semibold text-[#1D4ED8] tabular-nums">
                    {formatUsdc(advanceUsdc)} kUSDC
                  </span>
                </div>
                <div className="mt-3.5">
                  <input
                    id="workbench-advance-slider"
                    type="range"
                    min={250}
                    max={5000}
                    step={50}
                    value={advanceUsdc}
                    onChange={(e) => setAdvanceUsdc(Number(e.target.value))}
                    className="kite-editorial-slider"
                  />
                </div>
                <div className="landing-sm mt-2 flex items-center justify-between text-[#52525B] tabular-nums">
                  <span>5.0% flat fee: {formatUsdc(result.feeUsdc)}</span>
                  <span>
                    Total obligation: {formatUsdc(result.totalObligationUsdc)}
                  </span>
                </div>
              </div>

              {/* Control 2: Checkout payment slider */}
              <div className="border-t border-[#E4E4E7] pt-7">
                <div className="flex items-baseline justify-between gap-3">
                  <label
                    htmlFor="workbench-checkout-slider"
                    className="landing-body font-medium text-[#18181B]"
                  >
                    Incoming checkout payment
                  </label>
                  <span className="font-mono text-[18px] font-semibold text-[#18181B] tabular-nums">
                    {formatUsdc(checkoutUsdc)}
                  </span>
                </div>
                <div className="mt-3.5">
                  <input
                    id="workbench-checkout-slider"
                    type="range"
                    min={50}
                    max={10000}
                    step={50}
                    value={checkoutUsdc}
                    onChange={(e) => setCheckoutUsdc(Number(e.target.value))}
                    className="kite-editorial-slider"
                  />
                </div>
                <div className="landing-sm mt-2 flex items-center justify-between font-mono text-[12px] text-[#52525B] tabular-nums">
                  <span>$50 min</span>
                  <span>$10,000 max</span>
                </div>
              </div>

              {/* Control 3: Connected segmented radio control for split ratio */}
              <fieldset className="border-t border-[#E4E4E7] pt-7">
                <div className="flex items-baseline justify-between gap-2">
                  <legend className="landing-body font-medium text-[#18181B]">
                    Repayment split example
                  </legend>
                  <span className="font-mono text-[12px] text-[#52525B] tabular-nums">
                    {configuredFounderPct}% founder / {configuredPoolPct}% pool
                  </span>
                </div>
                <div className="kite-segmented-track mt-3.5 grid-cols-3">
                  {SPLIT_MODES.map((preset) => {
                    const checked = repaymentBps === preset.bps;
                    return (
                      <label
                        key={preset.bps}
                        data-checked={checked}
                        className="kite-segmented-option font-mono text-[13px] font-medium tabular-nums"
                      >
                        <input
                          type="radio"
                          name="workbench-split-ratio"
                          value={preset.bps}
                          checked={checked}
                          onChange={() => setRepaymentBps(preset.bps)}
                          className="sr-only"
                        />
                        <span>{preset.label}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {/* Control 4: Connected segmented radio control for vault debt state */}
              <fieldset className="border-t border-[#E4E4E7] pt-7">
                <div className="flex items-baseline justify-between gap-2">
                  <legend className="landing-body font-medium text-[#18181B]">
                    Vault balance state
                  </legend>
                  <span className="font-mono text-[12px] text-[#52525B] tabular-nums">
                    Debt: {formatUsdc(result.currentDebtUsdc)}
                  </span>
                </div>
                <div className="kite-segmented-track mt-3.5 grid-cols-3">
                  {VAULT_MODES.map((mode) => {
                    const checked = vaultMode === mode.id;
                    return (
                      <label
                        key={mode.id}
                        data-checked={checked}
                        className="kite-segmented-option landing-sm font-medium"
                      >
                        <input
                          type="radio"
                          name="workbench-vault-mode"
                          value={mode.id}
                          checked={checked}
                          onChange={() => setVaultMode(mode.id)}
                          className="sr-only"
                        />
                        <span>{mode.label}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            </div>

            {/* Right 7 columns: Live atomic split breakdown */}
            <div className="flex flex-col justify-between bg-[#FAFAFA] p-6 sm:p-8 lg:col-span-7">
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#E4E4E7] pb-6">
                  <div>
                    <div className="landing-sm text-[#52525B]">
                      Atomic SPL transfer settlement
                    </div>
                    <div className="font-editorial mt-1 text-[34px] leading-[1.08] text-[#18181B] tabular-nums sm:text-[40px]">
                      {formatUsdc(checkoutUsdc)} gross checkout
                    </div>
                  </div>
                  <span className="rounded-full bg-[#EFEFEF] px-3 py-1 font-mono text-[12px] font-medium text-[#52525B] tabular-nums">
                    pay_checkout instruction
                  </span>
                </div>

                {/* Proportional flow meter */}
                <div className="mt-7">
                  <div className="landing-sm flex items-center justify-between font-medium tabular-nums">
                    <span className="text-[#1D4ED8]">
                      Founder wallet ({result.founderPct.toFixed(1)}%)
                    </span>
                    <span className="text-[#52525B]">
                      LenderPool repay ({result.poolPct.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="mt-3 flex h-3.5 w-full overflow-hidden rounded-full bg-[#E4E4E7]">
                    <div
                      className="h-full bg-[#1D4ED8] transition-[width] duration-200 ease-out"
                      style={{ width: `${result.founderPct}%` }}
                    />
                    {result.poolPct > 0 && (
                      <div
                        className="h-full bg-[#18181B] transition-[width] duration-200 ease-out"
                        style={{ width: `${result.poolPct}%` }}
                      />
                    )}
                  </div>
                </div>

                {/* Crisp hairline-divided readout lanes */}
                <div className="mt-8 grid grid-cols-1 divide-y divide-[#E4E4E7] border-t border-[#E4E4E7] pt-6 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                  <div className="pb-6 sm:pr-6 sm:pb-0">
                    <div className="landing-sm font-medium text-[#1D4ED8]">
                      Instant to founder wallet
                    </div>
                    <div className="mt-2 font-mono text-[32px] font-semibold tracking-[-0.025em] text-[#18181B] tabular-nums">
                      {formatUsdc(result.founderUsdc)}
                    </div>
                    <p className="landing-sm mt-2 text-[#52525B]">
                      Routed straight to your Pollar or Solana token account
                      with zero settlement delay.
                    </p>
                  </div>

                  <div className="pt-6 sm:pl-6 sm:pt-0">
                    <div className="landing-sm font-medium text-[#52525B]">
                      Auto-repay to LenderPool
                    </div>
                    <div className="mt-2 font-mono text-[32px] font-semibold tracking-[-0.025em] text-[#1D4ED8] tabular-nums">
                      {formatUsdc(result.poolUsdc)}
                    </div>
                    <p className="landing-sm mt-2 text-[#52525B] tabular-nums">
                      Remaining debt after checkout:{" "}
                      <span className="font-mono font-medium text-[#18181B]">
                        {formatUsdc(result.remainingAfterUsdc)}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Payoff cadence & exact final cap callout */}
              <div className="mt-7 space-y-4">
                <div className="landing-body flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4E7] pt-5 text-[#52525B] tabular-nums">
                  <span>Estimated checkouts to clear current balance</span>
                  <span className="font-mono font-semibold text-[#18181B]">
                    {result.currentDebtUsdc <= 0
                      ? "0 checkouts remaining (debt free)"
                      : `${result.checkoutsToZero} ${
                          result.checkoutsToZero === 1
                            ? "checkout"
                            : "checkouts"
                        } at ${formatUsdc(checkoutUsdc)}`}
                  </span>
                </div>

                {result.isCapped && (
                  <div className="flex items-start gap-3 border-l-2 border-[#1D4ED8] bg-[#EFF6FF]/70 py-2.5 pr-3 pl-4 text-[#18181B]">
                    <ShieldCheck
                      className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#1D4ED8]"
                      strokeWidth={1.75}
                    />
                    <p className="landing-sm text-[#18181B] tabular-nums">
                      <strong className="font-semibold text-[#1D4ED8]">
                        Final payoff cap active:
                      </strong>{" "}
                      pool repayment stops at{" "}
                      {formatUsdc(result.currentDebtUsdc)}, routing every extra
                      dollar straight to the founder wallet with zero
                      overpayment.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </LandingReveal>
      </div>
    </section>
  );
}
