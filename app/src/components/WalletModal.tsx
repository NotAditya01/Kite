"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useWallet } from "@solana/wallet-adapter-react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight01Icon,
  Cancel01Icon,
  ShieldBlockchainIcon,
  Wallet02Icon,
} from "@hugeicons/core-free-icons";

export interface WalletModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function WalletModal({ open, onOpenChange }: WalletModalProps) {
  const { wallets, select, connecting } = useWallet();

  const handleSelectWallet = (
    walletName: (typeof wallets)[number]["adapter"]["name"]
  ) => {
    select(walletName);
    onOpenChange(false);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#18181B]/35 transition-opacity" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-[#E4E4E7] bg-white p-6 shadow-xl focus:outline-none">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E4E4E7] bg-[#F5F5F5] text-[#18181B]">
                <HugeiconsIcon
                  icon={Wallet02Icon}
                  size={20}
                  strokeWidth={1.7}
                />
              </div>
              <div>
                <Dialog.Title className="text-[16px] font-medium text-[#18181B]">
                  Connect Solana Wallet
                </Dialog.Title>
                <Dialog.Description className="mt-0.5 text-[13px] text-[#52525B]">
                  Sign MerchantVault instructions on Solana Devnet
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close wallet dialog"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#52525B] transition hover:bg-[#F5F5F5] hover:text-[#18181B]"
              >
                <HugeiconsIcon
                  icon={Cancel01Icon}
                  size={18}
                  strokeWidth={1.8}
                />
              </button>
            </Dialog.Close>
          </div>

          <div className="mt-5 space-y-2.5">
            {wallets.map((w) => {
              const isInstalled =
                w.readyState === WalletReadyState.Installed ||
                w.readyState === WalletReadyState.Loadable;

              return (
                <button
                  key={w.adapter.name}
                  type="button"
                  disabled={connecting}
                  onClick={() => handleSelectWallet(w.adapter.name)}
                  className="kite-card-lift group flex w-full items-center justify-between rounded-xl border border-[#E4E4E7] bg-white px-4 py-3 text-left disabled:opacity-50"
                >
                  <div className="flex items-center gap-3">
                    {w.adapter.icon ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={w.adapter.icon}
                        alt={w.adapter.name}
                        className="h-7 w-7 rounded-md"
                      />
                    ) : (
                      <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#F5F5F5] text-[#18181B]">
                        <HugeiconsIcon
                          icon={Wallet02Icon}
                          size={15}
                          strokeWidth={1.7}
                        />
                      </div>
                    )}
                    <div>
                      <div className="text-[14px] font-medium text-[#18181B]">
                        {w.adapter.name}
                      </div>
                      <div className="text-[12px] text-[#52525B]">
                        {isInstalled ? "Detected in browser" : "Browser extension"}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[12px] font-medium ${
                        isInstalled
                          ? "bg-[#EFF6FF] text-[#1D4ED8]"
                          : "bg-[#EFEFEF] text-[#52525B]"
                      }`}
                    >
                      {isInstalled ? "Ready" : "Install"}
                    </span>
                    <HugeiconsIcon
                      icon={ArrowRight01Icon}
                      size={16}
                      strokeWidth={1.8}
                      className="text-[#71717A] transition-transform group-hover:translate-x-0.5 group-hover:text-[#18181B]"
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-[#E4E4E7] bg-[#F5F5F5] px-3.5 py-3 text-[13px] text-[#52525B]">
            <HugeiconsIcon
              icon={ShieldBlockchainIcon}
              size={16}
              strokeWidth={1.7}
              className="mt-0.5 shrink-0 text-[#1D4ED8]"
            />
            <span>
              Set your wallet network to{" "}
              <strong className="font-medium text-[#18181B]">
                Solana Devnet
              </strong>{" "}
              before signing MerchantVault transactions.
            </span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
