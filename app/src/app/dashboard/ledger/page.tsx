"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { Activity01Icon } from "@hugeicons/core-free-icons";
import { useKiteDashboardContext } from "@/components/KiteDashboardProvider";
import { DashboardLedger } from "@/components/DashboardLedger";

export default function DashboardLedgerPage() {
  const dashboard = useKiteDashboardContext();
  const activeAddress = dashboard.activePubkey?.toBase58() ?? null;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#52525B]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#1D4ED8]">
              <HugeiconsIcon icon={Activity01Icon} size={14} strokeWidth={1.8} />
              <span>Solana Devnet Audit Trail</span>
            </span>
          </div>

          <h1 className="font-editorial mt-1 text-[32px] leading-[1.12] text-[#18181B] sm:text-[38px]">
            Devnet Ledger
          </h1>
          <p className="mt-1 text-[15px] text-[#52525B]">
            Confirmed Solana Devnet instructions and session activity.
          </p>
        </div>
      </header>

      {/* Full Ledger with All / Session / On-Chain Filters */}
      <DashboardLedger
        activities={dashboard.activities}
        activeAddress={activeAddress}
      />
    </div>
  );
}
