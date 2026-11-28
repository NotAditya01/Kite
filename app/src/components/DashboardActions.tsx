"use client";

import { useEffect, useMemo, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AlertCircleIcon,
  ArrowUpRight01Icon,
  CheckmarkCircle02Icon,
  Coins01Icon,
  FlashIcon,
  Loading03Icon,
  MoneyReceive01Icon,
  MoneySend01Icon,
  PercentCircleIcon,
  Store01Icon,
  StoreVerified01Icon,
  Wallet02Icon,
} from "@hugeicons/core-free-icons";
import { baseUnitsToUsdc, BPS_DENOMINATOR } from "@/lib/kite-program";
import {
  bnToBigInt,
  formatUsdc,
  getExplorerAccountUrl,
  shortenAddress,
  tryParsePublicKey,
  usdcNumberToBigInt,
} from "@/lib/format";
import type {
  ActionResult,
  DashboardBusyAction,
  RegisterStoreInput,
} from "@/hooks/useKiteDashboard";
import type {
  LenderPoolAccount,
  MerchantVaultAccount,
} from "@/lib/kite-program";

export interface DashboardActionsProps {
  solanaAddress: string | null;
  pollarSolanaAddress: string | null;
  pollarAuthenticated: boolean;
  hasPollarKey: boolean;
  usdcMintAddress: string | null;
  lenderPool: LenderPoolAccount | null;
  poolLiquidityBase: bigint;
  merchantVault: MerchantVaultAccount | null;
  merchantVaultPda: string | null;
  escrowUsdcAta: string | null;
  walletKusdcBase: bigint;
  busyAction: DashboardBusyAction;
  onMintKusdc: (recipient?: string, amount?: number) => Promise<ActionResult>;
  onRegisterStore: (input: RegisterStoreInput) => Promise<ActionResult>;
  onRequestAdvance: (amountUsdc: number) => Promise<ActionResult>;
  onRepayAdvance: (amountUsdc: number) => Promise<ActionResult>;
  onOpenPollarLogin: () => void;
  onOpenPollarRamp: () => void;
  onOpenPollarBalance: () => void;
}

export function DashboardActions({
  solanaAddress,
  pollarSolanaAddress,
  pollarAuthenticated,
  hasPollarKey,
  usdcMintAddress,
  lenderPool,
  poolLiquidityBase,
  merchantVault,
  merchantVaultPda,
  escrowUsdcAta,
  walletKusdcBase,
  busyAction,
  onMintKusdc,
  onRegisterStore,
  onRequestAdvance,
  onRepayAdvance,
  onOpenPollarLogin,
  onOpenPollarRamp,
  onOpenPollarBalance,
}: DashboardActionsProps) {
  const [faucetTarget, setFaucetTarget] = useState<"solana" | "pollar">(
    "solana"
  );
  const [faucetResult, setFaucetResult] = useState<ActionResult | null>(null);

  const [payoutWallet, setPayoutWallet] = useState<string>("");
  const [creditLimitStr, setCreditLimitStr] = useState<string>("2500");
  const [repaymentBps, setRepaymentBps] = useState<number>(2000);
  const [registerResult, setRegisterResult] = useState<ActionResult | null>(
    null
  );

  const [advanceStr, setAdvanceStr] = useState<string>("1000");
  const [advanceResult, setAdvanceResult] = useState<ActionResult | null>(null);

  const [repayStr, setRepayStr] = useState<string>("");
  const [repayResult, setRepayResult] = useState<ActionResult | null>(null);

  useEffect(() => {
    if (!payoutWallet) {
      const preferred = pollarSolanaAddress || solanaAddress || "";
      if (preferred) setPayoutWallet(preferred);
    }
  }, [payoutWallet, pollarSolanaAddress, solanaAddress]);

  const resolvedFaucetRecipient =
    faucetTarget === "pollar" && pollarSolanaAddress
      ? pollarSolanaAddress
      : solanaAddress || pollarSolanaAddress || null;

  const feeBps = lenderPool?.defaultFeeBps ?? 500;
  const creditLimitUsdc = merchantVault
    ? baseUnitsToUsdc(merchantVault.creditLimit)
    : 0;
  const remainingDebtBase = merchantVault
    ? bnToBigInt(merchantVault.remainingDebt)
    : 0n;
  const poolLiquidityUsdc = baseUnitsToUsdc(poolLiquidityBase);
  const maxDrawableUsdc = merchantVault
    ? Math.max(0, Math.min(creditLimitUsdc, poolLiquidityUsdc))
    : 0;

  const advancePreview = useMemo(() => {
    const parsed = Number(advanceStr);
    const amount = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    const amountBase = usdcNumberToBigInt(amount);
    const feeBase = (amountBase * BigInt(feeBps)) / BPS_DENOMINATOR;
    const totalDebtBase = amountBase + feeBase;
    const activeSplitBps = merchantVault?.repaymentBps ?? 2000;
    const totalDebtUsdc = baseUnitsToUsdc(totalDebtBase);
    const salesNeeded =
      activeSplitBps > 0 ? totalDebtUsdc / (activeSplitBps / 10_000) : 0;

    return {
      amount,
      feeUsdc: baseUnitsToUsdc(feeBase),
      totalDebtUsdc,
      salesNeeded,
      exceedsCredit: merchantVault ? amount > creditLimitUsdc : false,
      exceedsPool: amount > poolLiquidityUsdc,
    };
  }, [
    advanceStr,
    creditLimitUsdc,
    feeBps,
    merchantVault,
    poolLiquidityUsdc,
  ]);

  const handleMintClick = async () => {
    setFaucetResult(null);
    const res = await onMintKusdc(resolvedFaucetRecipient ?? undefined, 1_000);
    setFaucetResult(res);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegisterResult(null);
    const res = await onRegisterStore({
      merchantPollarWallet: payoutWallet.trim(),
      creditLimitUsdc: Number(creditLimitStr),
      repaymentBps,
    });
    setRegisterResult(res);
  };

  const handleAdvanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdvanceResult(null);
    const res = await onRequestAdvance(Number(advanceStr));
    setAdvanceResult(res);
  };

  const remainingDebtUsdc = baseUnitsToUsdc(remainingDebtBase);
  const parsedRepayUsdc = Number(repayStr);
  const effectiveRepayUsdc =
    Number.isFinite(parsedRepayUsdc) && parsedRepayUsdc > 0
      ? Math.min(parsedRepayUsdc, remainingDebtUsdc)
      : 0;

  const handleRepaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRepayResult(null);
    const res = await onRepayAdvance(Number(repayStr));
    setRepayResult(res);
    if (res.ok) {
      setRepayStr("");
    }
  };

  const handlePayFullDebt = async () => {
    if (remainingDebtUsdc <= 0) return;
    setRepayResult(null);
    setRepayStr(remainingDebtUsdc.toFixed(2));
    const res = await onRepayAdvance(remainingDebtUsdc);
    setRepayResult(res);
    if (res.ok) {
      setRepayStr("");
    }
  };

  const payoutPubkeyValid = Boolean(tryParsePublicKey(payoutWallet));
  const walletKusdcUsdc = baseUnitsToUsdc(walletKusdcBase);

  return (
    <div id="vault-actions" className="min-w-0 space-y-4">
      {/* Row 1: 1-Click Faucet + Pollar Cash Out */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Devnet kUSDC Faucet */}
        <section className="min-w-0 rounded-xl border border-[#E4E4E7] bg-white p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <HugeiconsIcon
                  icon={Coins01Icon}
                  size={17}
                  strokeWidth={1.8}
                  className="shrink-0 text-[#1D4ED8]"
                />
                <h2 className="text-[15px] font-medium text-[#18181B]">
                  Devnet kUSDC Faucet
                </h2>
              </div>
              <p className="mt-1 text-[13px] text-[#52525B]">
                Mint test tokens via{" "}
                <code className="font-mono text-[12px] text-[#18181B]">
                  POST /api/faucet
                </code>
              </p>
            </div>
            <span className="shrink-0 rounded bg-[#EFF6FF] px-2 py-0.5 font-mono text-[12px] font-medium text-[#1D4ED8] tabular-nums">
              +1,000
            </span>
          </div>

          {solanaAddress &&
            pollarSolanaAddress &&
            solanaAddress !== pollarSolanaAddress && (
              <div className="mt-3.5 flex items-center gap-1 rounded-lg bg-[#F5F5F5] p-1 text-[12px]">
                <button
                  type="button"
                  onClick={() => setFaucetTarget("solana")}
                  className={`flex-1 rounded-md px-2 py-1 font-medium transition ${
                    faucetTarget === "solana"
                      ? "bg-white text-[#18181B] shadow-xs"
                      : "text-[#52525B] hover:text-[#18181B]"
                  }`}
                >
                  Solana ({shortenAddress(solanaAddress, 3)})
                </button>
                <button
                  type="button"
                  onClick={() => setFaucetTarget("pollar")}
                  className={`flex-1 rounded-md px-2 py-1 font-medium transition ${
                    faucetTarget === "pollar"
                      ? "bg-white text-[#18181B] shadow-xs"
                      : "text-[#52525B] hover:text-[#18181B]"
                  }`}
                >
                  Pollar ({shortenAddress(pollarSolanaAddress, 3)})
                </button>
              </div>
            )}

          <div className="mt-4">
            <button
              type="button"
              disabled={!resolvedFaucetRecipient || busyAction !== null}
              onClick={handleMintClick}
              className="kite-btn flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#1D4ED8] px-4 text-[14px] font-medium text-white hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {busyAction === "mint" ? (
                <>
                  <HugeiconsIcon
                    icon={Loading03Icon}
                    size={15}
                    strokeWidth={2}
                    className="animate-spin"
                  />
                  <span>Minting 1,000 kUSDC...</span>
                </>
              ) : (
                <>
                  <HugeiconsIcon icon={FlashIcon} size={15} strokeWidth={2} />
                  <span>Mint 1,000 kUSDC</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 text-[12px] text-[#52525B]">
            <span className="truncate">
              To:{" "}
              <span className="font-mono text-[#18181B]">
                {resolvedFaucetRecipient
                  ? shortenAddress(resolvedFaucetRecipient, 4)
                  : "Connect wallet"}
              </span>
            </span>
            {usdcMintAddress && (
              <a
                href={getExplorerAccountUrl(usdcMintAddress)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[#1D4ED8] hover:underline"
              >
                <span>Mint</span>
                <HugeiconsIcon
                  icon={ArrowUpRight01Icon}
                  size={12}
                  strokeWidth={1.8}
                />
              </a>
            )}
          </div>

          {faucetResult && <ActionFeedback result={faucetResult} />}
        </section>

        {/* Cash Out via Pollar Ramp */}
        <section className="min-w-0 rounded-xl border border-[#E4E4E7] bg-white p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <HugeiconsIcon
                  icon={MoneySend01Icon}
                  size={17}
                  strokeWidth={1.8}
                  className="shrink-0 text-[#18181B]"
                />
                <h2 className="text-[15px] font-medium text-[#18181B]">
                  Cash Out via Pollar Ramp
                </h2>
              </div>
              <p className="mt-1 text-[13px] text-[#52525B]">
                Off-ramp settled USDC to bank rails
              </p>
            </div>
            <span className="shrink-0 rounded bg-[#F5F5F5] px-2 py-0.5 font-mono text-[11px] font-medium text-[#52525B]">
              SPEI · ACH · PIX
            </span>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 rounded-lg bg-[#F5F5F5]/80 px-3.5 py-2.5 text-[13px]">
            <span className="text-[#52525B]">Available balance</span>
            <span className="font-mono font-medium text-[#18181B] tabular-nums">
              {formatUsdc(walletKusdcUsdc)}{" "}
              <span className="text-[#1D4ED8]">kUSDC</span>
            </span>
          </div>

          <div className="mt-3.5 flex items-center gap-2">
            {pollarAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={onOpenPollarRamp}
                  className="kite-btn flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#18181B] px-4 text-[14px] font-medium text-white hover:bg-[#262626]"
                >
                  <HugeiconsIcon
                    icon={MoneySend01Icon}
                    size={15}
                    strokeWidth={1.9}
                  />
                  <span>Cash Out</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenPollarBalance}
                  title="Open Pollar Wallet Balance"
                  aria-label="Open Pollar Wallet Balance"
                  className="kite-btn inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#D4D4D8] bg-white text-[#18181B] hover:border-[#18181B]"
                >
                  <HugeiconsIcon
                    icon={Wallet02Icon}
                    size={16}
                    strokeWidth={1.8}
                  />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenPollarLogin}
                className="kite-btn flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[#D4D4D8] bg-white px-4 text-[14px] font-medium text-[#18181B] hover:border-[#18181B]"
              >
                <HugeiconsIcon
                  icon={MoneySend01Icon}
                  size={15}
                  strokeWidth={1.9}
                />
                <span>
                  {hasPollarKey
                    ? "Sign In with Pollar to Cash Out"
                    : "Open Pollar Sign-In"}
                </span>
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Row 2: Register Store On-Chain */}
      <section className="min-w-0 rounded-xl border border-[#E4E4E7] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                merchantVault
                  ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                  : "border-[#E4E4E7] bg-[#F5F5F5] text-[#18181B]"
              }`}
            >
              <HugeiconsIcon
                icon={merchantVault ? StoreVerified01Icon : Store01Icon}
                size={18}
                strokeWidth={1.8}
              />
            </span>
            <div>
              <h2 className="text-[16px] font-medium text-[#18181B]">
                {merchantVault
                  ? "MerchantVault Registered"
                  : "Register Store On-Chain"}
              </h2>
              <p className="text-[13px] text-[#52525B]">
                {merchantVault
                  ? "Your merchant escrow vault is initialized on Solana Devnet."
                  : "Create your MerchantVault PDA and escrow ATA via register_merchant."}
              </p>
            </div>
          </div>

          {merchantVault && merchantVaultPda && (
            <a
              href={getExplorerAccountUrl(merchantVaultPda)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 font-mono text-[12px] font-medium text-[#1D4ED8] transition hover:border-[#1D4ED8]"
            >
              <span>PDA {shortenAddress(merchantVaultPda, 4)}</span>
              <HugeiconsIcon
                icon={ArrowUpRight01Icon}
                size={12}
                strokeWidth={1.9}
              />
            </a>
          )}
        </div>

        {merchantVault ? (
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-[#F5F5F5]/80 p-3.5">
              <div className="text-[12px] text-[#52525B]">Payout wallet</div>
              <a
                href={getExplorerAccountUrl(
                  merchantVault.merchantPollarWallet.toBase58()
                )}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-flex items-center gap-1 font-mono text-[13px] font-medium text-[#18181B] hover:text-[#1D4ED8]"
              >
                {shortenAddress(
                  merchantVault.merchantPollarWallet.toBase58(),
                  5
                )}
                <HugeiconsIcon
                  icon={ArrowUpRight01Icon}
                  size={12}
                  strokeWidth={1.8}
                />
              </a>
            </div>

            <div className="rounded-lg bg-[#F5F5F5]/80 p-3.5">
              <div className="text-[12px] text-[#52525B]">Revenue split</div>
              <div className="mt-1 font-mono text-[13px] font-medium text-[#1D4ED8] tabular-nums">
                {100 - Math.round(merchantVault.repaymentBps / 100)}% Founder /{" "}
                {Math.round(merchantVault.repaymentBps / 100)}% Pool
              </div>
            </div>

            <div className="rounded-lg bg-[#F5F5F5]/80 p-3.5">
              <div className="text-[12px] text-[#52525B]">Escrow ATA</div>
              {escrowUsdcAta ? (
                <a
                  href={getExplorerAccountUrl(escrowUsdcAta)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 font-mono text-[13px] font-medium text-[#18181B] hover:text-[#1D4ED8]"
                >
                  {shortenAddress(escrowUsdcAta, 5)}
                  <HugeiconsIcon
                    icon={ArrowUpRight01Icon}
                    size={12}
                    strokeWidth={1.8}
                  />
                </a>
              ) : (
                <span className="mt-1 block font-mono text-[13px] text-[#52525B]">
                  Mint unset
                </span>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="kite-payout-wallet"
                    className="text-[13px] font-medium text-[#18181B]"
                  >
                    Merchant payout wallet (Pollar or Solana address)
                  </label>
                  <div className="flex items-center gap-1.5">
                    {pollarSolanaAddress && (
                      <button
                        type="button"
                        onClick={() => setPayoutWallet(pollarSolanaAddress)}
                        className="inline-flex min-h-8 items-center rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-[12px] font-medium text-[#1D4ED8] hover:border-[#1D4ED8]"
                      >
                        Use Pollar
                      </button>
                    )}
                    {solanaAddress && (
                      <button
                        type="button"
                        onClick={() => setPayoutWallet(solanaAddress)}
                        className="inline-flex min-h-8 items-center rounded-full border border-[#E4E4E7] bg-[#F5F5F5] px-3 py-1 text-[12px] font-medium text-[#18181B] hover:border-[#18181B]"
                      >
                        Use Connected
                      </button>
                    )}
                  </div>
                </div>
                <input
                  id="kite-payout-wallet"
                  type="text"
                  value={payoutWallet}
                  onChange={(e) => setPayoutWallet(e.target.value)}
                  placeholder="Base58 Solana public key for merchant payouts and advances"
                  aria-invalid={Boolean(payoutWallet && !payoutPubkeyValid)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-[#D4D4D8] bg-white px-3.5 font-mono text-[13px] text-[#18181B] placeholder:text-[#52525B] focus:border-[#1D4ED8] focus:outline-none"
                />
                {payoutWallet && !payoutPubkeyValid && (
                  <p className="mt-1 text-[12px] text-[#B91C1C]">
                    Enter a valid base58 Solana public key.
                  </p>
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="kite-credit-limit"
                    className="text-[13px] font-medium text-[#18181B]"
                  >
                    Credit limit (kUSDC)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[1000, 2500, 5000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCreditLimitStr(String(preset))}
                        className={`inline-flex min-h-8 items-center rounded-full px-3 py-1 font-mono text-[12px] transition ${
                          creditLimitStr === String(preset)
                            ? "bg-[#18181B] text-white"
                            : "bg-[#F5F5F5] text-[#52525B] hover:text-[#18181B]"
                        }`}
                      >
                        ${preset.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  id="kite-credit-limit"
                  type="number"
                  min={1}
                  step="any"
                  value={creditLimitStr}
                  onChange={(e) => setCreditLimitStr(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-[#D4D4D8] bg-white px-3.5 font-mono text-[14px] text-[#18181B] tabular-nums focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-[#18181B]">
                    Auto-repay split
                  </span>
                  <span className="font-mono text-[12px] font-medium text-[#1D4ED8] tabular-nums">
                    {100 - repaymentBps / 100}% You / {repaymentBps / 100}% Pool
                  </span>
                </div>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {[
                    { bps: 1000, label: "90 / 10" },
                    { bps: 2000, label: "80 / 20" },
                    { bps: 3000, label: "70 / 30" },
                  ].map((opt) => (
                    <button
                      key={opt.bps}
                      type="button"
                      onClick={() => setRepaymentBps(opt.bps)}
                      className={`h-11 rounded-lg border font-mono text-[13px] font-medium transition ${
                        repaymentBps === opt.bps
                          ? "border-[#18181B] bg-[#18181B] text-white"
                          : "border-[#D4D4D8] bg-white text-[#52525B] hover:border-[#18181B] hover:text-[#18181B]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={
                !solanaAddress ||
                !payoutPubkeyValid ||
                !lenderPool ||
                busyAction !== null
              }
              className="kite-btn flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#18181B] px-5 text-[14px] font-medium text-white hover:bg-[#262626] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {busyAction === "register" ? (
                <>
                  <HugeiconsIcon
                    icon={Loading03Icon}
                    size={15}
                    strokeWidth={2}
                    className="animate-spin"
                  />
                  <span>Submitting register_merchant...</span>
                </>
              ) : !solanaAddress ? (
                <span>Connect Solana Wallet to Register Store</span>
              ) : !lenderPool ? (
                <span>LenderPool Not Initialized on Devnet</span>
              ) : (
                <>
                  <HugeiconsIcon
                    icon={Store01Icon}
                    size={15}
                    strokeWidth={1.9}
                  />
                  <span>Register Store On-Chain</span>
                </>
              )}
            </button>

            {registerResult && <ActionFeedback result={registerResult} />}
          </form>
        )}
      </section>

      {/* Row 3: Request USDC Advance with Live 5% Fee Preview */}
      <section className="min-w-0 rounded-xl border border-[#E4E4E7] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#F5F5F5] text-[#1D4ED8]">
              <HugeiconsIcon
                icon={MoneyReceive01Icon}
                size={18}
                strokeWidth={1.8}
              />
            </span>
            <div>
              <h2 className="text-[16px] font-medium text-[#18181B]">
                Request USDC Advance
              </h2>
              <p className="text-[13px] text-[#52525B]">
                Disburse from LenderPool via{" "}
                <code className="font-mono text-[12px] text-[#18181B]">
                  request_advance
                </code>
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 rounded-full border border-[#E4E4E7] bg-[#F5F5F5] px-3 py-1 font-mono text-[12px] font-medium text-[#18181B] tabular-nums">
            <HugeiconsIcon
              icon={PercentCircleIcon}
              size={13}
              strokeWidth={1.9}
              className="text-[#1D4ED8]"
            />
            {(feeBps / 100).toFixed(1)}% flat fee
          </span>
        </div>

        <form onSubmit={handleAdvanceSubmit} className="mt-5 space-y-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="kite-advance-amount"
                className="text-[13px] font-medium text-[#18181B]"
              >
                Advance principal (kUSDC)
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {[0.25, 0.5, 0.75, 1].map((pct) => {
                  const baseMax = maxDrawableUsdc > 0 ? maxDrawableUsdc : 2500;
                  const val = Math.floor(baseMax * pct);
                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setAdvanceStr(String(val))}
                      className="inline-flex min-h-8 items-center rounded-full border border-[#E4E4E7] bg-[#F5F5F5] px-3 py-1 font-mono text-[12px] font-medium text-[#52525B] transition hover:border-[#18181B] hover:text-[#18181B]"
                    >
                      {pct === 1 ? "Max" : `${pct * 100}%`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-[15px] text-[#52525B]">
                $
              </span>
              <input
                id="kite-advance-amount"
                type="number"
                min={1}
                step="any"
                value={advanceStr}
                onChange={(e) => setAdvanceStr(e.target.value)}
                className="h-12 w-full rounded-lg border border-[#D4D4D8] bg-white py-2.5 pl-8 pr-20 font-mono text-[18px] font-medium text-[#18181B] tabular-nums focus:border-[#1D4ED8] focus:outline-none"
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-[13px] font-medium text-[#1D4ED8]">
                kUSDC
              </span>
            </div>
          </div>

          {/* Live 5% Fee Preview */}
          <div className="rounded-lg bg-[#F5F5F5]/80 p-4">
            <div className="mb-3 flex items-center justify-between text-[12px] font-medium text-[#52525B]">
              <span>Live 5% fee preview</span>
              <span className="font-mono text-[#1D4ED8]">On-chain math</span>
            </div>

            <dl className="space-y-2 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#52525B]">Instant payout to wallet</dt>
                <dd className="font-mono font-medium text-[#18181B] tabular-nums">
                  {formatUsdc(advancePreview.amount)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#52525B]">
                  Flat protocol fee ({(feeBps / 100).toFixed(1)}%)
                </dt>
                <dd className="font-mono font-medium text-[#18181B] tabular-nums">
                  +{formatUsdc(advancePreview.feeUsdc)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[#E4E4E7] pt-2.5">
                <dt className="font-medium text-[#18181B]">
                  Total obligation (remainingDebt)
                </dt>
                <dd className="font-mono text-[15px] font-medium text-[#1D4ED8] tabular-nums">
                  {formatUsdc(advancePreview.totalDebtUsdc)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 text-[12px] text-[#52525B]">
                <dt>
                  Gross sales to clear at{" "}
                  {((merchantVault?.repaymentBps ?? 2000) / 100).toFixed(0)}%
                  split
                </dt>
                <dd className="font-mono text-[#18181B] tabular-nums">
                  {formatUsdc(advancePreview.salesNeeded)}
                </dd>
              </div>
            </dl>
          </div>

          {remainingDebtBase > 0n && (
            <div className="flex items-start gap-2 rounded-lg bg-[#FFFBEB] px-3.5 py-2.5 text-[13px] text-[#92400E]">
              <HugeiconsIcon
                icon={AlertCircleIcon}
                size={15}
                strokeWidth={1.8}
                className="mt-0.5 shrink-0"
              />
              <span>
                An active advance of{" "}
                <strong className="font-mono font-medium tabular-nums">
                  {formatUsdc(baseUnitsToUsdc(remainingDebtBase))}
                </strong>{" "}
                is in repayment. Clear remaining debt before drawing again.
              </span>
            </div>
          )}

          {merchantVault &&
            remainingDebtBase === 0n &&
            advancePreview.exceedsCredit && (
              <p className="text-[13px] text-[#B91C1C]">
                Requested amount exceeds your{" "}
                <span className="font-mono tabular-nums">
                  {formatUsdc(creditLimitUsdc)}
                </span>{" "}
                credit limit.
              </p>
            )}

          {merchantVault &&
            remainingDebtBase === 0n &&
            !advancePreview.exceedsCredit &&
            advancePreview.exceedsPool && (
              <p className="text-[13px] text-[#92400E]">
                LenderPool currently holds{" "}
                <span className="font-mono tabular-nums">
                  {formatUsdc(poolLiquidityUsdc)}
                </span>{" "}
                in available liquidity.
              </p>
            )}

          <button
            type="submit"
            disabled={
              !solanaAddress ||
              !merchantVault ||
              remainingDebtBase > 0n ||
              advancePreview.amount <= 0 ||
              advancePreview.exceedsCredit ||
              advancePreview.exceedsPool ||
              busyAction !== null
            }
            className="kite-btn flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#18181B] px-5 text-[14px] font-medium text-white hover:bg-[#262626] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busyAction === "advance" ? (
              <>
                <HugeiconsIcon
                  icon={Loading03Icon}
                  size={15}
                  strokeWidth={2}
                  className="animate-spin"
                />
                <span>Disbursing advance...</span>
              </>
            ) : !solanaAddress ? (
              <span>Connect Solana Wallet to Request Advance</span>
            ) : !merchantVault ? (
              <span>Register MerchantVault First</span>
            ) : (
              <>
                <HugeiconsIcon
                  icon={MoneyReceive01Icon}
                  size={15}
                  strokeWidth={1.9}
                />
                <span>
                  Request {formatUsdc(advancePreview.amount)} Advance
                </span>
              </>
            )}
          </button>

          {advanceResult && <ActionFeedback result={advanceResult} />}
        </form>
      </section>

      {/* Row 4: Direct Repay Advance (shown whenever active debt > 0) */}
      {remainingDebtBase > 0n && (
        <section
          id="direct-repay"
          className="min-w-0 rounded-xl border border-[#BFDBFE] bg-white p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]">
                <HugeiconsIcon
                  icon={MoneySend01Icon}
                  size={18}
                  strokeWidth={1.8}
                />
              </span>
              <div>
                <h2 className="text-[16px] font-medium text-[#18181B]">
                  Direct Repay Advance
                </h2>
                <p className="text-[13px] text-[#52525B]">
                  Repay directly to LenderPool via{" "}
                  <code className="font-mono text-[12px] text-[#18181B]">
                    repay_advance
                  </code>{" "}
                  (auto-capped at remaining debt)
                </p>
              </div>
            </div>

            <span className="inline-flex items-center rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 font-mono text-[12px] font-medium text-[#1D4ED8] tabular-nums">
              Owed: {formatUsdc(remainingDebtUsdc)}
            </span>
          </div>

          <form onSubmit={handleRepaySubmit} className="mt-5 space-y-4">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="kite-repay-amount"
                  className="text-[13px] font-medium text-[#18181B]"
                >
                  Repayment amount (kUSDC)
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: "25%", val: remainingDebtUsdc * 0.25 },
                    { label: "50%", val: remainingDebtUsdc * 0.5 },
                    { label: "Full Debt", val: remainingDebtUsdc },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() =>
                        setRepayStr(
                          Number(opt.val.toFixed(6)).toString()
                        )
                      }
                      className="inline-flex min-h-8 items-center rounded-full border border-[#E4E4E7] bg-[#F5F5F5] px-3 py-1 font-mono text-[12px] font-medium text-[#52525B] transition hover:border-[#18181B] hover:text-[#18181B]"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-[15px] text-[#52525B]">
                  $
                </span>
                <input
                  id="kite-repay-amount"
                  type="number"
                  min={0.01}
                  step="any"
                  value={repayStr}
                  onChange={(e) => setRepayStr(e.target.value)}
                  placeholder={remainingDebtUsdc.toFixed(2)}
                  className="h-12 w-full rounded-lg border border-[#D4D4D8] bg-white py-2.5 pl-8 pr-20 font-mono text-[18px] font-medium text-[#18181B] tabular-nums focus:border-[#1D4ED8] focus:outline-none"
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-[13px] font-medium text-[#1D4ED8]">
                  kUSDC
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#52525B]">
                <span>
                  Wallet balance:{" "}
                  <strong className="font-mono font-medium text-[#18181B] tabular-nums">
                    {formatUsdc(walletKusdcUsdc)} kUSDC
                  </strong>
                </span>
                {effectiveRepayUsdc > 0 && (
                  <span className="font-mono text-[#1D4ED8] tabular-nums">
                    Remaining after:{" "}
                    {formatUsdc(
                      Math.max(0, remainingDebtUsdc - effectiveRepayUsdc)
                    )}
                  </span>
                )}
              </div>
            </div>

            {effectiveRepayUsdc > walletKusdcUsdc && (
              <p className="text-[12px] text-[#92400E]">
                Wallet holds {formatUsdc(walletKusdcUsdc)} kUSDC — mint Devnet
                kUSDC above if you need more to complete repayment.
              </p>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="submit"
                disabled={
                  !solanaAddress ||
                  !merchantVault ||
                  effectiveRepayUsdc <= 0 ||
                  busyAction !== null
                }
                className="kite-btn flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#18181B] px-5 text-[14px] font-medium text-white hover:bg-[#262626] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {busyAction === "repay" ? (
                  <>
                    <HugeiconsIcon
                      icon={Loading03Icon}
                      size={15}
                      strokeWidth={2}
                      className="animate-spin"
                    />
                    <span>Confirming repayment...</span>
                  </>
                ) : (
                  <>
                    <HugeiconsIcon
                      icon={MoneySend01Icon}
                      size={15}
                      strokeWidth={1.9}
                    />
                    <span>
                      Repay{" "}
                      {effectiveRepayUsdc > 0
                        ? formatUsdc(effectiveRepayUsdc)
                        : "Amount"}
                    </span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handlePayFullDebt()}
                disabled={
                  !solanaAddress || !merchantVault || busyAction !== null
                }
                className="kite-btn inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#1D4ED8] px-5 text-[14px] font-medium text-white hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <HugeiconsIcon
                  icon={CheckmarkCircle02Icon}
                  size={15}
                  strokeWidth={2}
                />
                <span>Pay Full Debt ({formatUsdc(remainingDebtUsdc)})</span>
              </button>
            </div>

            {repayResult && <ActionFeedback result={repayResult} />}
          </form>
        </section>
      )}
    </div>
  );
}

function ActionFeedback({ result }: { result: ActionResult }) {
  return (
    <div
      role="status"
      className={`mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-[13px] ${
        result.ok
          ? "bg-[#EFF6FF] text-[#1D4ED8]"
          : "bg-[#FEF2F2] text-[#B91C1C]"
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <HugeiconsIcon
          icon={result.ok ? CheckmarkCircle02Icon : AlertCircleIcon}
          size={15}
          strokeWidth={1.9}
          className="shrink-0"
        />
        <span className="break-words">{result.message}</span>
      </div>
      {result.explorerUrl && (
        <a
          href={result.explorerUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-1 font-mono text-[12px] font-medium underline underline-offset-2"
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
  );
}
