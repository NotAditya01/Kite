"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Activity01Icon,
  ArrowDataTransferHorizontalIcon,
  ArrowUpRight01Icon,
  Cancel01Icon,
  Copy01Icon,
  DashboardSquare01Icon,
  Home01Icon,
  Login01Icon,
  Logout01Icon,
  Menu01Icon,
  RefreshIcon,
  Store01Icon,
  Tick02Icon,
  Wallet02Icon,
} from "@hugeicons/core-free-icons";
import { KiteMark } from "@/components/KiteMark";
import { WalletModal } from "@/components/WalletModal";
import {
  formatRelativeTime,
  getExplorerAccountUrl,
  shortenAddress,
} from "@/lib/format";

export interface DashboardShellProps {
  programId: string;
  rpcEndpoint: string;
  solanaAddress: string | null;
  pollarAuthenticated: boolean;
  pollarAddress: string | null;
  hasPollarKey: boolean;
  refreshing: boolean;
  lastSyncedAt: number | null;
  onRefresh: () => void;
  onOpenPollarLogin: () => void;
  onLogoutPollar: () => void;
  onDisconnectSolana: () => Promise<void>;
  children: ReactNode;
}

const SIDEBAR_LINKS = [
  { label: "Overview", href: "/dashboard", icon: DashboardSquare01Icon },
  { label: "Capital & Vault", href: "/dashboard/capital", icon: Store01Icon },
  {
    label: "Split Engine",
    href: "/dashboard/split-engine",
    icon: ArrowDataTransferHorizontalIcon,
  },
  { label: "Devnet Ledger", href: "/dashboard/ledger", icon: Activity01Icon },
] as const;

function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") {
    return pathname === "/dashboard" || pathname === "/dashboard/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function DashboardShell({
  programId,
  rpcEndpoint,
  solanaAddress,
  pollarAuthenticated,
  pollarAddress,
  hasPollarKey,
  refreshing,
  lastSyncedAt,
  onRefresh,
  onOpenPollarLogin,
  onLogoutPollar,
  onDisconnectSolana,
  children,
}: DashboardShellProps) {
  const pathname = usePathname() ?? "/dashboard";
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const activeNavItem =
    SIDEBAR_LINKS.find((item) => isRouteActive(pathname, item.href)) ??
    SIDEBAR_LINKS[0];

  const handleCopy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <>
      <div className="min-h-screen w-full overflow-x-clip bg-[#F5F5F5] text-[#18181B] lg:flex">
        {/* Desktop Sidebar */}
        <aside className="hidden w-[248px] shrink-0 flex-col justify-between border-r border-[#E4E4E7] bg-white lg:fixed lg:inset-y-0 lg:left-0 lg:flex">
          <div>
            <div className="flex h-16 items-center justify-between border-b border-[#E4E4E7] px-5">
              <Link
                href="/"
                aria-label="Back to Kite landing page"
                className="inline-flex items-center"
              >
                <KiteMark tone="cobalt" size={22} />
              </Link>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 font-mono text-[11px] font-medium text-[#1D4ED8]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#1D4ED8]" />
                Devnet
              </span>
            </div>

            <nav aria-label="Dashboard sections" className="space-y-1 p-3">
              {SIDEBAR_LINKS.map((item) => {
                const active = isRouteActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-[14px] font-medium transition ${
                      active
                        ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                        : "border-transparent text-[#52525B] hover:bg-[#F5F5F5] hover:text-[#18181B]"
                    }`}
                  >
                    <HugeiconsIcon
                      icon={item.icon}
                      size={16}
                      strokeWidth={1.8}
                      className="shrink-0"
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="border-t border-[#E4E4E7] p-4">
            <div className="rounded-xl bg-[#F5F5F5]/80 p-3">
              <div className="flex items-center justify-between text-[12px] text-[#52525B]">
                <span>Anchor Program</span>
                <a
                  href={getExplorerAccountUrl(programId)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 font-medium text-[#1D4ED8] hover:underline"
                >
                  <span>Explorer</span>
                  <HugeiconsIcon
                    icon={ArrowUpRight01Icon}
                    size={12}
                    strokeWidth={1.8}
                  />
                </a>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="font-mono text-[12px] text-[#18181B] tabular-nums">
                  {shortenAddress(programId, 6)}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy(programId, "program")}
                  aria-label="Copy program ID"
                  className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#E4E4E7] bg-white text-[#52525B] transition hover:border-[#18181B] hover:text-[#18181B]"
                >
                  <HugeiconsIcon
                    icon={copiedKey === "program" ? Tick02Icon : Copy01Icon}
                    size={12}
                    strokeWidth={1.8}
                  />
                </button>
              </div>
            </div>

            <Link
              href="/"
              className="mt-3 flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium text-[#52525B] transition hover:bg-[#F5F5F5] hover:text-[#18181B]"
            >
              <HugeiconsIcon icon={Home01Icon} size={15} strokeWidth={1.8} />
              <span>Back to Landing Page</span>
            </Link>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex min-h-screen min-w-0 flex-1 flex-col lg:pl-[248px]">
          {/* Sticky Top Bar */}
          <header className="sticky top-0 z-30 flex h-16 w-full max-w-full items-center justify-between gap-2 border-b border-[#E4E4E7] bg-white px-3 sm:gap-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                type="button"
                aria-label={mobileNavOpen ? "Close menu" : "Open menu"}
                aria-expanded={mobileNavOpen}
                onClick={() => setMobileNavOpen((prev) => !prev)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#18181B] sm:h-10 sm:w-10 lg:hidden"
              >
                <HugeiconsIcon
                  icon={mobileNavOpen ? Cancel01Icon : Menu01Icon}
                  size={18}
                  strokeWidth={1.8}
                />
              </button>

              <Link href="/" className="shrink-0 lg:hidden">
                <KiteMark tone="cobalt" size={18} />
              </Link>

              <div className="hidden items-center gap-2.5 lg:flex">
                <span className="text-[14px] font-medium text-[#52525B]">
                  Founder Treasury
                </span>
                <span aria-hidden="true" className="text-[#D4D4D8]">
                  /
                </span>
                <span className="text-[14px] font-medium text-[#18181B]">
                  {activeNavItem.label}
                </span>
                {lastSyncedAt && (
                  <span className="ml-1 font-mono text-[12px] text-[#52525B] tabular-nums">
                    · Synced {formatRelativeTime(lastSyncedAt)}
                  </span>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                title="Refresh on-chain balances and vault state"
                aria-label="Refresh on-chain balances"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E4E4E7] bg-white text-[#52525B] transition hover:border-[#18181B] hover:text-[#18181B] disabled:opacity-50 sm:h-10 sm:w-10"
              >
                <HugeiconsIcon
                  icon={RefreshIcon}
                  size={15}
                  strokeWidth={1.8}
                  className={refreshing ? "animate-spin text-[#1D4ED8]" : ""}
                />
              </button>

              {/* Pollar Sign-In / Connected Pill */}
              {pollarAuthenticated ? (
                <div className="flex h-9 items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] pl-2.5 pr-1 sm:h-10 sm:pl-3 sm:pr-1.5">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-[#1D4ED8]" />
                  <span className="hidden text-[13px] font-medium text-[#1D4ED8] sm:inline">
                    Pollar
                  </span>
                  {pollarAddress && (
                    <span className="font-mono text-[11px] text-[#18181B] tabular-nums sm:text-[12px]">
                      {shortenAddress(pollarAddress, 3)}
                    </span>
                  )}
                  {pollarAddress && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(pollarAddress, "pollar")}
                      aria-label="Copy Pollar wallet address"
                      className="rounded-full p-1 text-[#52525B] transition hover:bg-white hover:text-[#18181B] sm:p-1.5"
                    >
                      <HugeiconsIcon
                        icon={copiedKey === "pollar" ? Tick02Icon : Copy01Icon}
                        size={13}
                        strokeWidth={1.8}
                      />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onLogoutPollar}
                    aria-label="Sign out of Pollar"
                    className="rounded-full p-1 text-[#52525B] transition hover:bg-white hover:text-[#18181B] sm:p-1.5"
                  >
                    <HugeiconsIcon
                      icon={Logout01Icon}
                      size={13}
                      strokeWidth={1.8}
                    />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onOpenPollarLogin}
                  title={
                    hasPollarKey
                      ? "Sign in with Pollar embedded wallet and fiat ramp"
                      : "Configure NEXT_PUBLIC_POLLAR_PROJECT_ID for Pollar Sign-In"
                  }
                  className="kite-btn inline-flex h-9 items-center gap-1.5 rounded-full border border-[#D4D4D8] bg-white px-2.5 text-[12px] font-medium text-[#18181B] hover:border-[#18181B] sm:h-10 sm:gap-2 sm:px-4 sm:text-[13px]"
                >
                  <HugeiconsIcon
                    icon={Login01Icon}
                    size={14}
                    strokeWidth={1.8}
                  />
                  <span className="hidden sm:inline">Pollar Sign-In</span>
                  <span className="sm:hidden">Pollar</span>
                </button>
              )}

              {/* Solana Wallet Fallback Pill */}
              {solanaAddress ? (
                <div className="flex h-9 items-center gap-1 rounded-full border border-[#D4D4D8] bg-white pl-2.5 pr-1 sm:h-10 sm:pl-3 sm:pr-1.5">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-[#1D4ED8]" />
                  <span className="font-mono text-[11px] font-medium text-[#18181B] tabular-nums sm:text-[12px]">
                    {shortenAddress(solanaAddress, 3)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(solanaAddress, "solana")}
                    aria-label="Copy Solana wallet address"
                    className="rounded-full p-1 text-[#52525B] transition hover:bg-[#F5F5F5] hover:text-[#18181B] sm:p-1.5"
                  >
                    <HugeiconsIcon
                      icon={copiedKey === "solana" ? Tick02Icon : Copy01Icon}
                      size={13}
                      strokeWidth={1.8}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDisconnectSolana()}
                    aria-label="Disconnect Solana wallet"
                    className="rounded-full p-1 text-[#52525B] transition hover:bg-[#FEF2F2] hover:text-[#B91C1C] sm:p-1.5"
                  >
                    <HugeiconsIcon
                      icon={Logout01Icon}
                      size={13}
                      strokeWidth={1.8}
                    />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setWalletModalOpen(true)}
                  className="kite-btn inline-flex h-9 items-center gap-1.5 rounded-full bg-[#18181B] px-2.5 text-[12px] font-medium text-white hover:bg-[#262626] sm:h-10 sm:gap-2 sm:px-4 sm:text-[13px]"
                >
                  <HugeiconsIcon
                    icon={Wallet02Icon}
                    size={14}
                    strokeWidth={1.8}
                  />
                  <span className="hidden sm:inline">Connect Wallet</span>
                  <span className="sm:hidden">Wallet</span>
                </button>
              )}
            </div>
          </header>

          {/* Mobile Drawer */}
          {mobileNavOpen && (
            <div className="border-b border-[#E4E4E7] bg-white px-4 py-4 lg:hidden">
              <nav aria-label="Mobile dashboard sections" className="space-y-1">
                {SIDEBAR_LINKS.map((item) => {
                  const active = isRouteActive(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMobileNavOpen(false)}
                      className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-[14px] font-medium transition ${
                        active
                          ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                          : "border-transparent text-[#52525B] hover:bg-[#F5F5F5] hover:text-[#18181B]"
                      }`}
                    >
                      <HugeiconsIcon
                        icon={item.icon}
                        size={16}
                        strokeWidth={1.8}
                        className="shrink-0"
                      />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
                <Link
                  href="/"
                  onClick={() => setMobileNavOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg border border-transparent px-3 py-2.5 text-[14px] font-medium text-[#52525B] hover:bg-[#F5F5F5] hover:text-[#18181B]"
                >
                  <HugeiconsIcon icon={Home01Icon} size={16} strokeWidth={1.8} />
                  <span>Back to Landing Page</span>
                </Link>
              </nav>
            </div>
          )}

          {/* Main Content Container */}
          <main className="mx-auto w-full max-w-[1220px] min-w-0 flex-1 px-4 py-7 sm:px-6 lg:px-8">
            {children}

            <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4E7] pt-5 text-[12px] text-[#52525B]">
              <span>Kite Protocol · Solana Devnet Founder Dashboard</span>
              <span className="min-w-0 max-w-full break-all font-mono tabular-nums">
                RPC: {rpcEndpoint}
              </span>
            </footer>
          </main>
        </div>
      </div>

      <WalletModal open={walletModalOpen} onOpenChange={setWalletModalOpen} />
    </>
  );
}
