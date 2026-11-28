"use client";

import * as Progress from "@radix-ui/react-progress";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  BankIcon,
  ChartLineData01Icon,
  Coins01Icon,
  DollarCircleIcon,
} from "@hugeicons/core-free-icons";
import { baseUnitsToUsdc } from "@/lib/kite-program";
import { bnToBigInt, formatUsdc, shortenAddress } from "@/lib/format";
import type {
  LenderPoolAccount,
  MerchantVaultAccount,
} from "@/lib/kite-program";

export interface DashboardKpisProps {
  loading: boolean;
  activeAddress: string | null;
  activeAddressSource: "solana" | "pollar" | null;
  walletKusdcBase: bigint;
  walletSol: number;
  lenderPool: LenderPoolAccount | null;
  poolLiquidityBase: bigint;
  merchantVault: MerchantVaultAccount | null;
}

export function DashboardKpis({
  loading,
  activeAddress,
  activeAddressSource,
  walletKusdcBase,
  walletSol,
  lenderPool,
  poolLiquidityBase,
  merchantVault,
}: DashboardKpisProps) {
  const walletUsdc = baseUnitsToUsdc(walletKusdcBase);
  const poolLiquidityUsdc = baseUnitsToUsdc(poolLiquidityBase);
  const feeBps = lenderPool?.defaultFeeBps ?? 500;
  const feePct = (feeBps / 100).toFixed(1);

  const creditLimitBase = merchantVault
    ? bnToBigInt(merchantVault.creditLimit)
    : 0n;
  const remainingDebtBase = merchantVault
    ? bnToBigInt(merchantVault.remainingDebt)
    : 0n;
  const totalRepaidBase = merchantVault
    ? bnToBigInt(merchantVault.totalRepaid)
    : 0n;
  const totalVolumeBase = merchantVault
    ? bnToBigInt(merchantVault.totalVolume)
    : 0n;

  const creditLimitUsdc = baseUnitsToUsdc(creditLimitBase);
  const remainingDebtUsdc = baseUnitsToUsdc(remainingDebtBase);
  const totalRepaidUsdc = baseUnitsToUsdc(totalRepaidBase);
  const totalVolumeUsdc = baseUnitsToUsdc(totalVolumeBase);

  const repaymentBps = merchantVault?.repaymentBps ?? 2000;
  const lenderPct = Math.round(repaymentBps / 100);
  const merchantPct = 100 - lenderPct;

  const maxObligationBase =
    creditLimitBase > 0n
      ? creditLimitBase + (creditLimitBase * BigInt(feeBps)) / 10_000n
      : remainingDebtBase;
  const obligationScaleBase =
    maxObligationBase > remainingDebtBase ? maxObligationBase : remainingDebtBase;

  let progressPct = 0;
  let progressStateLabel = "Register store to activate split";

  if (merchantVault) {
    if (remainingDebtBase > 0n && obligationScaleBase > 0n) {
      // Track current remaining obligation against max line obligation so prior
      // lifetime totalRepaid never inflates a fresh advance's initial progress.
      progressPct =
        Number((remainingDebtBase * 10_000n) / obligationScaleBase) / 100;
      progressStateLabel = `Auto-repaying (${merchantPct}/${lenderPct})`;
    } else if (remainingDebtBase === 0n && totalRepaidBase > 0n) {
      progressPct = 100;
      progressStateLabel = "Advance cleared · Ready to draw";
    } else {
      progressPct = 0;
      progressStateLabel = "Vault active · Ready to draw";
    }
  }

  const clampedPct = Math.max(0, Math.min(100, progressPct));

  return (
    <section
      id="overview"
      aria-label="Treasury key metrics"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {/* 1. Wallet kUSDC */}
      <div className="min-w-0 rounded-xl border border-[#E4E4E7] bg-white p-5">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-medium text-[#52525B]">
            Wallet kUSDC
          </span>
          <HugeiconsIcon
            icon={Coins01Icon}
            size={17}
            strokeWidth={1.7}
            className="text-[#52525B]"
          />
        </div>

        <div className="mt-3">
          {loading && !activeAddress ? (
            <div className="h-8 w-32 animate-pulse rounded-md bg-[#EFEFEF]" />
          ) : (
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-[26px] font-medium tracking-tight text-[#18181B] tabular-nums">
                {formatUsdc(walletUsdc)}
              </span>
              <span className="font-mono text-[12px] font-medium text-[#1D4ED8]">
                kUSDC
              </span>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E4E4E7] pt-3 text-[12px]">
          <span className="truncate font-mono text-[#52525B] tabular-nums">
            {activeAddress
              ? `${walletSol.toFixed(3)} SOL gas`
              : "No wallet connected"}
          </span>
          {activeAddress && (
            <span className="shrink-0 rounded bg-[#F5F5F5] px-1.5 py-0.5 font-mono text-[11px] text-[#52525B]">
              {activeAddressSource === "pollar" ? "Pollar · " : ""}
              {shortenAddress(activeAddress, 3)}
            </span>
          )}
        </div>
      </div>

      {/* 2. Credit Limit & Pool Liquidity */}
      <div className="min-w-0 rounded-xl border border-[#E4E4E7] bg-white p-5">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-medium text-[#52525B]">
            Credit limit
          </span>
          <HugeiconsIcon
            icon={BankIcon}
            size={17}
            strokeWidth={1.7}
            className="text-[#52525B]"
          />
        </div>

        <div className="mt-3">
          {merchantVault ? (
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-[26px] font-medium tracking-tight text-[#18181B] tabular-nums">
                {formatUsdc(creditLimitUsdc)}
              </span>
              <span className="font-mono text-[12px] text-[#52525B]">max</span>
            </div>
          ) : (
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[26px] font-medium tracking-tight text-[#52525B] tabular-nums">
                $0.00
              </span>
              <span className="rounded-full bg-[#EFEFEF] px-2 py-0.5 text-[11px] font-medium text-[#52525B]">
                Unregistered
              </span>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E4E4E7] pt-3 text-[12px]">
          <span className="text-[#52525B]">
            Pool{" "}
            <strong className="font-mono font-medium text-[#18181B] tabular-nums">
              {formatUsdc(poolLiquidityUsdc, { compact: true })}
            </strong>
          </span>
          <span className="rounded bg-[#F5F5F5] px-1.5 py-0.5 font-mono text-[11px] text-[#18181B] tabular-nums">
            {feePct}% flat fee
          </span>
        </div>
      </div>

      {/* 3. Remaining Debt */}
      <div className="min-w-0 rounded-xl border border-[#E4E4E7] bg-white p-5">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-medium text-[#52525B]">
            Remaining debt
          </span>
          <HugeiconsIcon
            icon={DollarCircleIcon}
            size={17}
            strokeWidth={1.7}
            className="text-[#52525B]"
          />
        </div>

        <div className="mt-3 flex items-baseline justify-between gap-2">
          <span className="font-mono text-[26px] font-medium tracking-tight text-[#18181B] tabular-nums">
            {formatUsdc(remainingDebtUsdc)}
          </span>
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
              !merchantVault
                ? "bg-[#EFEFEF] text-[#52525B]"
                : remainingDebtBase > 0n
                  ? "bg-[#FFFBEB] text-[#92400E]"
                  : "bg-[#EFF6FF] text-[#1D4ED8]"
            }`}
          >
            {!merchantVault
              ? "Pending"
              : remainingDebtBase > 0n
                ? "Repaying"
                : "Debt-Free"}
          </span>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E4E4E7] pt-3 text-[12px]">
          <span className="text-[#52525B]">
            Vol{" "}
            <strong className="font-mono font-medium text-[#18181B] tabular-nums">
              {formatUsdc(totalVolumeUsdc, { compact: true })}
            </strong>
          </span>
          <span className="text-[#52525B]">
            Repaid{" "}
            <strong className="font-mono font-medium text-[#1D4ED8] tabular-nums">
              {formatUsdc(totalRepaidUsdc, { compact: true })}
            </strong>
          </span>
        </div>
      </div>

      {/* 4. Live Repayment Progress Bar */}
      <div className="min-w-0 rounded-xl border border-[#E4E4E7] bg-white p-5">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-medium text-[#52525B]">
            {remainingDebtBase > 0n
              ? `${merchantPct}/${lenderPct} active obligation`
              : `${merchantPct}/${lenderPct} repayment status`}
          </span>
          <HugeiconsIcon
            icon={ChartLineData01Icon}
            size={17}
            strokeWidth={1.7}
            className="text-[#1D4ED8]"
          />
        </div>

        <div className="mt-3 flex items-baseline justify-between gap-2">
          <span className="font-mono text-[26px] font-medium tracking-tight text-[#18181B] tabular-nums">
            {remainingDebtBase > 0n
              ? formatUsdc(remainingDebtUsdc)
              : `${clampedPct.toFixed(1)}%`}
          </span>
          <span className="shrink-0 rounded bg-[#EFF6FF] px-2 py-0.5 font-mono text-[11px] font-medium text-[#1D4ED8] tabular-nums">
            {merchantPct}% You / {lenderPct}% Pool
          </span>
        </div>

        <div className="mt-3.5">
          <Progress.Root
            value={clampedPct}
            max={100}
            aria-label={
              remainingDebtBase > 0n
                ? "Remaining obligation relative to credit line"
                : "Advance repayment status"
            }
            className="relative h-2 w-full overflow-hidden rounded-full bg-[#E4E4E7]"
          >
            <Progress.Indicator
              className="h-full rounded-full bg-[#1D4ED8] transition-all duration-500 ease-out"
              style={{
                width: `${Math.max(clampedPct, remainingDebtBase > 0n ? 3 : 0)}%`,
              }}
            />
          </Progress.Root>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 text-[12px] text-[#52525B]">
          <span className="truncate">{progressStateLabel}</span>
          {remainingDebtBase > 0n && (
            <span className="shrink-0 font-mono text-[#18181B] tabular-nums">
              {formatUsdc(totalRepaidUsdc, { compact: true })} lifetime repaid
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
