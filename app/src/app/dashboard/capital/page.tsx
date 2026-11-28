"use client";

import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  CheckmarkBadge01Icon,
  Login01Icon,
  Store01Icon,
  Wallet02Icon,
} from "@hugeicons/core-free-icons";
import { useKiteDashboardContext } from "@/components/KiteDashboardProvider";
import { UnderwriteCard } from "@/components/UnderwriteCard";
import { DashboardActions } from "@/components/DashboardActions";
import { WalletModal } from "@/components/WalletModal";

export default function DashboardCapitalPage() {
  const dashboard = useKiteDashboardContext();
  const [walletModalOpen, setWalletModalOpen] = useState(false);

  const solanaAddress = dashboard.solanaPubkey?.toBase58() ?? null;
  const pollarSolanaAddress = dashboard.pollarSolanaPubkey?.toBase58() ?? null;
  const activeAddress = dashboard.activePubkey?.toBase58() ?? null;
  const merchantVaultPdaStr = dashboard.merchantVaultPda?.toBase58() ?? null;
  const escrowUsdcAtaStr = dashboard.escrowUsdcAta?.toBase58() ?? null;
  const usdcMintStr = dashboard.usdcMint?.toBase58() ?? null;
  const isUnconnected = !activeAddress && !dashboard.pollarAuthenticated;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#52525B]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#1D4ED8]">
              <HugeiconsIcon icon={Store01Icon} size={14} strokeWidth={1.8} />
              <span>Underwriting &amp; Vault Operations</span>
            </span>
            {dashboard.merchantVault && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-[#1D4ED8]">
                  <HugeiconsIcon
                    icon={CheckmarkBadge01Icon}
                    size={14}
                    strokeWidth={1.8}
                  />
                  <span>MerchantVault Active</span>
                </span>
              </>
            )}
          </div>

          <h1 className="font-editorial mt-1 text-[32px] leading-[1.12] text-[#18181B] sm:text-[38px]">
            Capital &amp; Vault
          </h1>
          <p className="mt-1 text-[15px] text-[#52525B]">
            Verify domain, revenue &amp; KYC, register your MerchantVault, draw
            advances, and repay.
          </p>
        </div>
      </header>

      {/* Unconnected Session Banner */}
      {isUnconnected && (
        <div
          role="status"
          className="flex flex-col justify-between gap-3.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3.5 sm:flex-row sm:items-center sm:px-5"
        >
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#1D4ED8]">
              <HugeiconsIcon icon={Wallet02Icon} size={18} strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-medium text-[#18181B]">
                Connect a Solana Devnet wallet or Pollar Sign-In to unlock
                on-chain actions
              </p>
              <p className="mt-0.5 text-[13px] text-[#1E40AF]">
                URL underwriting scans, 3-gate verification, vault registration,
                and kUSDC advances activate once a session is connected.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setWalletModalOpen(true)}
              className="kite-btn inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full bg-[#1D4ED8] px-4 text-[13px] font-medium text-white hover:bg-[#1E40AF]"
            >
              <HugeiconsIcon icon={Wallet02Icon} size={14} strokeWidth={1.9} />
              <span>Connect Wallet</span>
            </button>
            <button
              type="button"
              onClick={dashboard.openPollarLogin}
              className="kite-btn inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-[#BFDBFE] bg-white px-4 text-[13px] font-medium text-[#1D4ED8] hover:border-[#1D4ED8]"
            >
              <HugeiconsIcon icon={Login01Icon} size={14} strokeWidth={1.9} />
              <span>Pollar Sign-In</span>
            </button>
          </div>
        </div>
      )}

      {/* Step 0 Estimate + 3-Gate Verification */}
      <UnderwriteCard
        activeAddress={activeAddress}
        merchantVault={dashboard.merchantVault}
        busyAction={dashboard.busyAction}
        domainGate={dashboard.domainGate}
        revenueGate={dashboard.revenueGate}
        kycGate={dashboard.kycGate}
        onVerifyDomain={dashboard.verifyDomain}
        onVerifyRevenue={dashboard.verifyRevenue}
        onVerifyKyc={dashboard.verifyKyc}
        onUnderwrite={dashboard.underwriteMerchant}
      />

      {/* Faucet, Pollar Off-Ramp, Register Store, Request Advance, Direct Repay */}
      <DashboardActions
        solanaAddress={solanaAddress}
        pollarSolanaAddress={pollarSolanaAddress}
        pollarAuthenticated={dashboard.pollarAuthenticated}
        hasPollarKey={dashboard.diagnostics.hasPollarKey}
        usdcMintAddress={usdcMintStr}
        lenderPool={dashboard.lenderPool}
        poolLiquidityBase={dashboard.poolLiquidityBase}
        merchantVault={dashboard.merchantVault}
        merchantVaultPda={merchantVaultPdaStr}
        escrowUsdcAta={escrowUsdcAtaStr}
        walletKusdcBase={dashboard.walletKusdcBase}
        busyAction={dashboard.busyAction}
        onMintKusdc={dashboard.mintKusdc}
        onRegisterStore={dashboard.registerStore}
        onRequestAdvance={dashboard.requestAdvance}
        onRepayAdvance={dashboard.repayAdvance}
        onOpenPollarLogin={dashboard.openPollarLogin}
        onOpenPollarRamp={dashboard.openPollarRamp}
        onOpenPollarBalance={dashboard.openPollarBalance}
      />

      <WalletModal open={walletModalOpen} onOpenChange={setWalletModalOpen} />
    </div>
  );
}
