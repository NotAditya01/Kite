"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePollar } from "@pollar/react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import {
  LAMPORTS_PER_SOL,
  PublicKey,
  Transaction,
} from "@solana/web3.js";
import {
  buildRegisterMerchantIx,
  buildRepayAdvanceIx,
  buildRequestAdvanceIx,
  fetchLenderPool,
  fetchMerchantVault,
  fetchUsdcBalance,
  findLenderPoolPda,
  findMerchantVaultPda,
  getKiteProgramId,
  getMerchantEscrowUsdcAta,
  getPoolUsdcAta,
  getReadonlyKiteProgram,
  getWalletUsdcAta,
  usdcToBaseUnits,
  type LenderPoolAccount,
  type MerchantVaultAccount,
} from "@/lib/kite-program";
import {
  bnToBigInt,
  getEnvDiagnostics,
  getExplorerTxUrl,
  parseProgramError,
  tryParsePublicKey,
  type EnvDiagnostics,
} from "@/lib/format";
import type { UnderwriteSignal } from "@/lib/underwrite";
import type { RevenueProvider } from "@/lib/verification";

export type ActivityType =
  | "mint"
  | "register"
  | "advance"
  | "repay"
  | "underwrite"
  | "devnet";

export type ActivityStatus = "confirmed" | "pending" | "failed";

export interface ActivityItem {
  id: string;
  type: ActivityType;
  label: string;
  subtitle: string;
  signature?: string;
  amountUsdc?: number;
  status: ActivityStatus;
  timestampMs: number;
  explorerUrl?: string;
  source: "session" | "onchain";
}

export interface RegisterStoreInput {
  merchantPollarWallet: string;
  creditLimitUsdc: number;
  repaymentBps: number;
}

export interface ActionResult {
  ok: boolean;
  signature?: string;
  explorerUrl?: string;
  message: string;
}

export interface DomainGateState {
  verified: boolean;
  domain: string;
  challenge: string;
  method?: string;
  isSandbox: boolean;
  token?: string;
  instructions?: {
    dnsTxt: string;
    wellKnownUrl: string;
    wellKnownBody: string;
    metaTag: string;
  };
  error?: string;
  verifiedAt?: number;
}

export interface RevenueGateState {
  verified: boolean;
  provider: RevenueProvider;
  verifiedMonthlyRevenueUsd: number;
  starterCapUsdc: number;
  isSandbox: boolean;
  token?: string;
  error?: string;
  verifiedAt?: number;
}

export interface KycGateState {
  verified: boolean;
  mode: "pollar" | "devnet_solo_kyc";
  country: string;
  idLast4: string;
  token?: string;
  error?: string;
  verifiedAt?: number;
}

export interface VerifyKycInput {
  fullName: string;
  country: string;
  idLast4: string;
  pollarAccessToken?: string;
}

export interface UnderwriteGateTokens {
  domainToken?: string;
  revenueToken?: string;
  kycToken?: string;
  walletSignature?: string;
  signatureTimestamp?: number;
}

export interface UnderwriteActionResult extends ActionResult {
  appliedOnChain?: boolean;
  estimateOnly?: boolean;
  reason?: string;
  score?: number;
  suggestedLimitUsdc?: number;
  starterCapUsdc?: number;
  finalLimitUsdc?: number;
  previousLimitUsdc?: number;
  newLimitUsdc?: number;
  verifiedMonthlyRevenueUsd?: number;
  revenueProvider?: string;
  isSandbox?: boolean;
  failedGate?: string;
  signals?: UnderwriteSignal[];
  rationale?: string;
  scrapedTitle?: string;
  sourceUrl?: string;
}

export type DashboardBusyAction =
  | "mint"
  | "register"
  | "advance"
  | "repay"
  | "underwrite"
  | "verify_domain"
  | "verify_revenue"
  | "verify_kyc"
  | null;

export interface KiteDashboardState {
  diagnostics: EnvDiagnostics;
  programId: PublicKey;
  lenderPoolPda: PublicKey;
  merchantVaultPda: PublicKey | null;
  escrowUsdcAta: PublicKey | null;
  usdcMint: PublicKey | null;
  rpcEndpoint: string;

  // Wallet & Auth state
  solanaPubkey: PublicKey | null;
  solanaConnected: boolean;
  pollarAuthenticated: boolean;
  pollarConfigStatus: "loading" | "ready" | "error";
  pollarDisplayAddress: string | null;
  pollarSolanaPubkey: PublicKey | null;
  activePubkey: PublicKey | null;
  activeAddressSource: "solana" | "pollar" | null;

  // On-chain data
  lenderPool: LenderPoolAccount | null;
  poolLiquidityBase: bigint;
  merchantVault: MerchantVaultAccount | null;
  walletKusdcBase: bigint;
  walletSol: number;
  escrowKusdcBase: bigint;

  // 3-Gate verification state
  domainGate: DomainGateState | null;
  revenueGate: RevenueGateState | null;
  kycGate: KycGateState | null;

  // Loading & errors
  loading: boolean;
  refreshing: boolean;
  fetchError: string | null;
  lastSyncedAt: number | null;
  busyAction: DashboardBusyAction;

  // Activity feed
  activities: ActivityItem[];

  // Actions
  refresh: () => Promise<void>;
  mintKusdc: (recipientAddress?: string, amount?: number) => Promise<ActionResult>;
  registerStore: (input: RegisterStoreInput) => Promise<ActionResult>;
  requestAdvance: (amountUsdc: number) => Promise<ActionResult>;
  repayAdvance: (amountUsdc: number) => Promise<ActionResult>;
  verifyDomain: (
    domain: string,
    mode?: "live" | "sandbox"
  ) => Promise<DomainGateState>;
  verifyRevenue: (
    provider: RevenueProvider,
    apiKey?: string
  ) => Promise<RevenueGateState>;
  verifyKyc: (input: VerifyKycInput) => Promise<KycGateState>;
  underwriteMerchant: (
    url: string,
    applyOnChain?: boolean,
    gateTokens?: UnderwriteGateTokens
  ) => Promise<UnderwriteActionResult>;
  underwriteSite: (
    url: string,
    applyOnChain?: boolean,
    gateTokens?: UnderwriteGateTokens
  ) => Promise<UnderwriteActionResult>;
  openPollarLogin: () => void;
  openPollarRamp: () => void;
  openPollarBalance: () => void;
  logoutPollar: () => void;
  retryPollarConfig: () => void;
  disconnectSolana: () => Promise<void>;
}

export function useKiteDashboard(): KiteDashboardState {
  const { connection } = useConnection();
  const {
    publicKey: solanaPubkey,
    connected: solanaConnected,
    sendTransaction,
    disconnect: disconnectSolana,
  } = useWallet();

  const {
    isAuthenticated: pollarAuthenticated,
    wallet: pollarWallet,
    wallets: pollarWallets,
    configStatus: pollarConfigStatus,
    retryConfig: retryPollarConfig,
    openLoginModal: openPollarLogin,
    openRampModal: openPollarRamp,
    openWalletBalanceModal: openPollarBalance,
    logout: logoutPollar,
  } = usePollar();

  const diagnostics = useMemo(() => getEnvDiagnostics(), []);

  const { programId, lenderPoolPda } = useMemo(() => {
    const pid = getKiteProgramId();
    const [poolPda] = findLenderPoolPda(pid);
    return { programId: pid, lenderPoolPda: poolPda };
  }, []);

  const pollarSolanaPubkey = useMemo<PublicKey | null>(() => {
    if (!pollarAuthenticated) return null;
    const solEntry = pollarWallets.find(
      (w) => w.chain === "SOLANA" && tryParsePublicKey(w.address)
    );
    if (solEntry) return tryParsePublicKey(solEntry.address);
    if (pollarWallet?.chain === "SOLANA") {
      return tryParsePublicKey(pollarWallet.address);
    }
    if (pollarWallet?.address) {
      return tryParsePublicKey(pollarWallet.address);
    }
    return null;
  }, [pollarAuthenticated, pollarWallet, pollarWallets]);

  const pollarDisplayAddress = useMemo<string | null>(() => {
    if (!pollarAuthenticated) return null;
    if (pollarSolanaPubkey) return pollarSolanaPubkey.toBase58();
    return pollarWallet?.address ?? pollarWallets[0]?.address ?? null;
  }, [pollarAuthenticated, pollarSolanaPubkey, pollarWallet, pollarWallets]);

  const activePubkey = solanaPubkey ?? pollarSolanaPubkey ?? null;
  const activeAddressStr = activePubkey?.toBase58() ?? null;
  const activeAddressSource: "solana" | "pollar" | null = solanaPubkey
    ? "solana"
    : pollarSolanaPubkey
      ? "pollar"
      : null;

  const merchantVaultPda = useMemo<PublicKey | null>(() => {
    if (!activePubkey) return null;
    return findMerchantVaultPda(activePubkey, programId)[0];
  }, [activePubkey, programId]);

  const [lenderPool, setLenderPool] = useState<LenderPoolAccount | null>(null);
  const [poolLiquidityBase, setPoolLiquidityBase] = useState<bigint>(0n);
  const [merchantVault, setMerchantVault] =
    useState<MerchantVaultAccount | null>(null);
  const [walletKusdcBase, setWalletKusdcBase] = useState<bigint>(0n);
  const [walletSol, setWalletSol] = useState<number>(0);
  const [escrowKusdcBase, setEscrowKusdcBase] = useState<bigint>(0n);

  const [domainGate, setDomainGate] = useState<DomainGateState | null>(null);
  const [revenueGate, setRevenueGate] = useState<RevenueGateState | null>(null);
  const [kycGate, setKycGate] = useState<KycGateState | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [busyAction, setBusyAction] = useState<DashboardBusyAction>(null);

  const [sessionActivities, setSessionActivities] = useState<ActivityItem[]>(
    []
  );
  const [onChainActivities, setOnChainActivities] = useState<ActivityItem[]>(
    []
  );

  // Clear wallet-bound verification tokens whenever the active wallet changes
  useEffect(() => {
    setDomainGate(null);
    setRevenueGate(null);
    setKycGate(null);
  }, [activeAddressStr]);

  const usdcMint = useMemo<PublicKey | null>(() => {
    const envMint = tryParsePublicKey(diagnostics.kusdcMintEnv);
    if (envMint) return envMint;
    if (lenderPool?.usdcMint) return lenderPool.usdcMint;
    return null;
  }, [diagnostics.kusdcMintEnv, lenderPool]);

  const escrowUsdcAta = useMemo<PublicKey | null>(() => {
    if (!usdcMint || !merchantVaultPda) return null;
    return getMerchantEscrowUsdcAta(usdcMint, merchantVaultPda);
  }, [usdcMint, merchantVaultPda]);

  const pushActivity = useCallback((item: ActivityItem) => {
    setSessionActivities((prev) => [item, ...prev].slice(0, 20));
  }, []);

  const updateActivity = useCallback(
    (id: string, patch: Partial<ActivityItem>) => {
      setSessionActivities((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
      );
    },
    []
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setFetchError(null);
    try {
      const program = getReadonlyKiteProgram(connection, programId);
      const pool = await fetchLenderPool(program);
      setLenderPool(pool);

      const resolvedMint =
        tryParsePublicKey(diagnostics.kusdcMintEnv) ?? pool?.usdcMint ?? null;

      if (resolvedMint) {
        const poolAta = getPoolUsdcAta(resolvedMint, lenderPoolPda);
        const poolBal = await fetchUsdcBalance(connection, poolAta);
        setPoolLiquidityBase(poolBal);
      } else {
        setPoolLiquidityBase(0n);
      }

      if (activePubkey) {
        const [vault, solLamports] = await Promise.all([
          fetchMerchantVault(program, activePubkey),
          connection.getBalance(activePubkey).catch(() => 0),
        ]);

        setMerchantVault(vault);
        setWalletSol(solLamports / LAMPORTS_PER_SOL);

        if (resolvedMint) {
          const walletAta = getWalletUsdcAta(resolvedMint, activePubkey);
          const vaultPda = findMerchantVaultPda(activePubkey, programId)[0];
          const escrowAta = getMerchantEscrowUsdcAta(resolvedMint, vaultPda);

          const [walletBal, escrowBal] = await Promise.all([
            fetchUsdcBalance(connection, walletAta),
            vault
              ? fetchUsdcBalance(connection, escrowAta)
              : Promise.resolve(0n),
          ]);
          setWalletKusdcBase(walletBal);
          setEscrowKusdcBase(escrowBal);
        } else {
          setWalletKusdcBase(0n);
          setEscrowKusdcBase(0n);
        }

        // Fetch recent Devnet signatures for the merchant vault (if exists) or active wallet
        const targetForHistory =
          vault && merchantVaultPda ? merchantVaultPda : activePubkey;
        try {
          const sigs = await connection.getSignaturesForAddress(
            targetForHistory,
            { limit: 8 }
          );
          setOnChainActivities(
            sigs.map((sig) => ({
              id: `chain-${sig.signature}`,
              type: "devnet",
              label: vault ? "Vault Transaction" : "Wallet Transaction",
              subtitle: sig.memo
                ? sig.memo
                : `Slot ${sig.slot.toLocaleString()} · Solana Devnet`,
              signature: sig.signature,
              status: sig.err ? "failed" : "confirmed",
              timestampMs: sig.blockTime ? sig.blockTime * 1000 : Date.now(),
              explorerUrl: getExplorerTxUrl(sig.signature),
              source: "onchain",
            }))
          );
        } catch {
          // Devnet public RPC can occasionally rate-limit getSignaturesForAddress; ignore silently
        }
      } else {
        setMerchantVault(null);
        setWalletKusdcBase(0n);
        setWalletSol(0);
        setEscrowKusdcBase(0n);
        setOnChainActivities([]);
      }

      setLastSyncedAt(Date.now());
    } catch (err) {
      setFetchError(parseProgramError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [
    activePubkey,
    connection,
    diagnostics.kusdcMintEnv,
    lenderPoolPda,
    merchantVaultPda,
    programId,
  ]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const mintKusdc = useCallback(
    async (recipientAddress?: string, amount = 1_000): Promise<ActionResult> => {
      const target = recipientAddress?.trim() || activePubkey?.toBase58();
      if (!target) {
        return {
          ok: false,
          message: "Connect a Solana wallet or sign in with Pollar first.",
        };
      }

      const activityId = `mint-${Date.now()}`;
      setBusyAction("mint");
      pushActivity({
        id: activityId,
        type: "mint",
        label: `Mint ${amount.toLocaleString()} kUSDC`,
        subtitle: `Devnet faucet -> ${target.slice(0, 6)}...${target.slice(-4)}`,
        amountUsdc: amount,
        status: "pending",
        timestampMs: Date.now(),
        source: "session",
      });

      try {
        const response = await fetch("/api/faucet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ recipient: target, amount }),
        });

        const payload = (await response.json()) as {
          signature?: string;
          explorerUrl?: string;
          amount?: number;
          error?: string;
        };

        if (!response.ok || !payload.signature) {
          const message =
            payload.error || "Faucet request failed. Check server .env.local.";
          updateActivity(activityId, {
            status: "failed",
            subtitle: message,
          });
          return { ok: false, message };
        }

        const explorerUrl =
          payload.explorerUrl || getExplorerTxUrl(payload.signature);

        updateActivity(activityId, {
          status: "confirmed",
          signature: payload.signature,
          explorerUrl,
          subtitle: `Minted to ${target.slice(0, 6)}...${target.slice(-4)}`,
        });

        await refresh();
        return {
          ok: true,
          signature: payload.signature,
          explorerUrl,
          message: `Minted ${amount.toLocaleString()} kUSDC on Solana Devnet.`,
        };
      } catch (err) {
        const message = parseProgramError(err);
        updateActivity(activityId, {
          status: "failed",
          subtitle: message,
        });
        return { ok: false, message };
      } finally {
        setBusyAction(null);
      }
    },
    [activePubkey, pushActivity, refresh, updateActivity]
  );

  const registerStore = useCallback(
    async (input: RegisterStoreInput): Promise<ActionResult> => {
      if (!solanaPubkey || !solanaConnected) {
        return {
          ok: false,
          message:
            "Connect a Solana wallet (Phantom or Solflare) to sign MerchantVault registration.",
        };
      }

      const resolvedMint = usdcMint;
      if (!resolvedMint) {
        return {
          ok: false,
          message:
            "kUSDC mint is not configured. Set NEXT_PUBLIC_KUSDC_MINT in app/.env.local.",
        };
      }

      if (!lenderPool) {
        return {
          ok: false,
          message:
            "LenderPool account is not initialized on this Devnet program yet.",
        };
      }

      const payoutPubkey = tryParsePublicKey(input.merchantPollarWallet);
      if (!payoutPubkey) {
        return {
          ok: false,
          message: "Enter a valid Solana payout wallet public key.",
        };
      }

      if (!Number.isFinite(input.creditLimitUsdc) || input.creditLimitUsdc < 0) {
        return {
          ok: false,
          message: "Credit limit must be a valid non-negative number.",
        };
      }

      if (input.repaymentBps < 100 || input.repaymentBps > 5000) {
        return {
          ok: false,
          message: "Repayment split must be between 1% and 50% (100-5000 bps).",
        };
      }

      const activityId = `register-${Date.now()}`;
      setBusyAction("register");
      pushActivity({
        id: activityId,
        type: "register",
        label: "Register MerchantVault",
        subtitle: `Starts at $0 credit limit · ${(input.repaymentBps / 100).toFixed(0)}% auto-repay`,
        amountUsdc: 0,
        status: "pending",
        timestampMs: Date.now(),
        source: "session",
      });

      try {
        const program = getReadonlyKiteProgram(connection, programId);
        const ix = await buildRegisterMerchantIx(program, {
          merchantAuthority: solanaPubkey,
          merchantPollarWallet: payoutPubkey,
          usdcMint: resolvedMint,
          creditLimit: usdcToBaseUnits(input.creditLimitUsdc),
          repaymentBps: input.repaymentBps,
        });

        const latestBlockhash = await connection.getLatestBlockhash("confirmed");
        const tx = new Transaction({
          feePayer: solanaPubkey,
          blockhash: latestBlockhash.blockhash,
          lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
        }).add(ix);

        const signature = await sendTransaction(tx, connection);
        await connection.confirmTransaction(
          {
            signature,
            blockhash: latestBlockhash.blockhash,
            lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
          },
          "confirmed"
        );

        const explorerUrl = getExplorerTxUrl(signature);
        updateActivity(activityId, {
          status: "confirmed",
          signature,
          explorerUrl,
        });

        await refresh();
        return {
          ok: true,
          signature,
          explorerUrl,
          message: "MerchantVault registered on Solana Devnet.",
        };
      } catch (err) {
        const message = parseProgramError(err);
        updateActivity(activityId, {
          status: "failed",
          subtitle: message,
        });
        return { ok: false, message };
      } finally {
        setBusyAction(null);
      }
    },
    [
      connection,
      lenderPool,
      programId,
      pushActivity,
      refresh,
      sendTransaction,
      solanaConnected,
      solanaPubkey,
      updateActivity,
      usdcMint,
    ]
  );

  const requestAdvance = useCallback(
    async (amountUsdc: number): Promise<ActionResult> => {
      if (!solanaPubkey || !solanaConnected) {
        return {
          ok: false,
          message:
            "Connect a Solana wallet (Phantom or Solflare) to request an advance.",
        };
      }

      if (!merchantVault) {
        return {
          ok: false,
          message: "Register your MerchantVault before requesting an advance.",
        };
      }

      if (!usdcMint) {
        return {
          ok: false,
          message:
            "kUSDC mint is not configured. Set NEXT_PUBLIC_KUSDC_MINT in app/.env.local.",
        };
      }

      if (!Number.isFinite(amountUsdc) || amountUsdc <= 0) {
        return {
          ok: false,
          message: "Advance amount must be greater than $0.",
        };
      }

      const activityId = `advance-${Date.now()}`;
      setBusyAction("advance");
      pushActivity({
        id: activityId,
        type: "advance",
        label: `Request $${amountUsdc.toLocaleString()} Advance`,
        subtitle: "Disbursing from LenderPool to Merchant payout wallet",
        amountUsdc,
        status: "pending",
        timestampMs: Date.now(),
        source: "session",
      });

      try {
        const program = getReadonlyKiteProgram(connection, programId);
        const ix = await buildRequestAdvanceIx(program, {
          merchantAuthority: solanaPubkey,
          merchantPollarWallet: merchantVault.merchantPollarWallet,
          usdcMint,
          amount: usdcToBaseUnits(amountUsdc),
        });

        const latestBlockhash = await connection.getLatestBlockhash("confirmed");
        const tx = new Transaction({
          feePayer: solanaPubkey,
          blockhash: latestBlockhash.blockhash,
          lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
        }).add(ix);

        const signature = await sendTransaction(tx, connection);
        await connection.confirmTransaction(
          {
            signature,
            blockhash: latestBlockhash.blockhash,
            lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
          },
          "confirmed"
        );

        const explorerUrl = getExplorerTxUrl(signature);
        updateActivity(activityId, {
          status: "confirmed",
          signature,
          explorerUrl,
          subtitle: `Disbursed $${amountUsdc.toLocaleString()} kUSDC on-chain`,
        });

        await refresh();
        return {
          ok: true,
          signature,
          explorerUrl,
          message: `Advance of $${amountUsdc.toLocaleString()} kUSDC disbursed.`,
        };
      } catch (err) {
        const message = parseProgramError(err);
        updateActivity(activityId, {
          status: "failed",
          subtitle: message,
        });
        return { ok: false, message };
      } finally {
        setBusyAction(null);
      }
    },
    [
      connection,
      merchantVault,
      programId,
      pushActivity,
      refresh,
      sendTransaction,
      solanaConnected,
      solanaPubkey,
      updateActivity,
      usdcMint,
    ]
  );

  const repayAdvance = useCallback(
    async (amountUsdc: number): Promise<ActionResult> => {
      if (!solanaPubkey || !solanaConnected) {
        return {
          ok: false,
          message:
            "Connect a Solana wallet (Phantom or Solflare) to sign direct repayment.",
        };
      }

      if (!merchantVault) {
        return {
          ok: false,
          message: "Register your MerchantVault first.",
        };
      }

      const remainingDebtBase = bnToBigInt(merchantVault.remainingDebt);
      if (remainingDebtBase <= 0n) {
        return {
          ok: false,
          message: "Your MerchantVault has no remaining advance debt to repay.",
        };
      }

      if (!usdcMint) {
        return {
          ok: false,
          message:
            "kUSDC mint is not configured. Set NEXT_PUBLIC_KUSDC_MINT in app/.env.local.",
        };
      }

      if (!Number.isFinite(amountUsdc) || amountUsdc <= 0) {
        return {
          ok: false,
          message: "Repayment amount must be greater than $0.",
        };
      }

      const activityId = `repay-${Date.now()}`;
      setBusyAction("repay");
      pushActivity({
        id: activityId,
        type: "repay",
        label: `Direct Repay $${amountUsdc.toLocaleString()}`,
        subtitle: "Transferring kUSDC directly to LenderPool via repay_advance",
        amountUsdc,
        status: "pending",
        timestampMs: Date.now(),
        source: "session",
      });

      try {
        const program = getReadonlyKiteProgram(connection, programId);
        const ix = await buildRepayAdvanceIx(program, {
          payer: solanaPubkey,
          merchantAuthority: merchantVault.merchantAuthority,
          usdcMint,
          amount: usdcToBaseUnits(amountUsdc),
        });

        const latestBlockhash = await connection.getLatestBlockhash("confirmed");
        const tx = new Transaction({
          feePayer: solanaPubkey,
          blockhash: latestBlockhash.blockhash,
          lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
        }).add(ix);

        const signature = await sendTransaction(tx, connection);
        await connection.confirmTransaction(
          {
            signature,
            blockhash: latestBlockhash.blockhash,
            lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
          },
          "confirmed"
        );

        const explorerUrl = getExplorerTxUrl(signature);
        updateActivity(activityId, {
          status: "confirmed",
          signature,
          explorerUrl,
          subtitle: `Repaid $${amountUsdc.toLocaleString()} kUSDC to LenderPool`,
        });

        await refresh();
        return {
          ok: true,
          signature,
          explorerUrl,
          message: `Direct repayment of $${amountUsdc.toLocaleString()} kUSDC confirmed on Solana Devnet.`,
        };
      } catch (err) {
        const message = parseProgramError(err);
        updateActivity(activityId, {
          status: "failed",
          subtitle: message,
        });
        return { ok: false, message };
      } finally {
        setBusyAction(null);
      }
    },
    [
      connection,
      merchantVault,
      programId,
      pushActivity,
      refresh,
      sendTransaction,
      solanaConnected,
      solanaPubkey,
      updateActivity,
      usdcMint,
    ]
  );

  const verifyDomain = useCallback(
    async (
      domain: string,
      mode: "live" | "sandbox" = "live"
    ): Promise<DomainGateState> => {
      const targetAuthority =
        merchantVault?.merchantAuthority ?? activePubkey ?? null;
      if (!targetAuthority) {
        const fail: DomainGateState = {
          verified: false,
          domain,
          challenge: "",
          isSandbox: mode === "sandbox",
          error: "Connect a Solana wallet or sign in with Pollar first.",
        };
        setDomainGate(fail);
        return fail;
      }

      setBusyAction("verify_domain");
      try {
        const response = await fetch("/api/verify/domain", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            merchantAuthority: targetAuthority.toBase58(),
            domain,
            mode,
          }),
        });

        const payload = (await response.json()) as {
          ok?: boolean;
          verified?: boolean;
          challenge?: string;
          method?: string;
          domain?: string;
          isSandbox?: boolean;
          domainToken?: string;
          instructions?: DomainGateState["instructions"];
          error?: string;
        };

        if (!response.ok || !payload.ok) {
          const fail: DomainGateState = {
            verified: false,
            domain: payload.domain ?? domain,
            challenge: payload.challenge ?? "",
            isSandbox: mode === "sandbox",
            error: payload.error || "Domain ownership verification failed.",
          };
          setDomainGate(fail);
          return fail;
        }

        const nextState: DomainGateState = {
          verified: Boolean(payload.verified && payload.domainToken),
          domain: payload.domain ?? domain,
          challenge: payload.challenge ?? "",
          method: payload.method,
          isSandbox: Boolean(payload.isSandbox),
          token: payload.domainToken,
          instructions: payload.instructions,
          verifiedAt: payload.verified ? Date.now() : undefined,
          error: payload.verified
            ? undefined
            : "Challenge not detected yet via DNS TXT, /.well-known/kite.txt, or <meta> tag.",
        };
        setDomainGate(nextState);
        return nextState;
      } catch (err) {
        const fail: DomainGateState = {
          verified: false,
          domain,
          challenge: "",
          isSandbox: mode === "sandbox",
          error: parseProgramError(err),
        };
        setDomainGate(fail);
        return fail;
      } finally {
        setBusyAction(null);
      }
    },
    [activePubkey, merchantVault]
  );

  const verifyRevenue = useCallback(
    async (
      provider: RevenueProvider,
      apiKey?: string
    ): Promise<RevenueGateState> => {
      const targetAuthority =
        merchantVault?.merchantAuthority ?? activePubkey ?? null;
      if (!targetAuthority) {
        const fail: RevenueGateState = {
          verified: false,
          provider,
          verifiedMonthlyRevenueUsd: 0,
          starterCapUsdc: 0,
          isSandbox: provider === "sandbox",
          error: "Connect a Solana wallet or sign in with Pollar first.",
        };
        setRevenueGate(fail);
        return fail;
      }

      setBusyAction("verify_revenue");
      try {
        const response = await fetch("/api/verify/revenue", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            merchantAuthority: targetAuthority.toBase58(),
            provider,
            apiKey: provider === "sandbox" ? undefined : apiKey,
          }),
        });

        const payload = (await response.json()) as {
          ok?: boolean;
          provider?: RevenueProvider;
          verifiedMonthlyRevenueUsd?: number;
          starterCapUsdc?: number;
          isSandbox?: boolean;
          revenueToken?: string;
          error?: string;
        };

        if (!response.ok || !payload.ok || !payload.revenueToken) {
          const fail: RevenueGateState = {
            verified: false,
            provider,
            verifiedMonthlyRevenueUsd: 0,
            starterCapUsdc: 0,
            isSandbox: provider === "sandbox",
            error: payload.error || "Revenue proof verification failed.",
          };
          setRevenueGate(fail);
          return fail;
        }

        const nextState: RevenueGateState = {
          verified: true,
          provider: payload.provider ?? provider,
          verifiedMonthlyRevenueUsd: payload.verifiedMonthlyRevenueUsd ?? 0,
          starterCapUsdc: payload.starterCapUsdc ?? 1_000,
          isSandbox: Boolean(payload.isSandbox),
          token: payload.revenueToken,
          verifiedAt: Date.now(),
        };
        setRevenueGate(nextState);
        return nextState;
      } catch (err) {
        const fail: RevenueGateState = {
          verified: false,
          provider,
          verifiedMonthlyRevenueUsd: 0,
          starterCapUsdc: 0,
          isSandbox: provider === "sandbox",
          error: parseProgramError(err),
        };
        setRevenueGate(fail);
        return fail;
      } finally {
        setBusyAction(null);
      }
    },
    [activePubkey, merchantVault]
  );

  const verifyKyc = useCallback(
    async (input: VerifyKycInput): Promise<KycGateState> => {
      const targetAuthority =
        merchantVault?.merchantAuthority ?? activePubkey ?? null;
      if (!targetAuthority) {
        const fail: KycGateState = {
          verified: false,
          mode: "devnet_solo_kyc",
          country: input.country,
          idLast4: input.idLast4,
          error: "Connect a Solana wallet or sign in with Pollar first.",
        };
        setKycGate(fail);
        return fail;
      }

      setBusyAction("verify_kyc");
      try {
        const response = await fetch("/api/verify/kyc", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            merchantAuthority: targetAuthority.toBase58(),
            fullName: input.fullName,
            country: input.country,
            idLast4: input.idLast4,
            pollarAccessToken: input.pollarAccessToken,
          }),
        });

        const payload = (await response.json()) as {
          ok?: boolean;
          mode?: "pollar" | "devnet_solo_kyc";
          kycToken?: string;
          error?: string;
        };

        if (!response.ok || !payload.ok || !payload.kycToken) {
          const fail: KycGateState = {
            verified: false,
            mode: "devnet_solo_kyc",
            country: input.country,
            idLast4: input.idLast4,
            error: payload.error || "Personal KYC verification failed.",
          };
          setKycGate(fail);
          return fail;
        }

        const nextState: KycGateState = {
          verified: true,
          mode: payload.mode ?? "devnet_solo_kyc",
          country: input.country.trim(),
          idLast4: input.idLast4.trim().toUpperCase(),
          token: payload.kycToken,
          verifiedAt: Date.now(),
        };
        setKycGate(nextState);
        return nextState;
      } catch (err) {
        const fail: KycGateState = {
          verified: false,
          mode: "devnet_solo_kyc",
          country: input.country,
          idLast4: input.idLast4,
          error: parseProgramError(err),
        };
        setKycGate(fail);
        return fail;
      } finally {
        setBusyAction(null);
      }
    },
    [activePubkey, merchantVault]
  );

  const underwriteMerchant = useCallback(
    async (
      url: string,
      applyOnChain = false,
      gateTokens?: UnderwriteGateTokens
    ): Promise<UnderwriteActionResult> => {
      const targetAuthority =
        merchantVault?.merchantAuthority ?? activePubkey ?? null;
      if (!targetAuthority) {
        return {
          ok: false,
          message: "Connect a Solana wallet or sign in with Pollar first.",
        };
      }

      const trimmedUrl = url.trim();
      if (!trimmedUrl) {
        return {
          ok: false,
          message: "Enter a startup website or pricing URL to analyze.",
        };
      }

      const resolvedDomainToken = gateTokens?.domainToken ?? domainGate?.token;
      const resolvedRevenueToken =
        gateTokens?.revenueToken ?? revenueGate?.token;
      const resolvedKycToken = gateTokens?.kycToken ?? kycGate?.token;

      setBusyAction("underwrite");
      try {
        const response = await fetch("/api/underwrite", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            merchantAuthority: targetAuthority.toBase58(),
            url: trimmedUrl,
            applyOnChain,
            ...(applyOnChain
              ? {
                  domainToken: resolvedDomainToken,
                  revenueToken: resolvedRevenueToken,
                  kycToken: resolvedKycToken,
                  walletSignature: gateTokens?.walletSignature,
                  signatureTimestamp: gateTokens?.signatureTimestamp,
                }
              : {}),
          }),
        });

        const payload = (await response.json()) as {
          appliedOnChain?: boolean;
          estimateOnly?: boolean;
          reason?: string;
          signature?: string;
          explorerUrl?: string;
          previousLimitUsdc?: number;
          newLimitUsdc?: number;
          finalLimitUsdc?: number;
          suggestedLimitUsdc?: number;
          starterCapUsdc?: number;
          verifiedMonthlyRevenueUsd?: number;
          revenueProvider?: string;
          isSandbox?: boolean;
          failedGate?: string;
          score?: number;
          signals?: UnderwriteSignal[];
          rationale?: string;
          scrapedTitle?: string;
          sourceUrl?: string;
          error?: string;
        };

        if (!response.ok) {
          return {
            ok: false,
            failedGate: payload.failedGate,
            message:
              payload.error ||
              "Underwriting request failed. Check server configuration.",
          };
        }

        const suggestedLimit = payload.suggestedLimitUsdc ?? 0;
        const appliedLimit =
          payload.finalLimitUsdc ?? payload.newLimitUsdc ?? suggestedLimit;

        if (payload.appliedOnChain && payload.signature) {
          const explorerUrl =
            payload.explorerUrl || getExplorerTxUrl(payload.signature);
          const prevLabel =
            payload.previousLimitUsdc !== undefined
              ? `$${payload.previousLimitUsdc.toLocaleString()}`
              : "Previous";
          const nextLabel = `$${appliedLimit.toLocaleString()}`;

          pushActivity({
            id: `underwrite-${Date.now()}`,
            type: "underwrite",
            label: `Verified Underwrite · Score ${payload.score ?? 0}/100`,
            subtitle: `update_credit_limit ${prevLabel} -> ${nextLabel} kUSDC`,
            signature: payload.signature,
            amountUsdc: appliedLimit,
            status: "confirmed",
            timestampMs: Date.now(),
            explorerUrl,
            source: "session",
          });

          await refresh();

          return {
            ok: true,
            appliedOnChain: true,
            estimateOnly: false,
            signature: payload.signature,
            explorerUrl,
            previousLimitUsdc: payload.previousLimitUsdc,
            newLimitUsdc: appliedLimit,
            finalLimitUsdc: appliedLimit,
            suggestedLimitUsdc: suggestedLimit,
            starterCapUsdc: payload.starterCapUsdc,
            verifiedMonthlyRevenueUsd: payload.verifiedMonthlyRevenueUsd,
            revenueProvider: payload.revenueProvider,
            isSandbox: payload.isSandbox,
            score: payload.score,
            signals: payload.signals,
            rationale: payload.rationale,
            scrapedTitle: payload.scrapedTitle,
            sourceUrl: payload.sourceUrl ?? trimmedUrl,
            message: `Verified credit limit updated on Solana Devnet to $${appliedLimit.toLocaleString()} kUSDC.`,
          };
        }

        return {
          ok: true,
          appliedOnChain: false,
          estimateOnly: payload.estimateOnly ?? true,
          reason: payload.reason,
          suggestedLimitUsdc: suggestedLimit,
          starterCapUsdc: payload.starterCapUsdc,
          score: payload.score,
          signals: payload.signals,
          rationale: payload.rationale,
          scrapedTitle: payload.scrapedTitle,
          sourceUrl: payload.sourceUrl ?? trimmedUrl,
          message:
            payload.reason ||
            `Estimate Only: scored ${payload.score ?? 0}/100. Suggested limit: $${suggestedLimit.toLocaleString()} kUSDC.`,
        };
      } catch (err) {
        return {
          ok: false,
          message: parseProgramError(err),
        };
      } finally {
        setBusyAction(null);
      }
    },
    [
      activePubkey,
      domainGate?.token,
      kycGate?.token,
      merchantVault,
      pushActivity,
      refresh,
      revenueGate?.token,
    ]
  );

  // Merge session + on-chain activities, deduplicating by signature
  const activities = useMemo<ActivityItem[]>(() => {
    const seen = new Set<string>();
    const merged: ActivityItem[] = [];

    for (const item of sessionActivities) {
      if (item.signature) seen.add(item.signature);
      merged.push(item);
    }

    for (const item of onChainActivities) {
      if (item.signature && seen.has(item.signature)) continue;
      merged.push(item);
    }

    return merged.sort((a, b) => b.timestampMs - a.timestampMs);
  }, [onChainActivities, sessionActivities]);

  return {
    diagnostics,
    programId,
    lenderPoolPda,
    merchantVaultPda,
    escrowUsdcAta,
    usdcMint,
    rpcEndpoint: connection.rpcEndpoint,

    solanaPubkey,
    solanaConnected,
    pollarAuthenticated,
    pollarConfigStatus,
    pollarDisplayAddress,
    pollarSolanaPubkey,
    activePubkey,
    activeAddressSource,

    lenderPool,
    poolLiquidityBase,
    merchantVault,
    walletKusdcBase,
    walletSol,
    escrowKusdcBase,

    domainGate,
    revenueGate,
    kycGate,

    loading,
    refreshing,
    fetchError,
    lastSyncedAt,
    busyAction,

    activities,

    refresh,
    mintKusdc,
    registerStore,
    requestAdvance,
    repayAdvance,
    verifyDomain,
    verifyRevenue,
    verifyKyc,
    underwriteMerchant,
    underwriteSite: underwriteMerchant,
    openPollarLogin,
    openPollarRamp,
    openPollarBalance,
    logoutPollar,
    retryPollarConfig,
    disconnectSolana,
  };
}
