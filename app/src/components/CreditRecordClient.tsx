"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import * as Progress from "@radix-ui/react-progress";
import { Connection, type PublicKey } from "@solana/web3.js";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AlertCircleIcon,
  ArrowDataTransferHorizontalIcon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  BankIcon,
  ChartLineData01Icon,
  CheckmarkBadge01Icon,
  CheckmarkCircle02Icon,
  Coins01Icon,
  Copy01Icon,
  DollarCircleIcon,
  Home01Icon,
  RefreshIcon,
  ShieldBlockchainIcon,
  ShieldCheckIcon,
  Store01Icon,
  StoreVerified01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import {
  baseUnitsToUsdc,
  findLenderPoolPda,
  findMerchantVaultPda,
  getKiteProgramId,
  getReadonlyKiteProgram,
  type LenderPoolAccount,
  type MerchantVaultAccount,
} from "@/lib/kite-program";
import {
  bnToBigInt,
  formatRelativeTime,
  formatUsdc,
  getExplorerAccountUrl,
  parseProgramError,
  shortenAddress,
  tryParsePublicKey,
} from "@/lib/format";
import { KiteMark } from "@/components/KiteMark";

export interface CreditRecordClientProps {
  merchantParam: string;
}

type CreditStanding =
  | {
      key: "cleared_proven";
      label: "Cleared & Proven";
      summary: string;
      badgeClass: string;
      dotClass: string;
    }
  | {
      key: "active_repayment";
      label: "Active Repayment";
      summary: string;
      badgeClass: string;
      dotClass: string;
    }
  | {
      key: "ready_to_draw";
      label: "Ready to Draw";
      summary: string;
      badgeClass: string;
      dotClass: string;
    }
  | {
      key: "inactive";
      label: "Vault Inactive";
      summary: string;
      badgeClass: string;
      dotClass: string;
    };

export function CreditRecordClient({ merchantParam }: CreditRecordClientProps) {
  const parsedMerchantParam = useMemo(
    () => tryParsePublicKey(merchantParam),
    [merchantParam]
  );

  const rpcUrl = useMemo(
    () =>
      process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() ||
      "https://api.devnet.solana.com",
    []
  );

  const { programId, lenderPoolPda } = useMemo(() => {
    const pid = getKiteProgramId();
    const [poolPda] = findLenderPoolPda(pid);
    return { programId: pid, lenderPoolPda: poolPda };
  }, []);

  const [merchantVault, setMerchantVault] =
    useState<MerchantVaultAccount | null>(null);
  const [lenderPool, setLenderPool] = useState<LenderPoolAccount | null>(null);
  const [resolvedBy, setResolvedBy] = useState<"authority" | "pda" | null>(
    null
  );
  const [loading, setLoading] = useState<boolean>(Boolean(parsedMerchantParam));
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!parsedMerchantParam) {
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setRefreshing(true);
    setFetchError(null);

    try {
      const connection = new Connection(rpcUrl, "confirmed");
      const program = getReadonlyKiteProgram(connection, programId);

      const [derivedVaultPda] = findMerchantVaultPda(
        parsedMerchantParam,
        programId
      );

      const [poolAccount, vaultByAuthority] = await Promise.all([
        program.account.lenderPool.fetchNullable(lenderPoolPda),
        program.account.merchantVault.fetchNullable(derivedVaultPda),
      ]);

      setLenderPool(poolAccount);

      let vault: MerchantVaultAccount | null = vaultByAuthority;
      let howResolved: "authority" | "pda" | null = vaultByAuthority
        ? "authority"
        : null;

      if (!vault) {
        const vaultByPda = await program.account.merchantVault.fetchNullable(
          parsedMerchantParam
        );
        if (vaultByPda) {
          vault = vaultByPda;
          howResolved = "pda";
        }
      }

      setMerchantVault(vault);
      setResolvedBy(howResolved);
      setLastSyncedAt(Date.now());
    } catch (err) {
      setFetchError(parseProgramError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [lenderPoolPda, parsedMerchantParam, programId, rpcUrl]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const merchantAuthority: PublicKey | null = useMemo(() => {
    if (merchantVault) return merchantVault.merchantAuthority;
    return parsedMerchantParam;
  }, [merchantVault, parsedMerchantParam]);

  const merchantVaultPda: PublicKey | null = useMemo(() => {
    if (merchantVault) {
      return findMerchantVaultPda(
        merchantVault.merchantAuthority,
        programId
      )[0];
    }
    if (!parsedMerchantParam) return null;
    return findMerchantVaultPda(parsedMerchantParam, programId)[0];
  }, [merchantVault, parsedMerchantParam, programId]);

  const merchantAuthorityStr =
    merchantAuthority?.toBase58() ?? merchantParam;
  const merchantVaultPdaStr = merchantVaultPda?.toBase58() ?? null;
  const payoutWalletStr =
    merchantVault?.merchantPollarWallet.toBase58() ?? null;

  const totalRepaidBase = merchantVault
    ? bnToBigInt(merchantVault.totalRepaid)
    : 0n;
  const totalVolumeBase = merchantVault
    ? bnToBigInt(merchantVault.totalVolume)
    : 0n;
  const remainingDebtBase = merchantVault
    ? bnToBigInt(merchantVault.remainingDebt)
    : 0n;
  const creditLimitBase = merchantVault
    ? bnToBigInt(merchantVault.creditLimit)
    : 0n;

  const totalRepaidUsdc = baseUnitsToUsdc(totalRepaidBase);
  const totalVolumeUsdc = baseUnitsToUsdc(totalVolumeBase);
  const remainingDebtUsdc = baseUnitsToUsdc(remainingDebtBase);
  const creditLimitUsdc = baseUnitsToUsdc(creditLimitBase);

  const repaymentBps = merchantVault?.repaymentBps ?? 2000;
  const lenderPct = Math.round(repaymentBps / 100);
  const merchantPct = 100 - lenderPct;
  const defaultFeeBps = lenderPool?.defaultFeeBps ?? 500;
  const feePct = (defaultFeeBps / 100).toFixed(1);

  const creditStanding = useMemo<CreditStanding>(() => {
    if (merchantVault && !merchantVault.isActive) {
      return {
        key: "inactive",
        label: "Vault Inactive",
        summary:
          "This MerchantVault is currently paused on-chain and not accepting new advances.",
        badgeClass: "border-[#E4E4E7] bg-[#F7F7F7] text-[#52525B]",
        dotClass: "bg-[#71717A]",
      };
    }

    if (remainingDebtBase === 0n && totalRepaidBase > 0n) {
      return {
        key: "cleared_proven",
        label: "Cleared & Proven",
        summary:
          "Zero remaining debt with verified on-chain repayment history settled through Kite.",
        badgeClass: "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]",
        dotClass: "bg-[#10B981]",
      };
    }

    if (remainingDebtBase > 0n) {
      return {
        key: "active_repayment",
        label: "Active Repayment",
        summary: `Actively repaying an on-chain advance via automatic ${merchantPct}/${lenderPct} checkout revenue splits.`,
        badgeClass: "border-[#BFDBFE] bg-[#EFF6FF] text-[#226DF6]",
        dotClass: "bg-[#226DF6]",
      };
    }

    return {
      key: "ready_to_draw",
      label: "Ready to Draw",
      summary:
        "Registered on-chain with an active credit line and zero outstanding obligations.",
      badgeClass: "border-[#E4E4E7] bg-white text-[#18181B]",
      dotClass: "bg-[#226DF6]",
    };
  }, [lenderPct, merchantPct, merchantVault, remainingDebtBase, totalRepaidBase]);

  const repaymentCyclePct = useMemo(() => {
    const totalCycleBase = totalRepaidBase + remainingDebtBase;
    if (remainingDebtBase > 0n && totalCycleBase > 0n) {
      return Number((totalRepaidBase * 10_000n) / totalCycleBase) / 100;
    }
    if (remainingDebtBase === 0n && totalRepaidBase > 0n) return 100;
    return 0;
  }, [remainingDebtBase, totalRepaidBase]);

  const repaidToVolumePct = useMemo(() => {
    if (totalVolumeBase <= 0n) return 0;
    return Number((totalRepaidBase * 10_000n) / totalVolumeBase) / 100;
  }, [totalRepaidBase, totalVolumeBase]);

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCopyRecordUrl = async () => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/credit/${merchantAuthorityStr}`;
    await handleCopy(url, "record-url");
  };

  return (
    <div className="min-h-screen bg-[#F7F7F7] text-[#18181B]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#E4E4E7] bg-[#F7F7F7]/90 backdrop-blur-md">
        <div className="kite-wrap flex h-[68px] items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="Kite home" className="inline-flex">
              <KiteMark size={22} tone="cobalt" />
            </Link>
            <span className="hidden h-5 w-px bg-[#E4E4E7] sm:block" />
            <span className="hidden items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#226DF6] sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[#226DF6]" />
              Portable Credit Record · Devnet
            </span>
          </div>

          <div className="flex items-center gap-2">
            {lastSyncedAt && (
              <span className="hidden font-mono text-[12px] text-[#52525B] tabular-nums md:inline">
                Synced {formatRelativeTime(lastSyncedAt)}
              </span>
            )}
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing}
              aria-label="Refresh on-chain credit record"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E4E4E7] bg-white text-[#52525B] transition hover:border-[#18181B] hover:text-[#18181B] disabled:opacity-50"
            >
              <HugeiconsIcon
                icon={RefreshIcon}
                size={15}
                strokeWidth={1.8}
                className={refreshing ? "animate-spin text-[#226DF6]" : ""}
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
        {!parsedMerchantParam ? (
          /* Invalid Public Key State */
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
              <code className="rounded bg-[#F7F7F7] px-1.5 py-0.5 font-mono text-[12px] text-[#18181B]">
                {merchantParam}
              </code>{" "}
              is not a valid base58 Solana public key. Verify the merchant
              wallet address or vault PDA and try again.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/"
                className="kite-cobalt-cta inline-flex h-10 items-center gap-1.5 rounded-full bg-[#226DF6] px-5 text-[14px] font-medium text-white"
              >
                <HugeiconsIcon icon={Home01Icon} size={15} strokeWidth={1.8} />
                <span>Back Home</span>
              </Link>
              <Link
                href="/dashboard"
                className="kite-paper-cta inline-flex h-10 items-center gap-2 rounded-full border border-[#E4E4E7] bg-white px-4 text-[14px] font-medium text-[#18181B]"
              >
                <span>Open Dashboard</span>
                <HugeiconsIcon
                  icon={ArrowRight01Icon}
                  size={15}
                  strokeWidth={1.9}
                />
              </Link>
            </div>
          </section>
        ) : loading ? (
          /* Loading Skeleton */
          <div className="space-y-6">
            <div className="h-28 animate-pulse rounded-2xl border border-[#E4E4E7] bg-white" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="h-36 animate-pulse rounded-xl border border-[#E4E4E7] bg-white" />
              <div className="h-36 animate-pulse rounded-xl border border-[#E4E4E7] bg-white" />
              <div className="h-36 animate-pulse rounded-xl border border-[#E4E4E7] bg-white" />
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="h-64 animate-pulse rounded-2xl border border-[#E4E4E7] bg-white lg:col-span-7" />
              <div className="h-64 animate-pulse rounded-2xl border border-[#E4E4E7] bg-white lg:col-span-5" />
            </div>
          </div>
        ) : !merchantVault ? (
          /* Merchant Vault Not Found */
          <section className="mx-auto max-w-xl rounded-2xl border border-[#E4E4E7] bg-white p-7 text-center sm:p-9">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#E4E4E7] bg-[#F7F7F7] text-[#52525B]">
              <HugeiconsIcon icon={Store01Icon} size={22} strokeWidth={1.8} />
            </span>
            <h1 className="font-editorial mt-4 text-[28px] leading-tight text-[#18181B]">
              Merchant Credit Record Not Found
            </h1>
            <p className="mt-2 text-[14px] leading-relaxed text-[#52525B]">
              No on-chain{" "}
              <code className="font-mono text-[12px] text-[#18181B]">
                MerchantVault
              </code>{" "}
              account was found on Solana Devnet for{" "}
              <code className="rounded bg-[#F7F7F7] px-1.5 py-0.5 font-mono text-[12px] text-[#18181B]">
                {shortenAddress(merchantParam, 6)}
              </code>
              .
            </p>
            {fetchError && (
              <p className="mt-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#B91C1C]">
                RPC error: {fetchError}
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void refresh()}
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
                href="/"
                className="kite-cobalt-cta inline-flex h-10 items-center gap-1.5 rounded-full bg-[#226DF6] px-5 text-[14px] font-medium text-white"
              >
                <HugeiconsIcon icon={Home01Icon} size={15} strokeWidth={1.8} />
                <span>Back Home</span>
              </Link>
              <Link
                href="/dashboard"
                className="kite-paper-cta inline-flex h-10 items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-white px-4 text-[14px] font-medium text-[#18181B]"
              >
                <span>Open Dashboard</span>
                <HugeiconsIcon
                  icon={ArrowRight01Icon}
                  size={14}
                  strokeWidth={1.9}
                />
              </Link>
            </div>
          </section>
        ) : (
          /* Public Portable Credit Record */
          <div className="space-y-6">
            {/* Editorial Page Header */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#52525B]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#226DF6]">
                    <HugeiconsIcon
                      icon={StoreVerified01Icon}
                      size={15}
                      strokeWidth={1.9}
                    />
                    <span>Verifiable On-Chain Credit Record</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${
                      merchantVault.isActive
                        ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]"
                        : "border-[#E4E4E7] bg-white text-[#52525B]"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        merchantVault.isActive
                          ? "bg-[#10B981]"
                          : "bg-[#71717A]"
                      }`}
                    />
                    {merchantVault.isActive ? "Active Vault" : "Inactive Vault"}
                  </span>
                  {resolvedBy === "pda" && (
                    <span className="rounded-full border border-[#E4E4E7] bg-white px-2 py-0.5 font-mono text-[11px] text-[#52525B]">
                      Resolved via PDA
                    </span>
                  )}
                </div>

                <h1 className="font-editorial mt-1.5 text-[32px] leading-[1.1] text-[#18181B] sm:text-[40px]">
                  Merchant Credit Record
                </h1>

                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[13px] text-[#52525B]">
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1 font-mono text-[12px] text-[#18181B] tabular-nums">
                    <span className="text-[#52525B]">Merchant</span>
                    <span>{shortenAddress(merchantAuthorityStr, 6)}</span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(merchantAuthorityStr, "header-merchant")
                      }
                      aria-label="Copy merchant address"
                      className="rounded p-0.5 text-[#52525B] transition hover:text-[#18181B]"
                    >
                      <HugeiconsIcon
                        icon={
                          copiedId === "header-merchant"
                            ? Tick02Icon
                            : Copy01Icon
                        }
                        size={12}
                        strokeWidth={1.8}
                      />
                    </button>
                    <a
                      href={getExplorerAccountUrl(merchantAuthorityStr)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="View merchant on Solana Explorer"
                      className="rounded p-0.5 text-[#52525B] transition hover:text-[#226DF6]"
                    >
                      <HugeiconsIcon
                        icon={ArrowUpRight01Icon}
                        size={12}
                        strokeWidth={1.8}
                      />
                    </a>
                  </span>

                  {merchantVaultPdaStr && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1 font-mono text-[12px] text-[#18181B] tabular-nums">
                      <span className="text-[#52525B]">Vault PDA</span>
                      <span>{shortenAddress(merchantVaultPdaStr, 6)}</span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(merchantVaultPdaStr, "header-pda")
                        }
                        aria-label="Copy vault PDA"
                        className="rounded p-0.5 text-[#52525B] transition hover:text-[#18181B]"
                      >
                        <HugeiconsIcon
                          icon={
                            copiedId === "header-pda" ? Tick02Icon : Copy01Icon
                          }
                          size={12}
                          strokeWidth={1.8}
                        />
                      </button>
                      <a
                        href={getExplorerAccountUrl(merchantVaultPdaStr)}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="View MerchantVault PDA on Solana Explorer"
                        className="rounded p-0.5 text-[#52525B] transition hover:text-[#226DF6]"
                      >
                        <HugeiconsIcon
                          icon={ArrowUpRight01Icon}
                          size={12}
                          strokeWidth={1.8}
                        />
                      </a>
                    </span>
                  )}
                </div>
              </div>

              {/* Quick Navigation & Share Actions */}
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-end">
                <button
                  type="button"
                  onClick={() => void handleCopyRecordUrl()}
                  className="kite-btn inline-flex h-10 items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-white px-4 text-[13px] font-medium text-[#18181B] hover:border-[#18181B]"
                >
                  <HugeiconsIcon
                    icon={copiedId === "record-url" ? Tick02Icon : Copy01Icon}
                    size={14}
                    strokeWidth={1.9}
                    className={
                      copiedId === "record-url" ? "text-[#10B981]" : ""
                    }
                  />
                  <span>
                    {copiedId === "record-url"
                      ? "Copied Record Link"
                      : "Copy Record Link"}
                  </span>
                </button>

                <Link
                  href={`/pay/${merchantAuthorityStr}`}
                  className="kite-cobalt-cta inline-flex h-10 items-center gap-1.5 rounded-full bg-[#226DF6] px-4 text-[13px] font-medium text-white"
                >
                  <span>Pay Merchant</span>
                  <HugeiconsIcon
                    icon={ArrowUpRight01Icon}
                    size={14}
                    strokeWidth={1.9}
                  />
                </Link>
              </div>
            </div>

            {fetchError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#B91C1C]"
              >
                <div className="flex items-center gap-2">
                  <HugeiconsIcon
                    icon={AlertCircleIcon}
                    size={16}
                    strokeWidth={1.8}
                    className="shrink-0"
                  />
                  <span>Devnet RPC warning: {fetchError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="rounded-full border border-[#FECACA] bg-white px-3 py-1 text-[12px] font-medium text-[#B91C1C]"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Portable On-Chain Credit Rule Banner */}
            <section
              aria-label="Portable on-chain credit rule"
              className="rounded-2xl border border-[#BFDBFE] bg-white p-5 sm:p-6"
            >
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-[#226DF6]">
                    <HugeiconsIcon
                      icon={ShieldBlockchainIcon}
                      size={19}
                      strokeWidth={1.8}
                    />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#226DF6]">
                        Portable On-Chain Credit Rule
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${creditStanding.badgeClass}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${creditStanding.dotClass}`}
                        />
                        {creditStanding.label}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-[#18181B]">
                      Portable On-Chain Credit Rule: Repaid volume on Kite
                      builds verifiable on-chain credit history — higher repaid
                      volume unlocks larger credit limits and lower repayment
                      splits.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Primary KPI Cards (5 metrics) */}
            <section
              aria-label="Merchant credit metrics"
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              {/* 1. Total Repaid */}
              <div className="min-w-0 rounded-xl border border-[#E4E4E7] bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[#52525B]">
                    Total Repaid
                  </span>
                  <HugeiconsIcon
                    icon={CheckmarkCircle02Icon}
                    size={17}
                    strokeWidth={1.8}
                    className="text-[#10B981]"
                  />
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-mono text-[26px] font-medium tracking-tight text-[#18181B] tabular-nums">
                    {formatUsdc(totalRepaidUsdc)}
                  </span>
                  <span className="font-mono text-[12px] font-medium text-[#10B981]">
                    kUSDC
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E4E4E7] pt-3 text-[12px] text-[#52525B]">
                  <span>Verified on-chain repayments</span>
                  <span className="font-mono font-medium text-[#10B981] tabular-nums">
                    {repaidToVolumePct.toFixed(1)}% of vol
                  </span>
                </div>
              </div>

              {/* 2. Total Volume */}
              <div className="min-w-0 rounded-xl border border-[#E4E4E7] bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[#52525B]">
                    Total Volume
                  </span>
                  <HugeiconsIcon
                    icon={ChartLineData01Icon}
                    size={17}
                    strokeWidth={1.8}
                    className="text-[#226DF6]"
                  />
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-mono text-[26px] font-medium tracking-tight text-[#18181B] tabular-nums">
                    {formatUsdc(totalVolumeUsdc)}
                  </span>
                  <span className="font-mono text-[12px] font-medium text-[#226DF6]">
                    kUSDC
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E4E4E7] pt-3 text-[12px] text-[#52525B]">
                  <span>Lifetime settled checkout flow</span>
                  <span className="font-mono text-[#18181B] tabular-nums">
                    Solana Devnet
                  </span>
                </div>
              </div>

              {/* 3. Remaining Debt */}
              <div className="min-w-0 rounded-xl border border-[#E4E4E7] bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[#52525B]">
                    Remaining Debt
                  </span>
                  <HugeiconsIcon
                    icon={DollarCircleIcon}
                    size={17}
                    strokeWidth={1.8}
                    className="text-[#52525B]"
                  />
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="font-mono text-[26px] font-medium tracking-tight text-[#18181B] tabular-nums">
                    {formatUsdc(remainingDebtUsdc)}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      remainingDebtBase > 0n
                        ? "bg-[#EFF6FF] text-[#226DF6]"
                        : "bg-[#ECFDF5] text-[#047857]"
                    }`}
                  >
                    {remainingDebtBase > 0n ? "Auto-Repaying" : "Debt-Free"}
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E4E4E7] pt-3 text-[12px] text-[#52525B]">
                  <span>Current outstanding obligation</span>
                  <span className="font-mono text-[#18181B] tabular-nums">
                    {remainingDebtBase === 0n ? "Cleared" : "Active"}
                  </span>
                </div>
              </div>

              {/* 4. Approved Credit Limit */}
              <div className="min-w-0 rounded-xl border border-[#E4E4E7] bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[#52525B]">
                    Approved Credit Limit
                  </span>
                  <HugeiconsIcon
                    icon={BankIcon}
                    size={17}
                    strokeWidth={1.8}
                    className="text-[#52525B]"
                  />
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-mono text-[26px] font-medium tracking-tight text-[#18181B] tabular-nums">
                    {formatUsdc(creditLimitUsdc)}
                  </span>
                  <span className="font-mono text-[12px] text-[#52525B]">
                    max
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E4E4E7] pt-3 text-[12px] text-[#52525B]">
                  <span>Pool flat advance fee</span>
                  <span className="rounded bg-[#F7F7F7] px-1.5 py-0.5 font-mono text-[11px] text-[#18181B] tabular-nums">
                    {feePct}% ({defaultFeeBps} bps)
                  </span>
                </div>
              </div>

              {/* 5. Repayment Split */}
              <div className="min-w-0 rounded-xl border border-[#E4E4E7] bg-white p-5 sm:col-span-2 lg:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[#52525B]">
                    Repayment Split (Merchant / Pool)
                  </span>
                  <HugeiconsIcon
                    icon={ArrowDataTransferHorizontalIcon}
                    size={17}
                    strokeWidth={1.8}
                    className="text-[#226DF6]"
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-[26px] font-medium tracking-tight text-[#18181B] tabular-nums">
                      {merchantPct}% / {lenderPct}%
                    </span>
                    <span className="font-mono text-[12px] text-[#52525B] tabular-nums">
                      ({repaymentBps} bps pool split)
                    </span>
                  </div>
                  <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#226DF6] tabular-nums">
                    {merchantPct}% Merchant · {lenderPct}% Lender Pool
                  </span>
                </div>

                {/* Split Visual Bar */}
                <div className="mt-4">
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#E4E4E7]">
                    <div
                      className="h-full bg-[#226DF6]"
                      style={{ width: `${merchantPct}%` }}
                    />
                    <div
                      className="h-full bg-[#10B981]"
                      style={{ width: `${lenderPct}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[12px] text-[#52525B]">
                    <span>
                      Instant merchant payout while debt is active
                    </span>
                    <span className="font-mono text-[#18181B]">
                      100% to merchant when debt-free
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Bottom Two-Column Detail: Credit Standing + On-Chain Verification */}
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              {/* Left (7 cols): Credit Standing & Repayment Track Record */}
              <section className="rounded-2xl border border-[#E4E4E7] bg-white p-5 sm:p-6 lg:col-span-7">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#226DF6]">
                      Credit Standing
                    </span>
                    <h2 className="mt-0.5 text-[18px] font-medium text-[#18181B]">
                      {creditStanding.label}
                    </h2>
                    <p className="mt-1 text-[13px] leading-relaxed text-[#52525B]">
                      {creditStanding.summary}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium ${creditStanding.badgeClass}`}
                  >
                    <HugeiconsIcon
                      icon={
                        creditStanding.key === "cleared_proven"
                          ? CheckmarkBadge01Icon
                          : ShieldCheckIcon
                      }
                      size={14}
                      strokeWidth={1.9}
                    />
                    <span>{creditStanding.label}</span>
                  </span>
                </div>

                {/* Repayment Progress Bar */}
                <div className="mt-5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F7] p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[12px] font-medium text-[#52525B]">
                      Lifetime Repayment Progress
                    </span>
                    <span className="font-mono text-[18px] font-medium text-[#18181B] tabular-nums">
                      {repaymentCyclePct.toFixed(1)}%
                    </span>
                  </div>

                  <div className="mt-3">
                    <Progress.Root
                      value={Math.max(0, Math.min(100, repaymentCyclePct))}
                      max={100}
                      aria-label="Lifetime repayment progress"
                      className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#E4E4E7]"
                    >
                      <Progress.Indicator
                        className={`h-full rounded-full transition-all duration-500 ease-out ${
                          creditStanding.key === "cleared_proven"
                            ? "bg-[#10B981]"
                            : "bg-[#226DF6]"
                        }`}
                        style={{
                          width: `${Math.max(
                            Math.min(100, repaymentCyclePct),
                            remainingDebtBase > 0n ? 3 : 0
                          )}%`,
                        }}
                      />
                    </Progress.Root>
                  </div>

                  <div className="mt-3.5 grid grid-cols-1 gap-3 border-t border-[#E4E4E7] pt-3.5 text-[12px] sm:grid-cols-3">
                    <div>
                      <div className="text-[#52525B]">Cumulative Repaid</div>
                      <div className="mt-0.5 font-mono text-[14px] font-medium text-[#10B981] tabular-nums">
                        {formatUsdc(totalRepaidUsdc)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#52525B]">Remaining Debt</div>
                      <div className="mt-0.5 font-mono text-[14px] font-medium text-[#18181B] tabular-nums">
                        {formatUsdc(remainingDebtUsdc)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#52525B]">Approved Line</div>
                      <div className="mt-0.5 font-mono text-[14px] font-medium text-[#226DF6] tabular-nums">
                        {formatUsdc(creditLimitUsdc)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Quick Navigation Footer */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4E7] pt-5">
                  <div className="flex items-center gap-2 text-[12px] text-[#52525B]">
                    <HugeiconsIcon
                      icon={Coins01Icon}
                      size={15}
                      strokeWidth={1.8}
                      className="text-[#226DF6]"
                    />
                    <span>
                      Read-only snapshot pulled directly from Solana Devnet.
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/pay/${merchantAuthorityStr}`}
                      className="kite-cobalt-cta inline-flex h-9 items-center gap-1.5 rounded-full bg-[#226DF6] px-4 text-[13px] font-medium text-white"
                    >
                      <span>Open Checkout</span>
                      <HugeiconsIcon
                        icon={ArrowUpRight01Icon}
                        size={13}
                        strokeWidth={2}
                      />
                    </Link>
                    <Link
                      href="/dashboard"
                      className="kite-paper-cta inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-white px-4 text-[13px] font-medium text-[#18181B]"
                    >
                      <span>Founder Dashboard</span>
                      <HugeiconsIcon
                        icon={ArrowRight01Icon}
                        size={13}
                        strokeWidth={1.9}
                      />
                    </Link>
                  </div>
                </div>
              </section>

              {/* Right (5 cols): Verified On-Chain Accounts */}
              <section className="rounded-2xl border border-[#E4E4E7] bg-white p-5 sm:p-6 lg:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#52525B]">
                      On-Chain Proof
                    </span>
                    <h2 className="mt-0.5 text-[16px] font-medium text-[#18181B]">
                      Verified Solana Devnet Accounts
                    </h2>
                  </div>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E4E4E7] bg-[#F7F7F7] text-[#226DF6]">
                    <HugeiconsIcon
                      icon={ShieldCheckIcon}
                      size={17}
                      strokeWidth={1.8}
                    />
                  </span>
                </div>

                <div className="mt-4 divide-y divide-[#E4E4E7] border-t border-[#E4E4E7]">
                  <VerifiedAccountRow
                    label="Merchant Authority"
                    address={merchantAuthorityStr}
                    copied={copiedId === "authority"}
                    onCopy={() =>
                      void handleCopy(merchantAuthorityStr, "authority")
                    }
                  />
                  {merchantVaultPdaStr && (
                    <VerifiedAccountRow
                      label="MerchantVault PDA"
                      address={merchantVaultPdaStr}
                      copied={copiedId === "vault"}
                      onCopy={() =>
                        void handleCopy(merchantVaultPdaStr, "vault")
                      }
                    />
                  )}
                  {payoutWalletStr && (
                    <VerifiedAccountRow
                      label="Merchant Payout"
                      address={payoutWalletStr}
                      copied={copiedId === "payout"}
                      onCopy={() => void handleCopy(payoutWalletStr, "payout")}
                    />
                  )}
                  <VerifiedAccountRow
                    label="LenderPool PDA"
                    address={lenderPoolPda.toBase58()}
                    copied={copiedId === "pool"}
                    onCopy={() =>
                      void handleCopy(lenderPoolPda.toBase58(), "pool")
                    }
                  />
                  <VerifiedAccountRow
                    label="Kite Program ID"
                    address={programId.toBase58()}
                    copied={copiedId === "program"}
                    onCopy={() =>
                      void handleCopy(programId.toBase58(), "program")
                    }
                  />
                </div>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function VerifiedAccountRow({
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
    <div className="flex items-center justify-between gap-2 py-3 last:pb-0">
      <span className="text-[13px] text-[#52525B]">{label}</span>
      <div className="flex items-center gap-1">
        <span className="font-mono text-[12px] text-[#18181B] tabular-nums">
          {shortenAddress(address, 5)}
        </span>
        <button
          type="button"
          onClick={onCopy}
          aria-label={`Copy ${label}`}
          className="rounded p-1 text-[#52525B] transition hover:bg-[#F7F7F7] hover:text-[#18181B]"
        >
          <HugeiconsIcon
            icon={copied ? Tick02Icon : Copy01Icon}
            size={12}
            strokeWidth={1.8}
            className={copied ? "text-[#10B981]" : ""}
          />
        </button>
        <a
          href={getExplorerAccountUrl(address)}
          target="_blank"
          rel="noreferrer"
          aria-label={`Inspect ${label} on Solana Explorer`}
          className="rounded p-1 text-[#52525B] transition hover:bg-[#F7F7F7] hover:text-[#226DF6]"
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
