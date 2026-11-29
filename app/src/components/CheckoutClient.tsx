"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import * as Progress from "@radix-ui/react-progress";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AlertCircleIcon,
  ArrowDataTransferHorizontalIcon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  CheckmarkBadge01Icon,
  CheckmarkCircle02Icon,
  Coins01Icon,
  Copy01Icon,
  FlashIcon,
  Home01Icon,
  InformationCircleIcon,
  Loading03Icon,
  Login01Icon,
  Logout01Icon,
  MoneySend01Icon,
  RefreshIcon,
  ShieldBlockchainIcon,
  ShieldCheckIcon,
  Store01Icon,
  StoreVerified01Icon,
  Tick02Icon,
  Wallet02Icon,
} from "@hugeicons/core-free-icons";
import {
  baseUnitsToUsdc,
  BPS_DENOMINATOR,
  computeRevenueSplit,
} from "@/lib/kite-program";
import {
  bnToBigInt,
  formatRelativeTime,
  formatUsdc,
  getExplorerAccountUrl,
  shortenAddress,
  usdcNumberToBigInt,
} from "@/lib/format";
import { KiteMark } from "@/components/KiteMark";
import { WalletModal } from "@/components/WalletModal";
import { AnimatedCheckIcon } from "@/components/AnimatedCheckIcon";
import {
  useMerchantCheckout,
  type CheckoutReceipt,
  type FaucetFeedback,
} from "@/hooks/useMerchantCheckout";

export interface CheckoutClientProps {
  merchantParam: string;
}

const PRESET_AMOUNTS = [25, 100, 500] as const;

export function CheckoutClient({ merchantParam }: CheckoutClientProps) {
  const checkout = useMerchantCheckout(merchantParam);

  const [paymentPath, setPaymentPath] = useState<"wallet" | "pollar">("wallet");
  const [amountStr, setAmountStr] = useState<string>("100");
  const [walletModalOpen, setWalletModalOpen] = useState<boolean>(false);
  const [faucetFeedback, setFaucetFeedback] = useState<FaucetFeedback | null>(
    null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const amountUsdc = useMemo(() => {
    const parsed = Number(amountStr);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [amountStr]);

  const remainingDebtBase = checkout.merchantVault
    ? bnToBigInt(checkout.merchantVault.remainingDebt)
    : 0n;
  const totalRepaidBase = checkout.merchantVault
    ? bnToBigInt(checkout.merchantVault.totalRepaid)
    : 0n;
  const totalVolumeBase = checkout.merchantVault
    ? bnToBigInt(checkout.merchantVault.totalVolume)
    : 0n;
  const repaymentBps = checkout.merchantVault?.repaymentBps ?? 2000;
  const lenderBpsPct = Math.round(repaymentBps / 100);
  const merchantBpsPct = 100 - lenderBpsPct;

  const splitPreview = useMemo(() => {
    const grossBase = usdcNumberToBigInt(amountUsdc);
    const { lenderShare, merchantShare } = computeRevenueSplit(
      grossBase,
      remainingDebtBase,
      repaymentBps
    );
    const rawLenderShare =
      (grossBase * BigInt(repaymentBps)) / BPS_DENOMINATOR;
    const isFinalPayoffCapped =
      remainingDebtBase > 0n && rawLenderShare > remainingDebtBase;
    const remainingAfterBase =
      remainingDebtBase > lenderShare ? remainingDebtBase - lenderShare : 0n;

    const merchantPct =
      grossBase > 0n
        ? Number((merchantShare * 10_000n) / grossBase) / 100
        : 100;
    const lenderPct = 100 - merchantPct;

    return {
      grossBase,
      lenderUsdc: baseUnitsToUsdc(lenderShare),
      merchantUsdc: baseUnitsToUsdc(merchantShare),
      remainingAfterUsdc: baseUnitsToUsdc(remainingAfterBase),
      merchantPct,
      lenderPct,
      isFinalPayoffCapped,
    };
  }, [amountUsdc, remainingDebtBase, repaymentBps]);

  const escrowSplitPreview = useMemo(() => {
    if (checkout.escrowBalanceBase <= 0n) return null;
    const { lenderShare, merchantShare } = computeRevenueSplit(
      checkout.escrowBalanceBase,
      remainingDebtBase,
      repaymentBps
    );
    return {
      grossUsdc: baseUnitsToUsdc(checkout.escrowBalanceBase),
      lenderUsdc: baseUnitsToUsdc(lenderShare),
      merchantUsdc: baseUnitsToUsdc(merchantShare),
    };
  }, [checkout.escrowBalanceBase, remainingDebtBase, repaymentBps]);

  const repaymentProgressPct = useMemo(() => {
    const totalCycleBase = totalRepaidBase + remainingDebtBase;
    if (remainingDebtBase > 0n && totalCycleBase > 0n) {
      return Number((totalRepaidBase * 10_000n) / totalCycleBase) / 100;
    }
    if (remainingDebtBase === 0n && totalRepaidBase > 0n) return 100;
    return 0;
  }, [remainingDebtBase, totalRepaidBase]);

  const activeCustomerAddress =
    paymentPath === "wallet"
      ? checkout.solanaPubkey?.toBase58() ?? null
      : checkout.pollarSolanaPubkey?.toBase58() ?? null;

  const activeCustomerKusdcBase =
    paymentPath === "wallet"
      ? checkout.solanaKusdcBase
      : checkout.pollarKusdcBase;

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleMintFaucet = async () => {
    if (!activeCustomerAddress) return;
    setFaucetFeedback(null);
    const res = await checkout.mintCustomerKusdc(activeCustomerAddress, 1_000);
    setFaucetFeedback(res);
  };

  const handlePayWallet = async () => {
    setFaucetFeedback(null);
    await checkout.payWithWalletAdapter(amountUsdc);
  };

  const handlePayPollar = async () => {
    setFaucetFeedback(null);
    await checkout.payWithPollar(amountUsdc);
  };

  const handleSettleEscrow = async () => {
    setFaucetFeedback(null);
    await checkout.settlePendingEscrow();
  };

  const merchantAuthorityStr =
    checkout.merchantAuthority?.toBase58() ?? merchantParam;
  const merchantVaultPdaStr = checkout.merchantVaultPda?.toBase58() ?? null;
  const escrowUsdcAtaStr = checkout.escrowUsdcAta?.toBase58() ?? null;
  const payoutWalletStr =
    checkout.merchantVault?.merchantPollarWallet.toBase58() ?? null;

  return (
    <div className="min-h-screen bg-[#F5F5F5] text-[#18181B]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#E4E4E7] bg-[#F5F5F5]/90 backdrop-blur-md">
        <div className="kite-wrap flex h-[68px] items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="Kite home" className="inline-flex">
              <KiteMark size={22} tone="cobalt" />
            </Link>
            <span className="hidden h-5 w-px bg-[#E4E4E7] sm:block" />
            <span className="hidden items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#1D4ED8] sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1D4ED8]" />
              Solana Devnet Checkout
            </span>
          </div>

          <div className="flex items-center gap-2">
            {checkout.lastSyncedAt && (
              <span className="hidden font-mono text-[12px] text-[#52525B] tabular-nums md:inline">
                Synced {formatRelativeTime(checkout.lastSyncedAt)}
              </span>
            )}
            <button
              type="button"
              onClick={() => void checkout.refresh()}
              disabled={checkout.refreshing}
              aria-label="Refresh on-chain vault state"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E4E4E7] bg-white text-[#52525B] transition hover:border-[#18181B] hover:text-[#18181B] disabled:opacity-50"
            >
              <HugeiconsIcon
                icon={RefreshIcon}
                size={15}
                strokeWidth={1.8}
                className={checkout.refreshing ? "animate-spin text-[#1D4ED8]" : ""}
              />
            </button>
            <Link
              href="/dashboard"
              className="kite-paper-cta inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-white px-3.5 text-[13px] font-medium text-[#18181B]"
            >
              <HugeiconsIcon icon={Store01Icon} size={14} strokeWidth={1.8} />
              <span>Founder Dashboard</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="kite-wrap py-8 sm:py-10">
        {/* Invalid Public Key State */}
        {!checkout.merchantParamValid ? (
          <section className="mx-auto max-w-xl rounded-2xl border border-[#E4E4E7] bg-white p-7 text-center sm:p-9">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]">
              <HugeiconsIcon
                icon={AlertCircleIcon}
                size={22}
                strokeWidth={1.8}
              />
            </span>
            <h1 className="font-editorial mt-4 text-[28px] leading-tight text-[#18181B]">
              Invalid Merchant Address
            </h1>
            <p className="mt-2 text-[14px] leading-relaxed text-[#52525B]">
              <code className="rounded bg-[#EFEFEF] px-1.5 py-0.5 font-mono text-[12px] text-[#18181B]">
                {merchantParam}
              </code>{" "}
              is not a valid base58 Solana public key. Ask the merchant for a
              valid Kite checkout link from their dashboard.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/dashboard"
                className="kite-cobalt-cta inline-flex h-10 items-center gap-2 rounded-full bg-[#1D4ED8] px-5 text-[14px] font-medium text-white"
              >
                <span>Open Founder Dashboard</span>
                <HugeiconsIcon
                  icon={ArrowRight01Icon}
                  size={15}
                  strokeWidth={2}
                />
              </Link>
              <Link
                href="/"
                className="kite-paper-cta inline-flex h-10 items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-white px-4 text-[14px] font-medium text-[#18181B]"
              >
                <HugeiconsIcon icon={Home01Icon} size={15} strokeWidth={1.8} />
                <span>Back Home</span>
              </Link>
            </div>
          </section>
        ) : checkout.loading ? (
          /* Loading Skeleton */
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="h-56 animate-pulse rounded-2xl border border-[#E4E4E7] bg-white" />
              <div className="h-64 animate-pulse rounded-2xl border border-[#E4E4E7] bg-white" />
            </div>
            <div className="space-y-4 lg:col-span-5">
              <div className="h-48 animate-pulse rounded-2xl border border-[#E4E4E7] bg-white" />
              <div className="h-64 animate-pulse rounded-2xl border border-[#E4E4E7] bg-white" />
            </div>
          </div>
        ) : !checkout.merchantVault ? (
          /* Merchant Vault Not Registered */
          <section className="mx-auto max-w-xl rounded-2xl border border-[#E4E4E7] bg-white p-7 text-center sm:p-9">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#E4E4E7] bg-[#EFEFEF] text-[#52525B]">
              <HugeiconsIcon icon={Store01Icon} size={22} strokeWidth={1.8} />
            </span>
            <h1 className="font-editorial mt-4 text-[28px] leading-tight text-[#18181B]">
              Merchant Vault Not Found
            </h1>
            <p className="mt-2 text-[14px] leading-relaxed text-[#52525B]">
              No active{" "}
              <code className="font-mono text-[12px] text-[#18181B]">
                MerchantVault
              </code>{" "}
              account was found on Solana Devnet for{" "}
              <code className="rounded bg-[#EFEFEF] px-1.5 py-0.5 font-mono text-[12px] text-[#18181B]">
                {shortenAddress(merchantParam, 6)}
              </code>
              .
            </p>
            {checkout.fetchError && (
              <p className="mt-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#B91C1C]">
                RPC error: {checkout.fetchError}
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void checkout.refresh()}
                className="kite-paper-cta inline-flex h-10 items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-white px-4 text-[14px] font-medium text-[#18181B]"
              >
                <HugeiconsIcon
                  icon={RefreshIcon}
                  size={15}
                  strokeWidth={1.8}
                />
                <span>Retry Lookup</span>
              </button>
              <Link
                href="/dashboard"
                className="kite-cobalt-cta inline-flex h-10 items-center gap-2 rounded-full bg-[#1D4ED8] px-5 text-[14px] font-medium text-white"
              >
                <span>Register Store on Dashboard</span>
                <HugeiconsIcon
                  icon={ArrowRight01Icon}
                  size={15}
                  strokeWidth={2}
                />
              </Link>
            </div>
          </section>
        ) : (
          /* Active Merchant Checkout */
          <>
            {/* Editorial Page Header */}
            <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#52525B]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#1D4ED8]">
                    <HugeiconsIcon
                      icon={StoreVerified01Icon}
                      size={15}
                      strokeWidth={1.9}
                    />
                    <span>Verified Kite Merchant</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[12px] text-[#18181B] tabular-nums">
                    {shortenAddress(merchantAuthorityStr, 6)}
                  </span>
                  {checkout.resolvedBy === "pda" && (
                    <span className="rounded-full border border-[#E4E4E7] bg-white px-2 py-0.5 font-mono text-[11px] text-[#52525B]">
                      Resolved via PDA
                    </span>
                  )}
                  <span aria-hidden="true">·</span>
                  <Link
                    href={`/credit/${merchantAuthorityStr}`}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E4E4E7] bg-white px-2.5 py-0.5 text-[12px] font-medium text-[#52525B] transition hover:border-[#226DF6] hover:text-[#226DF6]"
                  >
                    <HugeiconsIcon
                      icon={ShieldCheckIcon}
                      size={12}
                      strokeWidth={1.9}
                    />
                    <span>Credit Record</span>
                    <HugeiconsIcon
                      icon={ArrowUpRight01Icon}
                      size={11}
                      strokeWidth={1.9}
                    />
                  </Link>
                </div>

                <h1 className="font-editorial mt-1.5 text-[32px] leading-[1.1] text-[#18181B] sm:text-[40px]">
                  Pay Merchant in kUSDC
                </h1>
                <p className="mt-1.5 max-w-2xl text-[15px] text-[#52525B]">
                  Pay directly with Phantom or Solflare for an atomic{" "}
                  <code className="font-mono text-[13px] text-[#18181B]">
                    pay_checkout
                  </code>{" "}
                  split, or sign in with Pollar Email / Google for embedded
                  escrow settlement.
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-end">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 font-mono text-[12px] font-medium text-[#1D4ED8] tabular-nums">
                  <HugeiconsIcon
                    icon={ArrowDataTransferHorizontalIcon}
                    size={13}
                    strokeWidth={1.9}
                  />
                  {remainingDebtBase > 0n
                    ? `${merchantBpsPct}/${lenderBpsPct} Live Split`
                    : "100% to Merchant (Debt-Free)"}
                </span>
              </div>
            </div>

            {checkout.fetchError && (
              <div
                role="alert"
                className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#B91C1C]"
              >
                <div className="flex items-center gap-2">
                  <HugeiconsIcon
                    icon={AlertCircleIcon}
                    size={16}
                    strokeWidth={1.8}
                    className="shrink-0"
                  />
                  <span>Devnet RPC warning: {checkout.fetchError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void checkout.refresh()}
                  className="rounded-full border border-[#FECACA] bg-white px-3 py-1 text-[12px] font-medium text-[#B91C1C]"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Pending Escrow Crank Banner (always shown when escrow balance > 0) */}
            {escrowSplitPreview && (
              <section
                aria-label="Pending escrow balance"
                className="mb-6 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-5"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1D4ED8] px-2.5 py-0.5 text-[11px] font-medium text-white">
                        <HugeiconsIcon
                          icon={FlashIcon}
                          size={12}
                          strokeWidth={2}
                        />
                        Pending Escrow Ready
                      </span>
                      <span className="font-mono text-[15px] font-semibold text-[#18181B] tabular-nums">
                        {formatUsdc(escrowSplitPreview.grossUsdc)} kUSDC
                      </span>
                    </div>
                    <p className="text-[13px] text-[#52525B]">
                      Unsettled kUSDC detected in{" "}
                      <code className="font-mono text-[12px] text-[#18181B]">
                        escrow_usdc_ata
                      </code>
                      . Settling routes{" "}
                      <strong className="font-mono font-medium text-[#1D4ED8] tabular-nums">
                        {formatUsdc(escrowSplitPreview.merchantUsdc)}
                      </strong>{" "}
                      to merchant and{" "}
                      <strong className="font-mono font-medium text-[#18181B] tabular-nums">
                        {formatUsdc(escrowSplitPreview.lenderUsdc)}
                      </strong>{" "}
                      to the Kite pool.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={checkout.busyAction !== null}
                    onClick={() => void handleSettleEscrow()}
                    className="kite-cobalt-cta inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#1D4ED8] px-5 text-[14px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {checkout.busyAction === "settle-escrow" ? (
                      <>
                        <HugeiconsIcon
                          icon={Loading03Icon}
                          size={15}
                          strokeWidth={2}
                          className="animate-spin"
                        />
                        <span>Settling Escrow...</span>
                      </>
                    ) : (
                      <>
                        <HugeiconsIcon
                          icon={ArrowDataTransferHorizontalIcon}
                          size={15}
                          strokeWidth={2}
                        />
                        <span>Settle Pending Escrow</span>
                      </>
                    )}
                  </button>
                </div>
              </section>
            )}

            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              {/* LEFT COLUMN (7 cols): Amount + Dual Payment Rail + Receipt */}
              <div className="space-y-5 lg:col-span-7">
                {/* Step 1: Checkout Amount & Customer Faucet */}
                <section className="rounded-2xl border border-[#E4E4E7] bg-white p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#1D4ED8]">
                        Step 1 · Amount
                      </span>
                      <h2 className="mt-0.5 text-[17px] font-medium text-[#18181B]">
                        Select Checkout Total
                      </h2>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {PRESET_AMOUNTS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setAmountStr(String(preset))}
                          className={`rounded-full border px-3 py-1 font-mono text-[12px] font-medium tabular-nums transition ${
                            Number(amountStr) === preset
                              ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
                              : "border-[#E4E4E7] bg-[#F5F5F5] text-[#52525B] hover:border-[#18181B] hover:text-[#18181B]"
                          }`}
                        >
                          ${preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="relative mt-4">
                    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-[20px] text-[#52525B]">
                      $
                    </span>
                    <input
                      id="checkout-kusdc-amount"
                      aria-label="Checkout amount in kUSDC"
                      type="number"
                      min={0.01}
                      step="any"
                      value={amountStr}
                      onChange={(e) => setAmountStr(e.target.value)}
                      placeholder="100.00"
                      className="h-14 w-full rounded-xl border border-[#D4D4D8] bg-[#F5F5F5] pl-9 pr-24 font-mono text-[24px] font-medium text-[#18181B] tabular-nums transition focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                    />
                    <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[12px] font-medium text-[#1D4ED8]">
                      kUSDC
                    </span>
                  </div>

                  {/* Customer Faucet Strip */}
                  <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl bg-[#F5F5F5]/80 p-3.5 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1D4ED8]">
                        <HugeiconsIcon
                          icon={Coins01Icon}
                          size={16}
                          strokeWidth={1.8}
                        />
                      </span>
                      <div className="text-[13px]">
                        <div className="font-medium text-[#18181B]">
                          Need Devnet test tokens?
                        </div>
                        <div className="text-[13px] text-[#52525B] tabular-nums">
                          {activeCustomerAddress ? (
                            <>
                              Customer balance:{" "}
                              <strong className="font-mono font-medium text-[#18181B]">
                                {formatUsdc(
                                  baseUnitsToUsdc(activeCustomerKusdcBase)
                                )}
                              </strong>{" "}
                              kUSDC ({shortenAddress(activeCustomerAddress, 4)})
                            </>
                          ) : (
                            "Connect a wallet or sign in with Pollar below to mint."
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={
                        !activeCustomerAddress || checkout.busyAction !== null
                      }
                      onClick={() => void handleMintFaucet()}
                      className="kite-btn inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#BFDBFE] bg-white px-4 text-[13px] font-medium text-[#1D4ED8] hover:border-[#1D4ED8] hover:bg-[#EFF6FF] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {checkout.busyAction === "faucet" ? (
                        <>
                          <HugeiconsIcon
                            icon={Loading03Icon}
                            size={14}
                            strokeWidth={2}
                            className="animate-spin"
                          />
                          <span>Minting...</span>
                        </>
                      ) : (
                        <>
                          <HugeiconsIcon
                            icon={FlashIcon}
                            size={14}
                            strokeWidth={2}
                          />
                          <span>Mint 1,000 kUSDC</span>
                        </>
                      )}
                    </button>
                  </div>

                  {faucetFeedback && (
                    <div
                      role="status"
                      className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-[13px] ${
                        faucetFeedback.ok
                          ? "bg-[#EFF6FF] text-[#1D4ED8]"
                          : "bg-[#FEF2F2] text-[#B91C1C]"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <HugeiconsIcon
                          icon={
                            faucetFeedback.ok
                              ? CheckmarkCircle02Icon
                              : AlertCircleIcon
                          }
                          size={15}
                          strokeWidth={1.9}
                          className="shrink-0"
                        />
                        <span>{faucetFeedback.message}</span>
                      </div>
                      {faucetFeedback.explorerUrl && (
                        <a
                          href={faucetFeedback.explorerUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[12px] font-medium underline underline-offset-2"
                        >
                          <span>Explorer</span>
                          <HugeiconsIcon
                            icon={ArrowUpRight01Icon}
                            size={12}
                            strokeWidth={1.9}
                          />
                        </a>
                      )}
                    </div>
                  )}
                </section>

                {/* Step 2: Dual Payment Rail Selector */}
                <section className="rounded-2xl border border-[#E4E4E7] bg-white p-5 sm:p-6">
                  <div>
                    <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#1D4ED8]">
                      Step 2 · Payment Rail
                    </span>
                    <h2 className="mt-0.5 text-[17px] font-medium text-[#18181B]">
                      Choose How to Pay
                    </h2>
                  </div>

                  {/* Segmented Rail Switcher */}
                  <div
                    role="tablist"
                    aria-label="Checkout payment rail"
                    className="kite-segmented-track mt-4 grid-cols-2 gap-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={paymentPath === "wallet"}
                      data-checked={paymentPath === "wallet"}
                      onClick={() => setPaymentPath("wallet")}
                      className="kite-segmented-option gap-2 text-[13px] font-medium"
                    >
                      <HugeiconsIcon
                        icon={Wallet02Icon}
                        size={15}
                        strokeWidth={1.9}
                      />
                      <span>Path A · Solana Wallet</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={paymentPath === "pollar"}
                      data-checked={paymentPath === "pollar"}
                      onClick={() => setPaymentPath("pollar")}
                      className="kite-segmented-option gap-2 text-[13px] font-medium"
                    >
                      <HugeiconsIcon
                        icon={Login01Icon}
                        size={15}
                        strokeWidth={1.9}
                      />
                      <span>Path B · Pollar Email / Google</span>
                    </button>
                  </div>

                  {/* PATH A: Direct Solana Wallet Adapter */}
                  {paymentPath === "wallet" ? (
                    <div className="mt-5 space-y-4">
                      <div className="rounded-xl bg-[#F5F5F5]/80 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-[13px] font-medium text-[#18181B]">
                            <HugeiconsIcon
                              icon={ShieldBlockchainIcon}
                              size={15}
                              strokeWidth={1.9}
                              className="text-[#1D4ED8]"
                            />
                            <span>Single Atomic Transaction</span>
                          </div>
                          <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#1D4ED8]">
                            pay_checkout
                          </span>
                        </div>
                        <p className="mt-1.5 text-[13px] leading-relaxed text-[#52525B]">
                          Signs one Solana Devnet transaction via Phantom or
                          Solflare that splits kUSDC directly between the
                          merchant payout wallet and the Kite lender pool in the
                          same slot.
                        </p>
                      </div>

                      {checkout.solanaPubkey ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FAFAFA] px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <span className="h-2.5 w-2.5 rounded-full bg-[#1D4ED8]" />
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[13px] font-medium text-[#18181B] tabular-nums">
                                  {shortenAddress(
                                    checkout.solanaPubkey.toBase58(),
                                    6
                                  )}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleCopy(
                                      checkout.solanaPubkey!.toBase58(),
                                      "customer-sol"
                                    )
                                  }
                                  aria-label="Copy connected Solana address"
                                  className="rounded p-1 text-[#52525B] hover:bg-[#F5F5F5] hover:text-[#18181B]"
                                >
                                  <HugeiconsIcon
                                    icon={
                                      copiedId === "customer-sol"
                                        ? Tick02Icon
                                        : Copy01Icon
                                    }
                                    size={12}
                                    strokeWidth={1.8}
                                  />
                                </button>
                              </div>
                              <div className="font-mono text-[12px] text-[#52525B] tabular-nums">
                                {formatUsdc(
                                  baseUnitsToUsdc(checkout.solanaKusdcBase)
                                )}{" "}
                                kUSDC · {checkout.solanaSol.toFixed(3)} SOL
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => void checkout.disconnectSolana()}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#F5F5F5] px-3 py-1.5 text-[12px] font-medium text-[#52525B] transition hover:border-[#18181B] hover:text-[#18181B]"
                          >
                            <HugeiconsIcon
                              icon={Logout01Icon}
                              size={13}
                              strokeWidth={1.8}
                            />
                            <span>Disconnect</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setWalletModalOpen(true)}
                          className="kite-btn flex h-12 w-full items-center justify-center gap-2 rounded-full border border-[#18181B] bg-[#18181B] px-5 text-[14px] font-medium text-white hover:bg-[#262626]"
                        >
                          <HugeiconsIcon
                            icon={Wallet02Icon}
                            size={16}
                            strokeWidth={1.9}
                          />
                          <span>Connect Phantom or Solflare</span>
                        </button>
                      )}

                      {checkout.solanaPubkey && (
                        <button
                          type="button"
                          disabled={
                            amountUsdc <= 0 ||
                            checkout.busyAction !== null ||
                            !checkout.merchantVault.isActive
                          }
                          onClick={() => void handlePayWallet()}
                          className="kite-cobalt-cta flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1D4ED8] px-5 text-[15px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          {checkout.busyAction === "pay-wallet" ? (
                            <>
                              <HugeiconsIcon
                                icon={Loading03Icon}
                                size={16}
                                strokeWidth={2}
                                className="animate-spin"
                              />
                              <span>Confirming pay_checkout on Devnet...</span>
                            </>
                          ) : (
                            <>
                              <HugeiconsIcon
                                icon={MoneySend01Icon}
                                size={16}
                                strokeWidth={2}
                              />
                              <span>
                                Pay {formatUsdc(amountUsdc)} kUSDC Atomically
                              </span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  ) : (
                    /* PATH B: Pollar Email / Google Embedded Wallet */
                    <div className="mt-5 space-y-4">
                      <div className="rounded-xl bg-[#F5F5F5]/80 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-[13px] font-medium text-[#18181B]">
                            <HugeiconsIcon
                              icon={ShieldCheckIcon}
                              size={15}
                              strokeWidth={1.9}
                              className="text-[#1D4ED8]"
                            />
                            <span>Escrow + Automatic Split Crank</span>
                          </div>
                          <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#1D4ED8]">
                            Pollar → settle_split
                          </span>
                        </div>
                        <p className="mt-1.5 text-[13px] leading-relaxed text-[#52525B]">
                          Sends kUSDC from your Pollar embedded Solana wallet to
                          the merchant&apos;s{" "}
                          <code className="font-mono text-[12px] text-[#18181B]">
                            escrow_usdc_ata
                          </code>
                          , then triggers{" "}
                          <code className="font-mono text-[12px] text-[#18181B]">
                            POST /api/settle
                          </code>{" "}
                          to execute the on-chain{" "}
                          <code className="font-mono text-[12px] text-[#18181B]">
                            settle_split
                          </code>{" "}
                          crank automatically.
                        </p>
                      </div>

                      {!checkout.diagnostics.hasPollarKey && (
                        <div className="flex items-start gap-2.5 rounded-xl bg-[#FFFBEB] px-3.5 py-3 text-[13px] text-[#92400E]">
                          <HugeiconsIcon
                            icon={InformationCircleIcon}
                            size={16}
                            strokeWidth={1.8}
                            className="mt-0.5 shrink-0"
                          />
                          <span>
                            Set{" "}
                            <code className="rounded bg-white px-1 py-0.5 font-mono text-[12px] text-[#18181B]">
                              NEXT_PUBLIC_POLLAR_PROJECT_ID
                            </code>{" "}
                            in{" "}
                            <code className="font-mono text-[12px]">
                              app/.env.local
                            </code>{" "}
                            to enable Pollar Email / Google sign-in.
                          </span>
                        </div>
                      )}

                      {checkout.diagnostics.hasPollarKey &&
                        checkout.pollarConfigStatus === "error" && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FFFBEB] px-3.5 py-2.5 text-[13px] text-[#92400E]">
                            <span>Could not load Pollar app config.</span>
                            <button
                              type="button"
                              onClick={checkout.retryPollarConfig}
                              className="rounded-full border border-[#D4D4D8] bg-white px-3 py-1 text-[12px] font-medium text-[#18181B]"
                            >
                              Retry Config
                            </button>
                          </div>
                        )}

                      {checkout.pollarAuthenticated ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#EFF6FF]/75 px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <span className="h-2.5 w-2.5 rounded-full bg-[#1D4ED8]" />
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-[12px] font-medium text-[#1D4ED8]">
                                  Pollar Solana
                                </span>
                                {checkout.pollarDisplayAddress && (
                                  <span className="font-mono text-[13px] font-medium text-[#18181B] tabular-nums">
                                    {shortenAddress(
                                      checkout.pollarDisplayAddress,
                                      6
                                    )}
                                  </span>
                                )}
                                {checkout.pollarDisplayAddress && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCopy(
                                        checkout.pollarDisplayAddress!,
                                        "customer-pollar"
                                      )
                                    }
                                    aria-label="Copy Pollar Solana address"
                                    className="rounded p-1 text-[#52525B] hover:bg-white hover:text-[#18181B]"
                                  >
                                    <HugeiconsIcon
                                      icon={
                                        copiedId === "customer-pollar"
                                          ? Tick02Icon
                                          : Copy01Icon
                                      }
                                      size={12}
                                      strokeWidth={1.8}
                                    />
                                  </button>
                                )}
                              </div>
                              <div className="font-mono text-[12px] text-[#52525B] tabular-nums">
                                {formatUsdc(
                                  baseUnitsToUsdc(checkout.pollarKusdcBase)
                                )}{" "}
                                kUSDC available
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={checkout.logoutPollar}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#D4D4D8] bg-white px-3 py-1.5 text-[12px] font-medium text-[#52525B] transition hover:border-[#18181B] hover:text-[#18181B]"
                          >
                            <HugeiconsIcon
                              icon={Logout01Icon}
                              size={13}
                              strokeWidth={1.8}
                            />
                            <span>Sign Out</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={checkout.openPollarLogin}
                          className="kite-btn flex h-12 w-full items-center justify-center gap-2 rounded-full border border-[#18181B] bg-[#18181B] px-5 text-[14px] font-medium text-white hover:bg-[#262626]"
                        >
                          <HugeiconsIcon
                            icon={Login01Icon}
                            size={16}
                            strokeWidth={1.9}
                          />
                          <span>Sign In with Pollar (Email / Google)</span>
                        </button>
                      )}

                      {checkout.pollarAuthenticated && (
                        <button
                          type="button"
                          disabled={
                            amountUsdc <= 0 ||
                            !checkout.pollarSolanaPubkey ||
                            checkout.busyAction !== null ||
                            !checkout.merchantVault.isActive
                          }
                          onClick={() => void handlePayPollar()}
                          className="kite-cobalt-cta flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1D4ED8] px-5 text-[15px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          {checkout.busyAction === "pay-pollar-transfer" ? (
                            <>
                              <HugeiconsIcon
                                icon={Loading03Icon}
                                size={16}
                                strokeWidth={2}
                                className="animate-spin"
                              />
                              <span>Step 1/2 · Sending kUSDC to Escrow...</span>
                            </>
                          ) : checkout.busyAction === "pay-pollar-settle" ? (
                            <>
                              <HugeiconsIcon
                                icon={Loading03Icon}
                                size={16}
                                strokeWidth={2}
                                className="animate-spin"
                              />
                              <span>
                                Step 2/2 · Settling Split On-Chain...
                              </span>
                            </>
                          ) : (
                            <>
                              <HugeiconsIcon
                                icon={MoneySend01Icon}
                                size={16}
                                strokeWidth={2}
                              />
                              <span>
                                Pay {formatUsdc(amountUsdc)} kUSDC with Pollar
                              </span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </section>

                {/* Payment Receipt / Explorer Links */}
                {checkout.lastReceipt && (
                  <ReceiptCard
                    receipt={checkout.lastReceipt}
                    onDismiss={checkout.clearReceipt}
                  />
                )}
              </div>

              {/* RIGHT COLUMN (5 cols): Live Split Preview + Merchant Debt State */}
              <div className="space-y-5 lg:col-span-5">
                {/* Live Split Preview Card */}
                <section className="rounded-2xl border border-[#E4E4E7] bg-white p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="inline-flex items-center rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#1D4ED8]">
                        Live On-Chain Math
                      </span>
                      <h2 className="mt-2 text-[17px] font-medium text-[#18181B]">
                        Checkout Split Preview
                      </h2>
                      <p className="mt-0.5 text-[13px] text-[#52525B]">
                        Exact{" "}
                        <code className="font-mono text-[12px] text-[#18181B]">
                          computeRevenueSplit
                        </code>{" "}
                        for{" "}
                        <strong className="font-mono font-medium text-[#18181B] tabular-nums">
                          {formatUsdc(amountUsdc)}
                        </strong>
                        .
                      </p>
                    </div>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E4E4E7] bg-[#F5F5F5] text-[#1D4ED8]">
                      <HugeiconsIcon
                        icon={ArrowDataTransferHorizontalIcon}
                        size={17}
                        strokeWidth={1.8}
                      />
                    </span>
                  </div>

                  {/* Dual-Segment Bar */}
                  <div className="mt-5">
                    <div className="mb-2 flex items-center justify-between text-[12px] font-medium">
                      <span className="text-[#1D4ED8] tabular-nums">
                        Merchant ({splitPreview.merchantPct.toFixed(1)}%)
                      </span>
                      <span className="text-[#18181B] tabular-nums">
                        Kite Pool ({splitPreview.lenderPct.toFixed(1)}%)
                      </span>
                    </div>

                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#EFEFEF]">
                      <div
                        className="h-full bg-[#1D4ED8] transition-all duration-300"
                        style={{ width: `${splitPreview.merchantPct}%` }}
                      />
                      {splitPreview.lenderPct > 0 && (
                        <div
                          className="h-full bg-[#18181B] transition-all duration-300"
                          style={{ width: `${splitPreview.lenderPct}%` }}
                        />
                      )}
                    </div>
                  </div>

                  {/* Output Breakdown */}
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-[#EFF6FF]/75 p-3.5">
                      <div className="text-[12px] font-medium text-[#1D4ED8]">
                        To merchant
                      </div>
                      <div className="mt-1 font-mono text-[21px] font-medium text-[#18181B] tabular-nums">
                        {formatUsdc(splitPreview.merchantUsdc)}
                      </div>
                      <div className="mt-0.5 text-[13px] text-[#52525B]">
                        Instant payout wallet
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#F5F5F5]/80 p-3.5">
                      <div className="text-[12px] font-medium text-[#52525B]">
                        To lender pool
                      </div>
                      <div className="mt-1 font-mono text-[21px] font-medium text-[#18181B] tabular-nums">
                        {formatUsdc(splitPreview.lenderUsdc)}
                      </div>
                      <div className="mt-0.5 font-mono text-[12px] text-[#52525B] tabular-nums">
                        {formatUsdc(splitPreview.remainingAfterUsdc)} debt after
                      </div>
                    </div>
                  </div>

                  {splitPreview.isFinalPayoffCapped && (
                    <div className="mt-4 flex items-start gap-2 rounded-xl bg-[#EFF6FF] px-3.5 py-2.5 text-[13px] text-[#1D4ED8]">
                      <HugeiconsIcon
                        icon={ShieldCheckIcon}
                        size={15}
                        strokeWidth={1.9}
                        className="mt-0.5 shrink-0"
                      />
                      <span>
                        <strong>Final payoff cap active:</strong> Pool
                        repayment caps at{" "}
                        <span className="font-mono tabular-nums">
                          {formatUsdc(baseUnitsToUsdc(remainingDebtBase))}
                        </span>{" "}
                        so the merchant never overpays.
                      </span>
                    </div>
                  )}

                  {remainingDebtBase === 0n && (
                    <div className="mt-4 flex items-start gap-2 rounded-xl bg-[#F5F5F5]/80 px-3.5 py-2.5 text-[13px] text-[#52525B]">
                      <HugeiconsIcon
                        icon={CheckmarkBadge01Icon}
                        size={15}
                        strokeWidth={1.9}
                        className="mt-0.5 shrink-0 text-[#1D4ED8]"
                      />
                      <span>
                        This merchant currently has{" "}
                        <strong className="font-mono font-medium text-[#18181B]">
                          $0.00
                        </strong>{" "}
                        remaining debt, so 100% of this payment routes directly
                        to their payout wallet.
                      </span>
                    </div>
                  )}
                </section>

                {/* Merchant Vault Debt & Account Verification Card */}
                <section className="rounded-2xl border border-[#E4E4E7] bg-white p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[15px] font-medium text-[#18181B]">
                      Merchant Vault Telemetry
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        remainingDebtBase > 0n
                          ? "bg-[#FFFBEB] text-[#92400E]"
                          : "bg-[#EFF6FF] text-[#1D4ED8]"
                      }`}
                    >
                      {remainingDebtBase > 0n ? "Auto-Repaying" : "Debt-Free"}
                    </span>
                  </div>

                  {/* Debt Progress */}
                  <div className="mt-4 rounded-xl bg-[#F5F5F5]/80 p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[12px] text-[#52525B]">
                        Remaining advance debt
                      </span>
                      <span className="font-mono text-[20px] font-medium text-[#18181B] tabular-nums">
                        {formatUsdc(baseUnitsToUsdc(remainingDebtBase))}
                      </span>
                    </div>

                    <div className="mt-3">
                      <Progress.Root
                        value={Math.max(0, Math.min(100, repaymentProgressPct))}
                        max={100}
                        aria-label="Merchant advance repayment progress"
                        className="relative h-2 w-full overflow-hidden rounded-full bg-[#E4E4E7]"
                      >
                        <Progress.Indicator
                          className="h-full rounded-full bg-[#1D4ED8] transition-all duration-500 ease-out"
                          style={{
                            width: `${Math.max(
                              Math.min(100, repaymentProgressPct),
                              remainingDebtBase > 0n ? 3 : 0
                            )}%`,
                          }}
                        />
                      </Progress.Root>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#E4E4E7] pt-3 text-[12px]">
                      <div>
                        <div className="text-[#52525B]">Repaid</div>
                        <div className="mt-0.5 font-mono font-medium text-[#1D4ED8] tabular-nums">
                          {formatUsdc(baseUnitsToUsdc(totalRepaidBase), {
                            compact: true,
                          })}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#52525B]">Volume</div>
                        <div className="mt-0.5 font-mono font-medium text-[#18181B] tabular-nums">
                          {formatUsdc(baseUnitsToUsdc(totalVolumeBase), {
                            compact: true,
                          })}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#52525B]">Escrow</div>
                        <div className="mt-0.5 font-mono font-medium text-[#18181B] tabular-nums">
                          {formatUsdc(
                            baseUnitsToUsdc(checkout.escrowBalanceBase)
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Verified On-Chain Addresses */}
                  <div className="mt-5 border-t border-[#E4E4E7] pt-4">
                    <div className="mb-2 text-[12px] font-medium text-[#52525B]">
                      Verified Solana Devnet accounts
                    </div>

                    <div className="divide-y divide-[#E4E4E7]">
                      <VerifiedAddressRow
                        label="Merchant Authority"
                        address={merchantAuthorityStr}
                        copied={copiedId === "authority"}
                        onCopy={() =>
                          void handleCopy(merchantAuthorityStr, "authority")
                        }
                      />
                      {merchantVaultPdaStr && (
                        <VerifiedAddressRow
                          label="MerchantVault PDA"
                          address={merchantVaultPdaStr}
                          copied={copiedId === "vault"}
                          onCopy={() =>
                            void handleCopy(merchantVaultPdaStr, "vault")
                          }
                        />
                      )}
                      {escrowUsdcAtaStr && (
                        <VerifiedAddressRow
                          label="Escrow kUSDC ATA"
                          address={escrowUsdcAtaStr}
                          copied={copiedId === "escrow"}
                          onCopy={() =>
                            void handleCopy(escrowUsdcAtaStr, "escrow")
                          }
                        />
                      )}
                      {payoutWalletStr && (
                        <VerifiedAddressRow
                          label="Merchant Payout"
                          address={payoutWalletStr}
                          copied={copiedId === "payout"}
                          onCopy={() => void handleCopy(payoutWalletStr, "payout")}
                        />
                      )}
                      <VerifiedAddressRow
                        label="Program ID"
                        address={checkout.programId.toBase58()}
                        copied={copiedId === "program"}
                        onCopy={() =>
                          void handleCopy(
                            checkout.programId.toBase58(),
                            "program"
                          )
                        }
                      />
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </>
        )}
      </main>

      <WalletModal open={walletModalOpen} onOpenChange={setWalletModalOpen} />
    </div>
  );
}

function ReceiptCard({
  receipt,
  onDismiss,
}: {
  receipt: CheckoutReceipt;
  onDismiss: () => void;
}) {
  const isSuccess = receipt.status === "success";
  const isPartial = receipt.status === "partial";

  const railLabel =
    receipt.path === "wallet"
      ? "Solana Atomic"
      : receipt.path === "pollar"
        ? "Pollar Escrow"
        : "Escrow Crank";

  return (
    <section
      role="status"
      aria-label="Payment receipt"
      className={`min-w-0 max-w-full overflow-hidden rounded-2xl border bg-white ${
        isSuccess
          ? "border-[#BFDBFE] shadow-[0_12px_32px_-20px_rgba(29,78,216,0.22)]"
          : isPartial
            ? "border-[#E6D5A9]"
            : "border-[#FECACA]"
      }`}
    >
      {/* Receipt Header */}
      <div
        className={`flex items-start justify-between gap-3 border-b px-4 py-4 sm:px-5 ${
          isSuccess
            ? "border-[#BFDBFE] bg-[#EFF6FF]"
            : isPartial
              ? "border-[#E6D5A9] bg-[#FFFBEB]"
              : "border-[#FECACA] bg-[#FEF2F2]"
        }`}
      >
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-white ${
              isSuccess
                ? "border-[#BFDBFE] text-[#1D4ED8]"
                : isPartial
                  ? "border-[#E6D5A9] text-[#92400E]"
                  : "border-[#FECACA] text-[#B91C1C]"
            }`}
          >
            {isSuccess ? (
              <AnimatedCheckIcon
                key={receipt.id}
                size={20}
                className="shrink-0"
              />
            ) : (
              <HugeiconsIcon
                icon={AlertCircleIcon}
                size={19}
                strokeWidth={1.9}
              />
            )}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3
                className={`text-[15px] font-semibold ${
                  isSuccess
                    ? "text-[#18181B]"
                    : isPartial
                      ? "text-[#92400E]"
                      : "text-[#B91C1C]"
                }`}
              >
                {receipt.title}
              </h3>
              {isSuccess && (
                <span className="rounded-full border border-[#BFDBFE] bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-[#1D4ED8]">
                  {railLabel}
                </span>
              )}
            </div>
            <p className="mt-0.5 break-words text-[13px] text-[#52525B]">
              {receipt.message}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 rounded-full border border-transparent px-2 py-0.5 text-[12px] font-medium text-[#52525B] transition hover:border-[#E4E4E7] hover:bg-white hover:text-[#18181B]"
        >
          Dismiss
        </button>
      </div>

      {/* Stacked Itemized Settlement Breakdown */}
      {isSuccess && receipt.grossUsdc !== undefined && (
        <div className="px-4 py-4 sm:px-5">
          <div className="mb-2 flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[#52525B]">
            <span>Itemized Settlement</span>
            <span className="font-mono text-[#1D4ED8]">kUSDC</span>
          </div>

          <dl className="divide-y divide-dashed divide-[#E4E4E7] border-t border-[#E4E4E7] text-[13px]">
            <div className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-[#52525B]">Gross Paid</dt>
              <dd className="font-mono font-medium text-[#18181B] tabular-nums">
                {formatUsdc(receipt.grossUsdc)}
              </dd>
            </div>

            {receipt.merchantShareUsdc !== undefined && (
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-[#52525B]">
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#1D4ED8]"
                    aria-hidden="true"
                  />
                  <span>Merchant Share</span>
                </dt>
                <dd className="font-mono font-semibold text-[#1D4ED8] tabular-nums">
                  {formatUsdc(receipt.merchantShareUsdc)}
                </dd>
              </div>
            )}

            {receipt.lenderShareUsdc !== undefined && (
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-[#52525B]">
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#18181B]"
                    aria-hidden="true"
                  />
                  <span>Pool Repay</span>
                </dt>
                <dd className="font-mono font-medium text-[#18181B] tabular-nums">
                  {formatUsdc(receipt.lenderShareUsdc)}
                </dd>
              </div>
            )}

            {receipt.remainingDebtAfterUsdc !== undefined && (
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-[#52525B]">Remaining Debt After</dt>
                <dd className="flex items-center gap-2 font-mono font-medium text-[#18181B] tabular-nums">
                  {receipt.remainingDebtAfterUsdc <= 0 && (
                    <span className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                      Cleared
                    </span>
                  )}
                  <span>{formatUsdc(receipt.remainingDebtAfterUsdc)}</span>
                </dd>
              </div>
            )}
          </dl>

          {/* Clean Bottom Total */}
          <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-[#E4E4E7] pt-3.5">
            <div>
              <div className="text-[13px] font-semibold text-[#18181B]">
                Total Settled
              </div>
              <div className="text-[13px] text-[#52525B]">
                Confirmed on Solana Devnet
              </div>
            </div>
            <div className="text-right font-mono tabular-nums">
              <span className="text-[20px] font-semibold tracking-tight text-[#18181B]">
                {formatUsdc(receipt.grossUsdc)}
              </span>
              <span className="ml-1.5 text-[12px] font-semibold text-[#1D4ED8]">
                kUSDC
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Explorer Links Footer */}
      {receipt.txLinks.length > 0 && (
        <div className="border-t border-[#E4E4E7] bg-[#F5F5F5] px-4 py-3.5 sm:px-5">
          <div className="mb-2 font-mono text-[11px] font-medium uppercase tracking-wider text-[#52525B]">
            On-Chain Verification
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {receipt.txLinks.map((link) => (
              <a
                key={link.signature}
                href={link.explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-white px-3 py-1.5 font-mono text-[12px] font-medium text-[#1D4ED8] transition hover:border-[#1D4ED8] hover:bg-[#EFF6FF]"
              >
                <span className="truncate">
                  {link.label}: {shortenAddress(link.signature, 6)}
                </span>
                <HugeiconsIcon
                  icon={ArrowUpRight01Icon}
                  size={13}
                  strokeWidth={1.9}
                  className="shrink-0"
                />
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function VerifiedAddressRow({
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
      <span className="text-[13px] text-[#52525B]">{label}</span>
      <div className="flex items-center gap-1">
        <span className="font-mono text-[12px] text-[#18181B] tabular-nums">
          {shortenAddress(address, 5)}
        </span>
        <button
          type="button"
          onClick={onCopy}
          aria-label={`Copy ${label}`}
          className="rounded p-1 text-[#52525B] transition hover:bg-[#F5F5F5] hover:text-[#18181B]"
        >
          <HugeiconsIcon
            icon={copied ? Tick02Icon : Copy01Icon}
            size={12}
            strokeWidth={1.8}
          />
        </button>
        <a
          href={getExplorerAccountUrl(address)}
          target="_blank"
          rel="noreferrer"
          aria-label={`Inspect ${label} on Solana Explorer`}
          className="rounded p-1 text-[#52525B] transition hover:bg-[#F5F5F5] hover:text-[#1D4ED8]"
        >
          <HugeiconsIcon
            icon={ArrowUpRight01Icon}
            size={12}
            strokeWidth={1.8}
          />
        </a>
      </div>
    </div>
  );
}
