import { BN } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import {
  DEFAULT_KITE_PROGRAM_ID,
  KUSDC_DECIMALS,
  baseUnitsToUsdc,
} from "@/lib/kite-program";

export function formatUsdc(
  value: number,
  options?: { decimals?: number; showSymbol?: boolean; compact?: boolean }
): string {
  const decimals = options?.decimals ?? 2;
  const showSymbol = options?.showSymbol ?? true;
  const safe = Number.isFinite(value) ? value : 0;

  if (options?.compact && Math.abs(safe) >= 1_000_000) {
    const formatted = new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 2,
    }).format(safe);
    return showSymbol ? `$${formatted}` : formatted;
  }

  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);

  return showSymbol ? `$${formatted}` : formatted;
}

export function formatUsdcFromBase(
  amount: BN | bigint | number,
  options?: { decimals?: number; showSymbol?: boolean; compact?: boolean }
): string {
  return formatUsdc(baseUnitsToUsdc(amount), options);
}

export function bnToBigInt(value: BN | bigint | number | null | undefined): bigint {
  if (value === null || value === undefined) return 0n;
  if (typeof value === "bigint") return value;
  if (typeof value === "number") return BigInt(Math.trunc(value));
  return BigInt(value.toString());
}

export function usdcNumberToBigInt(amount: number): bigint {
  if (!Number.isFinite(amount) || amount <= 0) return 0n;
  return BigInt(Math.round(amount * 10 ** KUSDC_DECIMALS));
}

export function shortenAddress(address: string, chars = 4): string {
  if (!address) return "";
  if (address.length <= chars * 2 + 3) return address;
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}

export function tryParsePublicKey(
  value: string | null | undefined
): PublicKey | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  try {
    return new PublicKey(trimmed);
  } catch {
    return null;
  }
}

export function getExplorerTxUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
}

export function getExplorerAccountUrl(address: string): string {
  return `https://explorer.solana.com/address/${address}?cluster=devnet`;
}

export function formatRelativeTime(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 10) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

const ANCHOR_ERROR_MAP: Record<number, string> = {
  6000: "Amount must be greater than zero.",
  6001: "Repayment split must be between 1% (100 bps) and 50% (5000 bps).",
  6002: "Merchant vault is currently inactive.",
  6003: "An active advance already exists. Repay remaining debt before drawing again.",
  6004: "Requested advance exceeds your approved credit limit.",
  6005: "Lender pool currently has insufficient kUSDC liquidity for this advance.",
  6006: "Escrow account has no kUSDC balance to settle.",
  6007: "On-chain arithmetic overflow detected.",
  6008: "No active advance debt to repay.",
};

export function parseProgramError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);

  if (/user rejected/i.test(raw) || /rejected the request/i.test(raw)) {
    return "Transaction signature was cancelled in your wallet.";
  }

  if (/0x0\b/.test(raw) && /already in use/i.test(raw)) {
    return "A MerchantVault is already registered for this wallet.";
  }

  if (/attempt to debit an account but found no record of a prior credit/i.test(raw)) {
    return "Insufficient Devnet SOL for transaction fees. Fund your wallet with Devnet SOL first.";
  }

  const hexMatch = raw.match(/custom program error:\s*0x([0-9a-fA-F]+)/i);
  if (hexMatch) {
    const code = parseInt(hexMatch[1], 16);
    if (ANCHOR_ERROR_MAP[code]) {
      return ANCHOR_ERROR_MAP[code];
    }
  }

  const decMatch = raw.match(/Error Number:\s*(\d+)/i);
  if (decMatch) {
    const code = Number(decMatch[1]);
    if (ANCHOR_ERROR_MAP[code]) {
      return ANCHOR_ERROR_MAP[code];
    }
  }

  if (raw.length > 180) {
    return `${raw.slice(0, 177)}...`;
  }
  return raw || "Transaction failed. Please try again.";
}

export interface EnvDiagnostics {
  rpcUrl: string;
  programId: string;
  kusdcMintEnv: string | null;
  hasPollarKey: boolean;
  missingVars: Array<{
    key: string;
    impact: string;
    severity: "warning" | "info";
  }>;
}

export function getEnvDiagnostics(): EnvDiagnostics {
  const rpcUrl =
    process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() ||
    "https://api.devnet.solana.com";
  const programId =
    process.env.NEXT_PUBLIC_KITE_PROGRAM_ID?.trim() || DEFAULT_KITE_PROGRAM_ID;
  const kusdcMintRaw = process.env.NEXT_PUBLIC_KUSDC_MINT?.trim() || "";
  const kusdcMintValid = tryParsePublicKey(kusdcMintRaw) ? kusdcMintRaw : null;
  const pollarKey =
    process.env.NEXT_PUBLIC_POLLAR_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_POLLAR_API_KEY?.trim() ||
    "";

  const missingVars: EnvDiagnostics["missingVars"] = [];

  if (!kusdcMintValid) {
    missingVars.push({
      key: "NEXT_PUBLIC_KUSDC_MINT",
      impact:
        kusdcMintRaw
          ? "Configured mint is not a valid Solana public key; falling back to LenderPool mint if initialized."
          : "kUSDC mint address not set in .env.local; wallet balance & faucet require a valid Devnet kUSDC mint.",
      severity: "warning",
    });
  }

  if (!pollarKey) {
    missingVars.push({
      key: "NEXT_PUBLIC_POLLAR_PROJECT_ID",
      impact:
        "Pollar Sign-In & Pollar Ramp off-ramp require a Pollar project API key. Solana Wallet Adapter works independently.",
      severity: "info",
    });
  }

  return {
    rpcUrl,
    programId,
    kusdcMintEnv: kusdcMintValid,
    hasPollarKey: Boolean(pollarKey),
    missingVars,
  };
}
