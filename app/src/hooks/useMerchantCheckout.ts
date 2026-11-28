"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePollar } from "@pollar/react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { createAssociatedTokenAccountIdempotentInstruction } from "@solana/spl-token";
import {
  LAMPORTS_PER_SOL,
  PublicKey,
  Transaction,
} from "@solana/web3.js";
import {
  baseUnitsToUsdc,
  buildPayCheckoutIx,
  computeRevenueSplit,
  fetchLenderPool,
  fetchMerchantVault,
  fetchMerchantVaultByPda,
  fetchUsdcBalance,
  findLenderPoolPda,
  findMerchantVaultPda,
  getKiteProgramId,
  getMerchantEscrowUsdcAta,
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
  usdcNumberToBigInt,
  type EnvDiagnostics,
} from "@/lib/format";

export type CheckoutBusyAction =
  | "faucet"
  | "pay-wallet"
  | "pay-pollar-transfer"
  | "pay-pollar-settle"
  | "settle-escrow"
  | null;

export interface CheckoutTxLink {
  label: string;
  signature: string;
  explorerUrl: string;
}

export interface CheckoutReceipt {
  id: string;
  path: "wallet" | "pollar" | "settle";
  status: "success" | "partial" | "error";
  title: string;
  message: string;
  grossUsdc?: number;
  merchantShareUsdc?: number;
  lenderShareUsdc?: number;
  remainingDebtAfterUsdc?: number;
  txLinks: CheckoutTxLink[];
  timestampMs: number;
}

export interface FaucetFeedback {
  ok: boolean;
  message: string;
  signature?: string;
  explorerUrl?: string;
}

export interface SettleApiResponse {
  signature?: string;
  explorerUrl?: string;
  settledUsdc?: number;
  lenderShareUsdc?: number;
  merchantShareUsdc?: number;
  remainingDebtUsdc?: number;
  error?: string;
}

export interface MerchantCheckoutState {
  diagnostics: EnvDiagnostics;
  programId: PublicKey;
  lenderPoolPda: PublicKey;
  rpcEndpoint: string;

  // Resolved merchant & vault
  merchantParamValid: boolean;
  resolvedBy: "authority" | "pda" | null;
  merchantAuthority: PublicKey | null;
  merchantVaultPda: PublicKey | null;
  escrowUsdcAta: PublicKey | null;
  usdcMint: PublicKey | null;
  lenderPool: LenderPoolAccount | null;
  merchantVault: MerchantVaultAccount | null;
  escrowBalanceBase: bigint;

  // Customer wallets (Path A + Path B)
  solanaPubkey: PublicKey | null;
  solanaConnected: boolean;
  solanaKusdcBase: bigint;
  solanaSol: number;
  pollarAuthenticated: boolean;
  pollarVerified: boolean;
  pollarConfigStatus: "loading" | "ready" | "error";
  pollarSolanaPubkey: PublicKey | null;
  pollarDisplayAddress: string | null;
  pollarKusdcBase: bigint;

  // Sync & action state
  loading: boolean;
  refreshing: boolean;
  fetchError: string | null;
  lastSyncedAt: number | null;
  busyAction: CheckoutBusyAction;
  lastReceipt: CheckoutReceipt | null;

  // Actions
  refresh: () => Promise<void>;
  mintCustomerKusdc: (
    recipientAddress: string,
    amount?: number
  ) => Promise<FaucetFeedback>;
  payWithWalletAdapter: (amountUsdc: number) => Promise<CheckoutReceipt>;
  payWithPollar: (amountUsdc: number) => Promise<CheckoutReceipt>;
  settlePendingEscrow: () => Promise<CheckoutReceipt>;
  openPollarLogin: () => void;
  openPollarCosign: () => void;
  logoutPollar: () => void;
  retryPollarConfig: () => void;
  disconnectSolana: () => Promise<void>;
  clearReceipt: () => void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function useMerchantCheckout(
  merchantParam: string
): MerchantCheckoutState {
  const { connection } = useConnection();
  const {
    publicKey: solanaPubkey,
    connected: solanaConnected,
    sendTransaction,
    disconnect: disconnectSolana,
  } = useWallet();

  const {
    isAuthenticated: pollarAuthenticated,
    verified: pollarVerified,
    wallet: pollarWallet,
    wallets: pollarWallets,
    configStatus: pollarConfigStatus,
    retryConfig: retryPollarConfig,
    openLoginModal: openPollarLogin,
    openCosignModal: openPollarCosign,
    logout: logoutPollar,
    sendPayment: pollarSendPayment,
  } = usePollar();

  const diagnostics = useMemo(() => getEnvDiagnostics(), []);

  const { programId, lenderPoolPda } = useMemo(() => {
    const pid = getKiteProgramId();
    const [poolPda] = findLenderPoolPda(pid);
    return { programId: pid, lenderPoolPda: poolPda };
  }, []);

  const parsedMerchantParam = useMemo(
    () => tryParsePublicKey(merchantParam),
    [merchantParam]
  );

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

  const [resolvedBy, setResolvedBy] = useState<"authority" | "pda" | null>(
    null
  );
  const [lenderPool, setLenderPool] = useState<LenderPoolAccount | null>(null);
  const [merchantVault, setMerchantVault] =
    useState<MerchantVaultAccount | null>(null);
  const [escrowBalanceBase, setEscrowBalanceBase] = useState<bigint>(0n);
  const [solanaKusdcBase, setSolanaKusdcBase] = useState<bigint>(0n);
  const [solanaSol, setSolanaSol] = useState<number>(0);
  const [pollarKusdcBase, setPollarKusdcBase] = useState<bigint>(0n);

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [busyAction, setBusyAction] = useState<CheckoutBusyAction>(null);
  const [lastReceipt, setLastReceipt] = useState<CheckoutReceipt | null>(null);

  const merchantAuthority = useMemo<PublicKey | null>(() => {
    if (merchantVault) return merchantVault.merchantAuthority;
    return parsedMerchantParam;
  }, [merchantVault, parsedMerchantParam]);

  const merchantVaultPda = useMemo<PublicKey | null>(() => {
    if (merchantVault) {
      return findMerchantVaultPda(
        merchantVault.merchantAuthority,
        programId
      )[0];
    }
    if (!parsedMerchantParam) return null;
    return findMerchantVaultPda(parsedMerchantParam, programId)[0];
  }, [merchantVault, parsedMerchantParam, programId]);

  const usdcMint = useMemo<PublicKey | null>(() => {
    if (lenderPool?.usdcMint) return lenderPool.usdcMint;
    return tryParsePublicKey(diagnostics.kusdcMintEnv);
  }, [diagnostics.kusdcMintEnv, lenderPool]);

  const escrowUsdcAta = useMemo<PublicKey | null>(() => {
    if (!usdcMint || !merchantVaultPda) return null;
    return getMerchantEscrowUsdcAta(usdcMint, merchantVaultPda);
  }, [usdcMint, merchantVaultPda]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setFetchError(null);

    try {
      const program = getReadonlyKiteProgram(connection, programId);
      const pool = await fetchLenderPool(program);
      setLenderPool(pool);

      const resolvedMint =
        pool?.usdcMint ?? tryParsePublicKey(diagnostics.kusdcMintEnv) ?? null;

      let vault: MerchantVaultAccount | null = null;
      let howResolved: "authority" | "pda" | null = null;

      if (parsedMerchantParam) {
        vault = await fetchMerchantVault(program, parsedMerchantParam);
        if (vault) {
          howResolved = "authority";
        } else {
          vault = await fetchMerchantVaultByPda(program, parsedMerchantParam);
          if (vault) {
            howResolved = "pda";
          }
        }
      }

      setMerchantVault(vault);
      setResolvedBy(howResolved);

      const vaultPda = vault
        ? findMerchantVaultPda(vault.merchantAuthority, programId)[0]
        : null;

      const balancePromises: [
        Promise<bigint>,
        Promise<bigint>,
        Promise<number>,
        Promise<bigint>,
      ] = [
        vaultPda && resolvedMint
          ? fetchUsdcBalance(
              connection,
              getMerchantEscrowUsdcAta(resolvedMint, vaultPda)
            )
          : Promise.resolve(0n),
        solanaPubkey && resolvedMint
          ? fetchUsdcBalance(
              connection,
              getWalletUsdcAta(resolvedMint, solanaPubkey)
            )
          : Promise.resolve(0n),
        solanaPubkey
          ? connection.getBalance(solanaPubkey).catch(() => 0)
          : Promise.resolve(0),
        pollarSolanaPubkey && resolvedMint
          ? fetchUsdcBalance(
              connection,
              getWalletUsdcAta(resolvedMint, pollarSolanaPubkey)
            )
          : Promise.resolve(0n),
      ];

      const [escrowBal, solUsdcBal, solLamports, pollarUsdcBal] =
        await Promise.all(balancePromises);

      setEscrowBalanceBase(escrowBal);
      setSolanaKusdcBase(solUsdcBal);
      setSolanaSol(solLamports / LAMPORTS_PER_SOL);
      setPollarKusdcBase(pollarUsdcBal);
      setLastSyncedAt(Date.now());
    } catch (err) {
      setFetchError(parseProgramError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [
    connection,
    diagnostics.kusdcMintEnv,
    parsedMerchantParam,
    pollarSolanaPubkey,
    programId,
    solanaPubkey,
  ]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const callSettleEndpoint = useCallback(
    async (
      authorityBase58: string,
      retries = 1
    ): Promise<{ ok: boolean; payload: SettleApiResponse }> => {
      let lastPayload: SettleApiResponse = {};

      for (let attempt = 0; attempt < retries; attempt++) {
        const res = await fetch("/api/settle", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ merchantAuthority: authorityBase58 }),
        });
        const payload = (await res.json()) as SettleApiResponse;
        lastPayload = payload;

        if (res.ok && payload.signature) {
          return { ok: true, payload };
        }

        const isPropagationLag =
          res.status === 400 &&
          typeof payload.error === "string" &&
          /no pending|no usdc balance|nothing to settle/i.test(payload.error);

        if (isPropagationLag && attempt < retries - 1) {
          await sleep(1400);
          continue;
        }

        return { ok: false, payload };
      }

      return { ok: false, payload: lastPayload };
    },
    []
  );

  const mintCustomerKusdc = useCallback(
    async (
      recipientAddress: string,
      amount = 1_000
    ): Promise<FaucetFeedback> => {
      if (!recipientAddress) {
        return {
          ok: false,
          message: "Connect a Solana wallet or sign in with Pollar first.",
        };
      }

      setBusyAction("faucet");
      try {
        const response = await fetch("/api/faucet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ recipient: recipientAddress, amount }),
        });

        const payload = (await response.json()) as {
          signature?: string;
          explorerUrl?: string;
          error?: string;
        };

        if (!response.ok || !payload.signature) {
          return {
            ok: false,
            message:
              payload.error ||
              "Devnet faucet request failed. Check server .env.local.",
          };
        }

        await refresh();
        return {
          ok: true,
          signature: payload.signature,
          explorerUrl:
            payload.explorerUrl || getExplorerTxUrl(payload.signature),
          message: `Minted ${amount.toLocaleString()} kUSDC to your wallet.`,
        };
      } catch (err) {
        return { ok: false, message: parseProgramError(err) };
      } finally {
        setBusyAction(null);
      }
    },
    [refresh]
  );

  const payWithWalletAdapter = useCallback(
    async (amountUsdc: number): Promise<CheckoutReceipt> => {
      const makeError = (message: string): CheckoutReceipt => {
        const receipt: CheckoutReceipt = {
          id: `wallet-err-${Date.now()}`,
          path: "wallet",
          status: "error",
          title: "Direct Wallet Payment Failed",
          message,
          txLinks: [],
          timestampMs: Date.now(),
        };
        setLastReceipt(receipt);
        return receipt;
      };

      if (!solanaPubkey || !solanaConnected) {
        return makeError("Connect Phantom or Solflare to pay directly.");
      }
      if (!merchantVault || !usdcMint) {
        return makeError("MerchantVault or kUSDC mint is not available.");
      }
      if (!merchantVault.isActive) {
        return makeError("This MerchantVault is currently inactive.");
      }
      if (!Number.isFinite(amountUsdc) || amountUsdc <= 0) {
        return makeError("Enter a valid checkout amount greater than $0.");
      }

      const amountBase = usdcNumberToBigInt(amountUsdc);
      if (solanaKusdcBase < amountBase) {
        return makeError(
          "Insufficient kUSDC balance. Use the 1-click Mint 1,000 kUSDC faucet above."
        );
      }

      const prevDebtBase = bnToBigInt(merchantVault.remainingDebt);
      const { lenderShare, merchantShare } = computeRevenueSplit(
        amountBase,
        prevDebtBase,
        merchantVault.repaymentBps
      );

      setBusyAction("pay-wallet");
      try {
        const program = getReadonlyKiteProgram(connection, programId);
        const merchantPollarUsdcAta = getWalletUsdcAta(
          usdcMint,
          merchantVault.merchantPollarWallet,
          true
        );

        const latestBlockhash = await connection.getLatestBlockhash("confirmed");
        const tx = new Transaction({
          feePayer: solanaPubkey,
          blockhash: latestBlockhash.blockhash,
          lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
        });

        const merchantAtaInfo = await connection.getAccountInfo(
          merchantPollarUsdcAta,
          "confirmed"
        );
        if (!merchantAtaInfo) {
          tx.add(
            createAssociatedTokenAccountIdempotentInstruction(
              solanaPubkey,
              merchantPollarUsdcAta,
              merchantVault.merchantPollarWallet,
              usdcMint
            )
          );
        }

        const payIx = await buildPayCheckoutIx(program, {
          payer: solanaPubkey,
          merchantAuthority: merchantVault.merchantAuthority,
          merchantPollarWallet: merchantVault.merchantPollarWallet,
          usdcMint,
          amount: usdcToBaseUnits(amountUsdc),
          merchantPollarUsdcAta,
        });

        tx.add(payIx);

        const signature = await sendTransaction(tx, connection);
        await connection.confirmTransaction(
          {
            signature,
            blockhash: latestBlockhash.blockhash,
            lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
          },
          "confirmed"
        );

        await refresh();

        const remainingAfterBase =
          prevDebtBase > lenderShare ? prevDebtBase - lenderShare : 0n;

        const receipt: CheckoutReceipt = {
          id: `wallet-ok-${Date.now()}`,
          path: "wallet",
          status: "success",
          title: "Atomic Checkout Confirmed",
          message:
            "Single-transaction pay_checkout split settled directly on Solana Devnet.",
          grossUsdc: amountUsdc,
          merchantShareUsdc: baseUnitsToUsdc(merchantShare),
          lenderShareUsdc: baseUnitsToUsdc(lenderShare),
          remainingDebtAfterUsdc: baseUnitsToUsdc(remainingAfterBase),
          txLinks: [
            {
              label: "pay_checkout tx",
              signature,
              explorerUrl: getExplorerTxUrl(signature),
            },
          ],
          timestampMs: Date.now(),
        };
        setLastReceipt(receipt);
        return receipt;
      } catch (err) {
        return makeError(parseProgramError(err));
      } finally {
        setBusyAction(null);
      }
    },
    [
      connection,
      merchantVault,
      programId,
      refresh,
      sendTransaction,
      solanaConnected,
      solanaKusdcBase,
      solanaPubkey,
      usdcMint,
    ]
  );

  const payWithPollar = useCallback(
    async (amountUsdc: number): Promise<CheckoutReceipt> => {
      const makeError = (
        message: string,
        txLinks: CheckoutTxLink[] = [],
        status: "error" | "partial" = "error",
        title = "Pollar Checkout Failed"
      ): CheckoutReceipt => {
        const receipt: CheckoutReceipt = {
          id: `pollar-${status}-${Date.now()}`,
          path: "pollar",
          status,
          title,
          message,
          txLinks,
          timestampMs: Date.now(),
        };
        setLastReceipt(receipt);
        return receipt;
      };

      if (!pollarAuthenticated || !pollarSolanaPubkey) {
        return makeError(
          "Sign in with Pollar (Email or Google) to pay via embedded Solana wallet."
        );
      }
      if (!merchantVault || !usdcMint || !escrowUsdcAta) {
        return makeError("MerchantVault escrow account is not available.");
      }
      if (!merchantVault.isActive) {
        return makeError("This MerchantVault is currently inactive.");
      }
      if (!Number.isFinite(amountUsdc) || amountUsdc <= 0) {
        return makeError("Enter a valid checkout amount greater than $0.");
      }

      const amountBase = usdcNumberToBigInt(amountUsdc);
      if (pollarKusdcBase < amountBase) {
        return makeError(
          "Insufficient kUSDC in your Pollar wallet. Click Mint 1,000 kUSDC above."
        );
      }

      setBusyAction("pay-pollar-transfer");
      try {
        const outcome = await pollarSendPayment({
          chain: "SOLANA",
          destination: escrowUsdcAta.toBase58(),
          amount: amountBase.toString(),
          mint: usdcMint.toBase58(),
        });

        if (outcome.status === "cosign_pending") {
          openPollarCosign();
          return makeError(
            "Approve the co-sign request in your Pollar prompt, then click Settle Pending Escrow once confirmed.",
            [],
            "partial",
            "Awaiting Pollar Approval"
          );
        }

        if (outcome.status === "error") {
          const reason =
            outcome.message ||
            outcome.details ||
            outcome.code ||
            "Pollar payment could not be completed.";
          return makeError(reason);
        }

        const transferSig = outcome.hash;
        const transferLink: CheckoutTxLink = {
          label: "Pollar -> Escrow transfer",
          signature: transferSig,
          explorerUrl: getExplorerTxUrl(transferSig),
        };

        // Step 2: Invoke permissionless settle_split relayer crank
        setBusyAction("pay-pollar-settle");
        const settleRes = await callSettleEndpoint(
          merchantVault.merchantAuthority.toBase58(),
          4
        );

        await refresh();

        const lenderPct = Math.round(merchantVault.repaymentBps / 100);
        const merchantPct = 100 - lenderPct;

        if (!settleRes.ok || !settleRes.payload.signature) {
          return makeError(
            `Payment reached MerchantVault escrow, but auto-settlement returned: ${
              settleRes.payload.error || "Unknown relayer error"
            }. Click "Settle Pending Escrow" to complete the ${merchantPct}/${lenderPct} split.`,
            [transferLink],
            "partial",
            "Payment in Escrow — Ready to Settle"
          );
        }

        const settleSig = settleRes.payload.signature;
        const receipt: CheckoutReceipt = {
          id: `pollar-ok-${Date.now()}`,
          path: "pollar",
          status: "success",
          title: `Pollar Payment & ${merchantPct}/${lenderPct} Split Settled`,
          message:
            "Funds transferred to MerchantVault escrow via Pollar and split on-chain via settle_split.",
          grossUsdc: settleRes.payload.settledUsdc ?? amountUsdc,
          merchantShareUsdc: settleRes.payload.merchantShareUsdc,
          lenderShareUsdc: settleRes.payload.lenderShareUsdc,
          remainingDebtAfterUsdc: settleRes.payload.remainingDebtUsdc,
          txLinks: [
            transferLink,
            {
              label: "settle_split crank",
              signature: settleSig,
              explorerUrl:
                settleRes.payload.explorerUrl || getExplorerTxUrl(settleSig),
            },
          ],
          timestampMs: Date.now(),
        };
        setLastReceipt(receipt);
        return receipt;
      } catch (err) {
        return makeError(parseProgramError(err));
      } finally {
        setBusyAction(null);
      }
    },
    [
      callSettleEndpoint,
      escrowUsdcAta,
      merchantVault,
      openPollarCosign,
      pollarAuthenticated,
      pollarKusdcBase,
      pollarSendPayment,
      pollarSolanaPubkey,
      refresh,
      usdcMint,
    ]
  );

  const settlePendingEscrow = useCallback(async (): Promise<CheckoutReceipt> => {
    const makeError = (message: string): CheckoutReceipt => {
      const receipt: CheckoutReceipt = {
        id: `settle-err-${Date.now()}`,
        path: "settle",
        status: "error",
        title: "Escrow Settlement Failed",
        message,
        txLinks: [],
        timestampMs: Date.now(),
      };
      setLastReceipt(receipt);
      return receipt;
    };

    if (!merchantVault) {
      return makeError("MerchantVault is not available.");
    }

    setBusyAction("settle-escrow");
    try {
      const settleRes = await callSettleEndpoint(
        merchantVault.merchantAuthority.toBase58(),
        2
      );

      if (!settleRes.ok || !settleRes.payload.signature) {
        return makeError(
          settleRes.payload.error || "Failed to settle pending escrow balance."
        );
      }

      await refresh();

      const settleSig = settleRes.payload.signature;
      const receipt: CheckoutReceipt = {
        id: `settle-ok-${Date.now()}`,
        path: "settle",
        status: "success",
        title: "Pending Escrow Settled",
        message:
          "Permissionless settle_split crank distributed escrow kUSDC across merchant and pool.",
        grossUsdc: settleRes.payload.settledUsdc,
        merchantShareUsdc: settleRes.payload.merchantShareUsdc,
        lenderShareUsdc: settleRes.payload.lenderShareUsdc,
        remainingDebtAfterUsdc: settleRes.payload.remainingDebtUsdc,
        txLinks: [
          {
            label: "settle_split crank",
            signature: settleSig,
            explorerUrl:
              settleRes.payload.explorerUrl || getExplorerTxUrl(settleSig),
          },
        ],
        timestampMs: Date.now(),
      };
      setLastReceipt(receipt);
      return receipt;
    } catch (err) {
      return makeError(parseProgramError(err));
    } finally {
      setBusyAction(null);
    }
  }, [callSettleEndpoint, merchantVault, refresh]);

  const clearReceipt = useCallback(() => setLastReceipt(null), []);

  return {
    diagnostics,
    programId,
    lenderPoolPda,
    rpcEndpoint: connection.rpcEndpoint,

    merchantParamValid: Boolean(parsedMerchantParam),
    resolvedBy,
    merchantAuthority,
    merchantVaultPda,
    escrowUsdcAta,
    usdcMint,
    lenderPool,
    merchantVault,
    escrowBalanceBase,

    solanaPubkey,
    solanaConnected,
    solanaKusdcBase,
    solanaSol,
    pollarAuthenticated,
    pollarVerified,
    pollarConfigStatus,
    pollarSolanaPubkey,
    pollarDisplayAddress,
    pollarKusdcBase,

    loading,
    refreshing,
    fetchError,
    lastSyncedAt,
    busyAction,
    lastReceipt,

    refresh,
    mintCustomerKusdc,
    payWithWalletAdapter,
    payWithPollar,
    settlePendingEscrow,
    openPollarLogin,
    openPollarCosign,
    logoutPollar,
    retryPollarConfig,
    disconnectSolana,
    clearReceipt,
  };
}
