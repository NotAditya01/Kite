import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { LandingNav } from "@/components/LandingNav";
import { LandingHeroCanvas } from "@/components/LandingHeroCanvas";
import { LandingProductPreview } from "@/components/LandingProductPreview";
import { LandingScrollStage } from "@/components/LandingScrollStage";
import { LandingSplitWorkbench } from "@/components/LandingSplitWorkbench";
import { LandingArchitecture } from "@/components/LandingArchitecture";
import { LandingFaq } from "@/components/LandingFaq";
import { KiteMark } from "@/components/KiteMark";
import { DEFAULT_KITE_PROGRAM_ID } from "@/lib/kite-program";
import { getExplorerAccountUrl } from "@/lib/format";

const FOOTER_NAV_ITEMS = [
  { label: "How it works", href: "#how-it-works" },
  { label: "Calculator", href: "#workbench" },
  { label: "Architecture", href: "#architecture" },
  { label: "FAQ", href: "#faq" },
] as const;

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F5F5F5] text-[#18181B]">
      <LandingNav />

      <main id="top">
        {/* Hero Section: Whitespace-inspired Light Architectural Hero -> #F5F5F5 dissolve + live vault preview */}
        <section className="relative w-full overflow-hidden pb-20 lg:pb-24">
          {/* Continuous 1px vertical architectural framing rails running from top of viewport behind navbar */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[5]"
          >
            <div className="kite-wrap h-full border-x border-[#E4E4E7]/75" />
          </div>

          {/* Light architectural hero canvas with Cobalt FlickeringGrid & concentric rings */}
          <div className="relative overflow-hidden pt-[112px] pb-24 sm:pt-[128px] sm:pb-28 lg:pt-[140px] lg:pb-32">
            <LandingHeroCanvas />

            <div className="kite-wrap relative z-10 px-4 sm:px-6">
              <div className="mx-auto max-w-4xl text-center">
                <div className="kite-hero-enter inline-flex items-center gap-2 rounded-full border border-[#E4E4E7] bg-white/95 px-3.5 py-1.5 text-[13px] font-medium text-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.05)] backdrop-blur-xs">
                  <span className="h-2 w-2 rounded-full bg-[#1D4ED8] ring-2 ring-[#BFDBFE]" />
                  <span>Solana Devnet · Revenue-Based Capital</span>
                </div>

                <h1
                  className="kite-hero-enter font-editorial mx-auto mt-6 max-w-4xl text-[#18181B]"
                  style={{
                    fontSize: "clamp(2.85rem, 6vw, 5.1rem)",
                    lineHeight: 1.03,
                    letterSpacing: "-0.032em",
                  }}
                >
                  Working capital that repays as you sell
                </h1>

                <p className="kite-hero-enter-1 landing-body mx-auto mt-6 max-w-[56ch] text-[#52525B] sm:text-[17px]">
                  Draw instant USDC advances from the Kite pool and repay
                  automatically from a small share of every customer sale—no
                  fixed monthly EMI.
                </p>

                <div className="kite-hero-enter-2 mt-8 flex flex-wrap items-center justify-center gap-3.5">
                  <Link
                    href="/dashboard"
                    className="kite-ink-cta group landing-body inline-flex h-12 items-center justify-center gap-3 rounded-xl bg-[#18181B] px-5 font-medium text-white hover:bg-[#27272A]"
                  >
                    <span>Open Founder Vault</span>
                    <span
                      aria-hidden="true"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-white text-[#18181B] transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:bg-[#EFF6FF] group-hover:text-[#1D4ED8]"
                    >
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
                    </span>
                  </Link>

                  <a
                    href="#how-it-works"
                    className="kite-paper-cta landing-body inline-flex h-12 items-center justify-center rounded-xl border border-[#D4D4D8] bg-white/95 px-6 font-medium text-[#18181B] hover:border-[#A1A1AA] hover:bg-white"
                  >
                    How It Works
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="kite-wrap relative z-10 -mt-4 px-4 sm:-mt-5 sm:px-6 lg:-mt-6">
            {/* Interactive Live Kite Vault Preview frame */}
            <LandingProductPreview />
          </div>
        </section>

        {/* Scroll-Driven 3-Stage Interactive Vault Lifecycle */}
        <LandingScrollStage />

        {/* Interactive Advance & Split Calculator */}
        <LandingSplitWorkbench />

        {/* Solana Devnet & Pollar Architecture */}
        <LandingArchitecture />

        {/* Interactive Technical FAQ */}
        <LandingFaq />
      </main>

      {/* Compact Editorial Footer mirroring LandingNav */}
      <footer className="border-t border-[#E4E4E7] bg-[#EFEFEF] py-10 sm:py-12">
        <div className="kite-wrap">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <a
              href="#top"
              aria-label="Kite home"
              className="inline-flex h-10 shrink-0 items-center self-start focus-visible:rounded-md lg:self-auto"
            >
              <KiteMark tone="cobalt" size={22} />
            </a>

            <nav
              aria-label="Footer navigation"
              className="flex flex-wrap items-center gap-x-7 gap-y-3"
            >
              {FOOTER_NAV_ITEMS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="kite-nav-link landing-sm whitespace-nowrap font-medium text-[#52525B] hover:text-[#18181B]"
                >
                  {item.label}
                </a>
              ))}
              <a
                href={getExplorerAccountUrl(DEFAULT_KITE_PROGRAM_ID)}
                target="_blank"
                rel="noreferrer"
                className="kite-nav-link landing-sm inline-flex items-center gap-1 whitespace-nowrap font-medium text-[#1D4ED8] hover:text-[#1E40AF]"
              >
                <span>Solana Explorer</span>
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </a>
            </nav>

            <Link
              href="/dashboard"
              className="kite-arch-cta landing-sm inline-flex h-9 shrink-0 items-center gap-2 self-start whitespace-nowrap rounded-md border border-[#D4D4D8] bg-white/95 px-4 font-medium text-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.04)] hover:border-[#18181B] hover:bg-white lg:self-auto"
            >
              <span>Launch App</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </Link>
          </div>

          <div className="mt-8 flex flex-col gap-2 border-t border-[#E4E4E7] pt-5 text-[13px] text-[#52525B] sm:flex-row sm:items-center sm:justify-between">
            <span>© 2026 Kite Protocol</span>
            <span className="inline-flex items-center gap-2 break-all font-mono text-[12px] text-[#52525B] tabular-nums">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]"
              />
              <span>Devnet program {DEFAULT_KITE_PROGRAM_ID}</span>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
