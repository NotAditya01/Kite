import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { KiteMark } from "@/components/KiteMark";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F5F5F5] text-[#18181B]">
      <header className="border-b border-[#E4E4E7] bg-[#F5F5F5]">
        <div className="kite-wrap flex h-[72px] items-center justify-between">
          <Link
            href="/"
            aria-label="Kite home"
            className="inline-flex h-11 items-center focus-visible:rounded-md"
          >
            <KiteMark tone="cobalt" size={22} />
          </Link>
          <Link
            href="/dashboard"
            className="kite-paper-cta landing-sm inline-flex h-10 items-center gap-2 rounded-full border border-[#D4D4D8] bg-white px-4 font-medium text-[#18181B]"
          >
            <span>Founder Dashboard</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        </div>
      </header>

      <main className="kite-wrap flex flex-1 items-center justify-center py-16">
        <section
          aria-labelledby="not-found-heading"
          className="w-full max-w-xl rounded-2xl border border-[#E4E4E7] bg-white p-7 text-center sm:p-10"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 font-mono text-[12px] font-medium text-[#1D4ED8]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1D4ED8]" />
            <span>404 · Route Not Found</span>
          </div>

          <h1
            id="not-found-heading"
            className="font-editorial mt-5 text-[32px] leading-[1.1] text-[#18181B] sm:text-[40px]"
          >
            This vault page doesn&apos;t exist
          </h1>

          <p className="landing-body mx-auto mt-3.5 max-w-[44ch] text-[#52525B]">
            The page you requested may have moved or the URL may be incomplete.
            Return to the Kite homepage or open your Founder Dashboard on Solana
            Devnet.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/dashboard"
              className="kite-cobalt-cta inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#1D4ED8] px-6 text-[14px] font-medium text-white"
            >
              <span>Open Founder Dashboard</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </Link>

            <Link
              href="/"
              className="kite-paper-cta inline-flex h-11 items-center justify-center gap-2 rounded-full border border-[#D4D4D8] bg-white px-5 text-[14px] font-medium text-[#18181B]"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
              <span>Back to Home</span>
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E4E4E7] bg-[#EFEFEF] py-6">
        <div className="kite-wrap flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#52525B]">
          <span>© 2026 Kite Protocol</span>
          <span className="font-mono text-[12px]">
            Solana Devnet · Revenue-Based Capital
          </span>
        </div>
      </footer>
    </div>
  );
}
