"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDataTransferHorizontalIcon } from "@hugeicons/core-free-icons";
import { useKiteDashboardContext } from "@/components/KiteDashboardProvider";
import { DashboardSplitEngine } from "@/components/DashboardSplitEngine";
import { ShareCheckoutCard } from "@/components/ShareCheckoutCard";

export default function DashboardSplitEnginePage() {
  const dashboard = useKiteDashboardContext();

  const activeAddress = dashboard.activePubkey?.toBase58() ?? null;
  const merchantVaultPdaStr = dashboard.merchantVaultPda?.toBase58() ?? null;
  const escrowUsdcAtaStr = dashboard.escrowUsdcAta?.toBase58() ?? null;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#52525B]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#1D4ED8]">
              <HugeiconsIcon
                icon={ArrowDataTransferHorizontalIcon}
                size={14}
                strokeWidth={1.8}
              />
              <span>On-Chain Repayment Routing</span>
            </span>
          </div>

          <h1 className="font-editorial mt-1 text-[32px] leading-[1.12] text-[#18181B] sm:text-[38px]">
            Split Engine
          </h1>
          <p className="mt-1 text-[15px] text-[#52525B]">
            Preview the exact on-chain 80/20 floor-division split and test your
            checkout link.
          </p>
        </div>
      </header>

      {/* Customer Checkout Link */}
      <ShareCheckoutCard
        merchantAuthority={
          dashboard.merchantVault?.merchantAuthority.toBase58() ?? activeAddress
        }
        vaultRegistered={Boolean(dashboard.merchantVault)}
        variant="horizontal"
      />

      {/* Interactive On-Chain Split Simulator & Verified Devnet Accounts */}
      <DashboardSplitEngine
        programId={dashboard.programId.toBase58()}
        lenderPoolPda={dashboard.lenderPoolPda.toBase58()}
        merchantVaultPda={merchantVaultPdaStr}
        escrowUsdcAta={escrowUsdcAtaStr}
        escrowKusdcBase={dashboard.escrowKusdcBase}
        merchantVault={dashboard.merchantVault}
      />
    </div>
  );
}
