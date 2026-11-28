"use client";

import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Activity01Icon,
  AlertCircleIcon,
  ArrowUpRight01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Coins01Icon,
  Copy01Icon,
  FlashIcon,
  LinkSquare02Icon,
  Loading03Icon,
  MoneyReceive01Icon,
  Store01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import {
  formatRelativeTime,
  formatUsdc,
  shortenAddress,
} from "@/lib/format";
import type { ActivityItem, ActivityType } from "@/hooks/useKiteDashboard";

export interface DashboardLedgerProps {
  activities: ActivityItem[];
  activeAddress: string | null;
}

const TYPE_META: Record<
  ActivityType,
  {
    icon: typeof Coins01Icon;
    label: string;
  }
> = {
  mint: { icon: Coins01Icon, label: "Faucet" },
  register: { icon: Store01Icon, label: "Vault" },
  advance: { icon: MoneyReceive01Icon, label: "Advance" },
  repay: { icon: Coins01Icon, label: "Repay" },
  underwrite: { icon: FlashIcon, label: "Underwrite" },
  devnet: { icon: LinkSquare02Icon, label: "Devnet" },
};

export function DashboardLedger({
  activities,
  activeAddress,
}: DashboardLedgerProps) {
  const [filter, setFilter] = useState<"all" | "session" | "onchain">("all");
  const [copiedSig, setCopiedSig] = useState<string | null>(null);

  const filtered = activities.filter((item) =>
    filter === "all" ? true : item.source === filter
  );

  const handleCopySig = async (sig: string) => {
    try {
      await navigator.clipboard.writeText(sig);
      setCopiedSig(sig);
      setTimeout(() => setCopiedSig(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <section
      id="ledger"
      className="min-w-0 max-w-full rounded-xl border border-[#E4E4E7] bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#F5F5F5] text-[#1D4ED8]">
            <HugeiconsIcon icon={Activity01Icon} size={17} strokeWidth={1.8} />
          </span>
          <div>
            <h2 className="text-[16px] font-medium text-[#18181B]">
              Recent Devnet Transactions
            </h2>
            <p className="text-[13px] text-[#52525B]">
              Session instructions and confirmed Solana Devnet signatures
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-full border border-[#E4E4E7] bg-[#F5F5F5] p-1 text-[12px]">
          {(
            [
              { id: "all", label: "All" },
              { id: "session", label: "Session" },
              { id: "onchain", label: "On-Chain" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full px-3 py-1 font-medium transition ${
                filter === tab.id
                  ? "bg-white text-[#18181B] shadow-xs"
                  : "text-[#52525B] hover:text-[#18181B]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-5 flex flex-col items-center justify-center rounded-xl bg-[#F5F5F5]/80 px-6 py-10 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-[#52525B]">
            <HugeiconsIcon icon={Clock01Icon} size={18} strokeWidth={1.7} />
          </span>
          <p className="mt-3 text-[15px] font-medium text-[#18181B]">
            {activeAddress
              ? "No Devnet transactions recorded yet"
              : "Connect a wallet to inspect Devnet activity"}
          </p>
          <p className="mt-1 max-w-md text-[13px] text-[#52525B]">
            Mint 1,000 kUSDC, register your MerchantVault, or request an advance
            to verify confirmed signatures on Solana Explorer.
          </p>
        </div>
      ) : (
        <div className="mt-4 max-w-full overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E4E4E7] text-[12px] font-medium text-[#52525B]">
                <th className="pb-2.5 pr-4 font-medium">Operation</th>
                <th className="pb-2.5 pr-4 font-medium">Amount</th>
                <th className="pb-2.5 pr-4 font-medium">Status</th>
                <th className="pb-2.5 pr-4 font-medium">Signature</th>
                <th className="pb-2.5 text-right font-medium">Explorer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7] text-[13px]">
              {filtered.map((item) => {
                const meta = TYPE_META[item.type];
                return (
                  <tr key={item.id} className="transition hover:bg-[#F5F5F5]">
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#F5F5F5] text-[#18181B]">
                          <HugeiconsIcon
                            icon={meta.icon}
                            size={15}
                            strokeWidth={1.8}
                          />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-medium text-[#18181B]">
                              {item.label}
                            </span>
                            <span className="rounded bg-[#EFEFEF] px-1.5 py-0.5 text-[11px] text-[#52525B]">
                              {meta.label}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-[13px] text-[#52525B]">
                            {item.subtitle} ·{" "}
                            <span className="text-[#52525B]">
                              {formatRelativeTime(item.timestampMs)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 pr-4 font-mono font-medium text-[#18181B] tabular-nums">
                      {item.amountUsdc !== undefined
                        ? formatUsdc(item.amountUsdc)
                        : "—"}
                    </td>

                    <td className="py-3.5 pr-4">
                      <StatusPill status={item.status} />
                    </td>

                    <td className="py-3.5 pr-4">
                      {item.signature ? (
                        <div className="inline-flex items-center gap-1.5 font-mono text-[12px] text-[#52525B] tabular-nums">
                          <span>{shortenAddress(item.signature, 6)}</span>
                          <button
                            type="button"
                            onClick={() => void handleCopySig(item.signature!)}
                            aria-label="Copy transaction signature"
                            className="rounded p-1 text-[#52525B] transition hover:bg-white hover:text-[#18181B]"
                          >
                            <HugeiconsIcon
                              icon={
                                copiedSig === item.signature
                                  ? Tick02Icon
                                  : Copy01Icon
                              }
                              size={12}
                              strokeWidth={1.8}
                            />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[#52525B]">—</span>
                      )}
                    </td>

                    <td className="py-3.5 text-right">
                      {item.explorerUrl ? (
                        <a
                          href={item.explorerUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-[#E4E4E7] bg-white px-3 py-1 font-mono text-[12px] font-medium text-[#18181B] transition hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
                        >
                          <span>Inspect</span>
                          <HugeiconsIcon
                            icon={ArrowUpRight01Icon}
                            size={12}
                            strokeWidth={1.8}
                          />
                        </a>
                      ) : (
                        <span className="text-[#52525B]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function StatusPill({ status }: { status: ActivityItem["status"] }) {
  if (status === "confirmed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[12px] font-medium text-[#1D4ED8]">
        <HugeiconsIcon
          icon={CheckmarkCircle02Icon}
          size={12}
          strokeWidth={1.9}
        />
        Confirmed
      </span>
    );
  }
  if (status === "pending") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#EFEFEF] px-2.5 py-0.5 text-[12px] font-medium text-[#18181B]">
        <HugeiconsIcon
          icon={Loading03Icon}
          size={12}
          strokeWidth={1.9}
          className="animate-spin"
        />
        Pending
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-[12px] font-medium text-[#B91C1C]">
      <HugeiconsIcon icon={AlertCircleIcon} size={12} strokeWidth={1.9} />
      Failed
    </span>
  );
}
