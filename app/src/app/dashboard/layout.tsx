"use client";

import type { ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import {
  KiteDashboardProvider,
  useKiteDashboardContext,
} from "@/components/KiteDashboardProvider";
import { DashboardShell } from "@/components/DashboardShell";
import { SetupBanner } from "@/components/SetupBanner";

function DashboardLayoutFrame({ children }: { children: ReactNode }) {
  const dashboard = useKiteDashboardContext();
  const solanaAddress = dashboard.solanaPubkey?.toBase58() ?? null;

  return (
    <DashboardShell
      programId={dashboard.programId.toBase58()}
      rpcEndpoint={dashboard.rpcEndpoint}
      solanaAddress={solanaAddress}
      pollarAuthenticated={dashboard.pollarAuthenticated}
      pollarAddress={dashboard.pollarDisplayAddress}
      hasPollarKey={dashboard.diagnostics.hasPollarKey}
      refreshing={dashboard.refreshing}
      lastSyncedAt={dashboard.lastSyncedAt}
      onRefresh={() => void dashboard.refresh()}
      onOpenPollarLogin={dashboard.openPollarLogin}
      onLogoutPollar={dashboard.logoutPollar}
      onDisconnectSolana={dashboard.disconnectSolana}
    >
      <SetupBanner
        diagnostics={dashboard.diagnostics}
        poolMintFallback={dashboard.lenderPool?.usdcMint.toBase58() ?? null}
        pollarConfigStatus={dashboard.pollarConfigStatus}
        onRetryPollar={dashboard.retryPollarConfig}
      />

      {dashboard.fetchError && (
        <div
          role="alert"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#B91C1C]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <HugeiconsIcon
              icon={AlertCircleIcon}
              size={16}
              strokeWidth={1.8}
              className="shrink-0"
            />
            <span className="break-words">
              Devnet RPC sync warning: {dashboard.fetchError}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void dashboard.refresh()}
            className="rounded-full border border-[#FECACA] bg-white px-3 py-1 text-[12px] font-medium text-[#B91C1C] transition hover:border-[#B91C1C]"
          >
            Retry
          </button>
        </div>
      )}

      {children}
    </DashboardShell>
  );
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <KiteDashboardProvider>
      <DashboardLayoutFrame>{children}</DashboardLayoutFrame>
    </KiteDashboardProvider>
  );
}
