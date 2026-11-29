"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowUpRight01Icon,
  Copy01Icon,
  LinkSquare02Icon,
  ShieldCheckIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";

export interface ShareCheckoutCardProps {
  merchantAuthority: string | null;
  vaultRegistered: boolean;
  variant?: "horizontal" | "stacked";
  showDisconnected?: boolean;
  className?: string;
}

export function ShareCheckoutCard({
  merchantAuthority,
  vaultRegistered,
  variant = "horizontal",
  showDisconnected = true,
  className = "",
}: ShareCheckoutCardProps) {
  const [origin, setOrigin] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  if (!merchantAuthority) {
    if (!showDisconnected) return null;

    return (
      <section
        aria-label="Customer checkout link"
        className={`flex h-full min-w-0 flex-col justify-between rounded-xl border border-[#E4E4E7] bg-white p-5 ${className}`}
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#F5F5F5] text-[#52525B]">
              <HugeiconsIcon
                icon={LinkSquare02Icon}
                size={15}
                strokeWidth={1.8}
              />
            </span>
            <h2 className="text-[15px] font-medium text-[#18181B]">
              Customer Checkout Link
            </h2>
            <span className="rounded-full bg-[#EFEFEF] px-2 py-0.5 font-mono text-[11px] font-medium text-[#52525B]">
              Connect Wallet
            </span>
          </div>

          <p className="mt-2 text-[13px] leading-relaxed text-[#52525B]">
            Connect a Solana wallet or sign in with Pollar to generate your
            shareable <code className="font-mono text-[12px] text-[#18181B]">/pay/[merchant]</code>{" "}
            checkout URL with automatic on-chain revenue splitting.
          </p>
        </div>

        <div className="mt-4 flex min-w-0 items-center gap-2 rounded-lg bg-[#F5F5F5]/80 px-3 py-2.5">
          <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-[#52525B] tabular-nums">
            {origin ? `${origin}/pay/<merchant-wallet>` : "/pay/<merchant-wallet>"}
          </code>
        </div>
      </section>
    );
  }

  const relativePath = `/pay/${merchantAuthority}`;
  const creditRecordPath = `/credit/${merchantAuthority}`;
  const fullUrl = origin ? `${origin}${relativePath}` : relativePath;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const isStacked = variant === "stacked";

  return (
    <section
      aria-label="Share customer checkout link"
      className={`min-w-0 rounded-xl border p-5 ${
        vaultRegistered
          ? "border-[#BFDBFE] bg-[#EFF6FF]/60"
          : "border-[#E4E4E7] bg-white"
      } ${isStacked ? "flex h-full flex-col justify-between gap-4" : ""} ${className}`}
    >
      <div
        className={
          isStacked
            ? "flex h-full flex-col justify-between gap-4"
            : "flex flex-col justify-between gap-4 lg:flex-row lg:items-center"
        }
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                vaultRegistered
                  ? "border-[#BFDBFE] bg-white text-[#1D4ED8]"
                  : "border-[#E4E4E7] bg-[#F5F5F5] text-[#52525B]"
              }`}
            >
              <HugeiconsIcon
                icon={LinkSquare02Icon}
                size={15}
                strokeWidth={1.8}
              />
            </span>
            <h2 className="text-[15px] font-medium text-[#18181B]">
              Share Customer Checkout Link
            </h2>
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-medium ${
                vaultRegistered
                  ? "bg-[#1D4ED8] text-white"
                  : "bg-[#EFEFEF] text-[#52525B]"
              }`}
            >
              {vaultRegistered ? "Live Dual Checkout" : "Register Vault to Activate"}
            </span>
          </div>

          <p className="mt-2 text-[13px] leading-relaxed text-[#52525B]">
            {vaultRegistered
              ? "Customers can pay via direct Solana wallet (atomic pay_checkout) or Pollar Email/Google (escrow + automatic settle_split)."
              : "Register your MerchantVault in Capital & Vault to accept kUSDC payments with automatic on-chain repayment."}
          </p>

          <div
            className={`mt-3 flex min-w-0 items-center gap-2 rounded-lg px-3 py-2 ${
              vaultRegistered ? "bg-white" : "bg-[#F5F5F5]/80"
            }`}
          >
            <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-[#18181B] tabular-nums">
              {fullUrl}
            </code>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="kite-btn inline-flex h-10 items-center gap-1.5 rounded-full border border-[#D4D4D8] bg-white px-4 text-[13px] font-medium text-[#18181B] hover:border-[#18181B]"
          >
            <HugeiconsIcon
              icon={copied ? Tick02Icon : Copy01Icon}
              size={14}
              strokeWidth={1.9}
              className={copied ? "text-[#1D4ED8]" : ""}
            />
            <span>{copied ? "Copied Link" : "Copy Checkout Link"}</span>
          </button>

          <Link
            href={creditRecordPath}
            className="kite-btn inline-flex h-10 items-center gap-1.5 rounded-full border border-[#D4D4D8] bg-white px-4 text-[13px] font-medium text-[#18181B] hover:border-[#18181B]"
          >
            <HugeiconsIcon
              icon={ShieldCheckIcon}
              size={14}
              strokeWidth={1.9}
              className="text-[#226DF6]"
            />
            <span>Credit Record</span>
          </Link>

          <Link
            href={relativePath}
            className="kite-btn inline-flex h-10 items-center gap-1.5 rounded-full bg-[#1D4ED8] px-4 text-[13px] font-medium text-white hover:bg-[#1E40AF]"
          >
            <span>Open Checkout</span>
            <HugeiconsIcon
              icon={ArrowUpRight01Icon}
              size={14}
              strokeWidth={1.9}
            />
          </Link>
        </div>
      </div>
    </section>
  );
}
