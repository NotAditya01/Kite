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

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F5F5F5] text-[#18181B]">
      <LandingNav />

      <main id="top">
        {/* Hero Section: Monochrome architectural grid canvas + interactive vault preview */}
        <section className="relative w-full overflow-hidden pt-[112px] pb-20 sm:pt-[128px] lg:pt-[140px] lg:pb-24">
          <LandingHeroCanvas />

          <div className="kite-wrap relative z-10">
            <div className="mx-auto max-w-4xl text-center">
              <div className="kite-hero-enter inline-flex items-center gap-2 rounded-full border border-[#E4E4E7] bg-white/95 px-3.5 py-1.5 text-[13px] font-medium text-[#52525B] shadow-[0_1px_2px_rgba(24,24,27,0.04)] backdrop-blur-xs">
                <span className="h-2 w-2 rounded-full bg-[#1D4ED8]" />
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
                automatically from a small share of every customer sale—no fixed
                monthly EMI.
              </p>

              <div className="kite-hero-enter-2 mt-8 flex flex-wrap items-center justify-center gap-3.5">
                <Link
                  href="/dashboard"
                  className="kite-cobalt-cta landing-body inline-flex h-12 items-center justify-center gap-2.5 rounded-full bg-[#1D4ED8] px-7 font-medium text-white"
                >
                  <span>Open Founder Vault</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                </Link>

                <a
                  href="#how-it-works"
                  className="kite-paper-cta landing-body inline-flex h-12 items-center justify-center rounded-full border border-[#D4D4D8] bg-white/95 px-6 font-medium text-[#18181B]"
                >
                  How It Works
                </a>
              </div>
            </div>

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

      {/* Closing CTA + Editorial Footer */}
      <footer className="border-t border-[#E4E4E7] bg-[#EFEFEF] py-20">
        <div className="kite-wrap">
          <div className="flex flex-col items-start justify-between gap-8 rounded-2xl border border-[#E4E4E7] bg-white p-8 sm:p-10 lg:flex-row lg:items-end">
            <div className="max-w-xl">
              <div className="landing-sm font-medium text-[#1D4ED8]">
                Live on Solana Devnet
              </div>
              <h2 className="landing-heading mt-2 text-[#18181B]">
                Open your merchant vault on Solana Devnet
              </h2>
              <p className="landing-body mt-4 text-[#52525B]">
                Mint 1,000 test kUSDC, initialize your merchant vault, and draw
                a simulated advance in the Founder Dashboard.
              </p>
            </div>

            <Link
              href="/dashboard"
              className="kite-cobalt-cta landing-body inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-[#1D4ED8] px-7 font-medium text-white"
            >
              <span>Open Founder Vault</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </Link>
          </div>

          <div className="mt-12 flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <KiteMark tone="cobalt" size={22} />

            <div className="landing-sm flex flex-wrap items-center gap-6 text-[#52525B]">
              <a
                href="#how-it-works"
                className="transition-colors duration-150 hover:text-[#18181B]"
              >
                How it works
              </a>
              <a
                href="#workbench"
                className="transition-colors duration-150 hover:text-[#18181B]"
              >
                Calculator
              </a>
              <a
                href="#architecture"
                className="transition-colors duration-150 hover:text-[#18181B]"
              >
                Architecture
              </a>
              <Link
                href="/dashboard"
                className="transition-colors duration-150 hover:text-[#18181B]"
              >
                Founder Dashboard
              </Link>
              <a
                href={getExplorerAccountUrl(DEFAULT_KITE_PROGRAM_ID)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] transition-colors duration-150 hover:text-[#1E40AF]"
              >
                <span>Solana Explorer</span>
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </a>
            </div>
          </div>

          <div className="landing-sm mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4E7] pt-6 font-mono text-[13px] text-[#71717A] tabular-nums">
            <span className="font-sans">© 2026 Kite Protocol</span>
            <span className="break-all">
              Devnet program {DEFAULT_KITE_PROGRAM_ID}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
