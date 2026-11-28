"use client";

import { useMemo, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDataTransferHorizontalIcon,
  ArrowUpRight01Icon,
  Copy01Icon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import {
  baseUnitsToUsdc,
  BPS_DENOMINATOR,
  computeRevenueSplit,
} from "@/lib/kite-program";
import {
  bnToBigInt,
  formatUsdc,
  getExplorerAccountUrl,
  shortenAddress,
  usdcNumberToBigInt,
} from "@/lib/format";
import type { MerchantVaultAccount } from "@/lib/kite-program";

export interface DashboardSplitEngineProps {
  programId: string;
  lenderPoolPda: string;
  merchantVaultPda: string | null;
  escrowUsdcAta: string | null;
  escrowKusdcBase: bigint;
  merchantVault: MerchantVaultAccount | null;
}

const SAMPLE_DEBT_BASE = 1_050_000_000n;

export function DashboardSplitEngine({
  programId,
  lenderPoolPda,
  merchantVaultPda,
  escrowUsdcAta,
  escrowKusdcBase,
  merchantVault,
}: DashboardSplitEngineProps) {
  const [simulatedSaleUsdc, setSimulatedSaleUsdc] = useState<number>(500);
  const [previewSampleDebt, setPreviewSampleDebt] = useState<boolean>(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const liveRemainingDebtBase = merchantVault
    ? bnToBigInt(merchantVault.remainingDebt)
    : 0n;
  const repaymentBps = merchantVault?.repaymentBps ?? 2000;

  const hasLiveDebt = liveRemainingDebtBase > 0n;
  const effectiveDebtBase = hasLiveDebt
    ? liveRemainingDebtBase
    : previewSampleDebt
      ? SAMPLE_DEBT_BASE
      : 0n;

  const splitResult = useMemo(() => {
    const grossBase = usdcNumberToBigInt(simulatedSaleUsdc);
    const { lenderShare, merchantShare } = computeRevenueSplit(
      grossBase,
      effectiveDebtBase,
      repaymentBps
    );

    const rawLenderShare =
      (grossBase * BigInt(repaymentBps)) / BPS_DENOMINATOR;
    const isFinalPayoffCapped =
      effectiveDebtBase > 0n && rawLenderShare > effectiveDebtBase;

    const lenderUsdc = baseUnitsToUsdc(lenderShare);
    const merchantUsdc = baseUnitsToUsdc(merchantShare);
    const remainingAfterBase =
      effectiveDebtBase > lenderShare ? effectiveDebtBase - lenderShare : 0n;

    const merchantPct =
      grossBase > 0n
        ? Number((merchantShare * 10_000n) / grossBase) / 100
        : 100;
    const lenderPct = 100 - merchantPct;

    return {
      lenderUsdc,
      merchantUsdc,
      merchantPct,
      lenderPct,
      remainingAfterUsdc: baseUnitsToUsdc(remainingAfterBase),
      isFinalPayoffCapped,
    };
  }, [effectiveDebtBase, repaymentBps, simulatedSaleUsdc]);

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const lenderBpsPct = Math.round(repaymentBps / 100);
  const merchantBpsPct = 100 - lenderBpsPct;

  return (
    <section
      id="split-engine"
      className="min-w-0 rounded-xl border border-[#E4E4E7] bg-white p-5 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="inline-flex items-center rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#1D4ED8]">
            {merchantBpsPct}/{lenderBpsPct} Vault Engine
          </span>
          <h2 className="mt-2 text-[17px] font-medium text-[#18181B]">
            Live Revenue Split Preview
          </h2>
          <p className="mt-0.5 text-[13px] text-[#52525B]">
            Exact on-chain{" "}
            <code className="font-mono text-[12px] text-[#18181B]">
              computeRevenueSplit
            </code>{" "}
            floor-division output.
          </p>
        </div>

        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#F5F5F5] text-[#1D4ED8]">
          <HugeiconsIcon
            icon={ArrowDataTransferHorizontalIcon}
            size={18}
            strokeWidth={1.8}
          />
        </span>
      </div>

      {!hasLiveDebt && (
        <div className="mt-4 flex items-center gap-1 rounded-lg bg-[#F5F5F5] p-1 text-[12px]">
          <button
            type="button"
            onClick={() => setPreviewSampleDebt(true)}
            className={`min-h-8 flex-1 rounded-md px-2.5 py-1.5 font-medium transition ${
              previewSampleDebt
                ? "bg-white text-[#18181B] shadow-xs"
                : "text-[#52525B] hover:text-[#18181B]"
            }`}
          >
            Active advance ($1,050)
          </button>
          <button
            type="button"
            onClick={() => setPreviewSampleDebt(false)}
            className={`min-h-8 flex-1 rounded-md px-2.5 py-1.5 font-medium transition ${
              !previewSampleDebt
                ? "bg-white text-[#18181B] shadow-xs"
                : "text-[#52525B] hover:text-[#18181B]"
            }`}
          >
            Live vault ($0 debt)
          </button>
        </div>
      )}

      {/* Checkout slider */}
      <div className="mt-5 rounded-lg bg-[#F5F5F5]/80 p-4">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="dashboard-checkout-slider"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#18181B]"
          >
            <HugeiconsIcon
              icon={SlidersHorizontalIcon}
              size={14}
              strokeWidth={1.8}
              className="text-[#1D4ED8]"
            />
            <span>Incoming checkout</span>
          </label>
          <span className="font-mono text-[18px] font-medium text-[#18181B] tabular-nums">
            {formatUsdc(simulatedSaleUsdc)}
          </span>
        </div>

        <div className="mt-3">
          <input
            id="dashboard-checkout-slider"
            type="range"
            min={25}
            max={10000}
            step={25}
            value={simulatedSaleUsdc}
            onChange={(e) => setSimulatedSaleUsdc(Number(e.target.value))}
            className="kite-slider"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          {[100, 500, 1500, 5000, 8000].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setSimulatedSaleUsdc(preset)}
              className={`inline-flex min-h-8 items-center rounded-full border px-3 py-1 font-mono text-[12px] font-medium tabular-nums transition ${
                simulatedSaleUsdc === preset
                  ? "border-[#18181B] bg-[#18181B] text-white"
                  : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#18181B] hover:text-[#18181B]"
              }`}
            >
              ${preset.toLocaleString()}
            </button>
          ))}
        </div>
      </div>

      {/* Dual-segment bar */}
      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between text-[12px] font-medium">
          <span className="text-[#1D4ED8] tabular-nums">
            Founder ({splitResult.merchantPct.toFixed(1)}%)
          </span>
          <span className="text-[#18181B] tabular-nums">
            Pool repay ({splitResult.lenderPct.toFixed(1)}%)
          </span>
        </div>

        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#EFEFEF]">
          <div
            className="h-full bg-[#1D4ED8] transition-all duration-300"
            style={{ width: `${splitResult.merchantPct}%` }}
          />
          {splitResult.lenderPct > 0 && (
            <div
              className="h-full bg-[#18181B] transition-all duration-300"
              style={{ width: `${splitResult.lenderPct}%` }}
            />
          )}
        </div>
      </div>

      {splitResult.isFinalPayoffCapped && (
        <div className="mt-4 flex items-start gap-2 rounded-lg bg-[#EFF6FF] px-3 py-2.5 text-[13px] text-[#1D4ED8]">
          <HugeiconsIcon
            icon={ShieldCheckIcon}
            size={15}
            strokeWidth={1.9}
            className="mt-0.5 shrink-0"
          />
          <span>
            <strong>Final payoff cap:</strong> Pool share stops at{" "}
            <span className="font-mono tabular-nums">
              {formatUsdc(baseUnitsToUsdc(effectiveDebtBase))}
            </span>{" "}
            and routes excess directly to the founder.
          </span>
        </div>
      )}

      {/* Telemetry pair */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="min-w-0 rounded-lg bg-[#EFF6FF]/75 p-3.5">
          <div className="text-[12px] font-medium text-[#1D4ED8]">
            Instant to founder
          </div>
          <div className="mt-1 truncate font-mono text-[18px] font-medium text-[#18181B] tabular-nums sm:text-[20px]">
            {formatUsdc(splitResult.merchantUsdc)}
          </div>
          <div className="mt-1 text-[13px] text-[#52525B]">
            Payout wallet ATA
          </div>
        </div>

        <div className="min-w-0 rounded-lg bg-[#F5F5F5]/80 p-3.5">
          <div className="text-[12px] font-medium text-[#52525B]">
            Auto-repay to pool
          </div>
          <div className="mt-1 truncate font-mono text-[18px] font-medium text-[#18181B] tabular-nums sm:text-[20px]">
            {formatUsdc(splitResult.lenderUsdc)}
          </div>
          <div className="mt-1 truncate font-mono text-[12px] text-[#52525B] tabular-nums">
            {formatUsdc(splitResult.remainingAfterUsdc)} left
          </div>
        </div>
      </div>

      {/* Verified Devnet Accounts */}
      <div className="mt-5 border-t border-[#E4E4E7] pt-4">
        <div className="mb-2 flex items-center justify-between text-[12px] font-medium text-[#52525B]">
          <span>Devnet accounts</span>
          <span className="font-mono text-[#18181B] tabular-nums">
            Escrow {formatUsdc(baseUnitsToUsdc(escrowKusdcBase))}
          </span>
        </div>

        <div className="divide-y divide-[#E4E4E7]">
          <AccountRow
            label="Program ID"
            address={programId}
            copied={copiedId === "program"}
            onCopy={() => void handleCopy(programId, "program")}
          />
          <AccountRow
            label="LenderPool PDA"
            address={lenderPoolPda}
            copied={copiedId === "pool"}
            onCopy={() => void handleCopy(lenderPoolPda, "pool")}
          />
          {merchantVaultPda && (
            <AccountRow
              label="MerchantVault PDA"
              address={merchantVaultPda}
              copied={copiedId === "vault"}
              onCopy={() => void handleCopy(merchantVaultPda, "vault")}
            />
          )}
          {escrowUsdcAta && (
            <AccountRow
              label="Escrow kUSDC ATA"
              address={escrowUsdcAta}
              copied={copiedId === "escrow"}
              onCopy={() => void handleCopy(escrowUsdcAta, "escrow")}
            />
          )}
        </div>
      </div>
    </section>
  );
}

function AccountRow({
  label,
  address,
  copied,
  onCopy,
}: {
  label: string;
  address: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-0">
      <span className="truncate text-[13px] text-[#52525B]">{label}</span>
      <div className="flex shrink-0 items-center gap-1.5">
        <span className="font-mono text-[12px] text-[#18181B] tabular-nums">
          {shortenAddress(address, 5)}
        </span>
        <button
          type="button"
          onClick={onCopy}
          aria-label={`Copy ${label}`}
          className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-md text-[#52525B] transition hover:bg-[#F5F5F5] hover:text-[#18181B]"
        >
          <HugeiconsIcon
            icon={copied ? Tick02Icon : Copy01Icon}
            size={13}
            strokeWidth={1.8}
          />
        </button>
        <a
          href={getExplorerAccountUrl(address)}
          target="_blank"
          rel="noreferrer"
          aria-label={`Inspect ${label} on Solana Explorer`}
          className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-md text-[#52525B] transition hover:bg-[#F5F5F5] hover:text-[#1D4ED8]"
        >
          <HugeiconsIcon
            icon={ArrowUpRight01Icon}
            size={13}
            strokeWidth={1.8}
          />
        </a>
      </div>
    </div>
  );
}
