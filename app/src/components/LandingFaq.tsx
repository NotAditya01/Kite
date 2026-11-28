"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { LandingReveal } from "@/components/LandingReveal";

const FAQ_ITEMS = [
  {
    question: "How is the advance fee calculated?",
    answer:
      "Kite charges a single 5.0% flat fee (500 bps) when request_advance executes on-chain. Drawing $1,000 kUSDC sends $1,000 kUSDC to your payout wallet immediately and records $1,050 kUSDC in remainingDebt.",
  },
  {
    question: "What happens on the final repayment checkout?",
    answer:
      "The Anchor program caps the lender share at remainingDebt inside compute_split. Once the obligation reaches zero, every cent above the remaining balance routes directly to the merchant payout wallet.",
  },
  {
    question: "Do I need a Solana wallet or Pollar to use the dashboard?",
    answer:
      "Sign in with Pollar for embedded wallet access and local fiat off-ramps (SPEI, ACH, PIX), or connect Phantom or Solflare on Solana Devnet to sign register_merchant and request_advance transactions.",
  },
  {
    question: "Where do test kUSDC tokens come from on Devnet?",
    answer:
      "Open the Founder Dashboard and select Mint 1,000 kUSDC. The built-in /api/faucet endpoint creates your associated token account if needed and mints Devnet kUSDC directly to your active wallet.",
  },
] as const;

export function LandingFaq() {
  const [openIndex, setOpenIndex] = useState<number>(0);

  return (
    <section
      id="faq"
      className="border-t border-[#E4E4E7] bg-[#F5F5F5] py-24 lg:py-28"
    >
      <div className="kite-wrap">
        <LandingReveal>
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="landing-sm font-medium text-[#1D4ED8]">
                Frequently Asked Questions
              </div>
              <h2 className="landing-heading mt-2 text-[#18181B]">
                Questions about vaults and Devnet testing
              </h2>
              <p className="landing-body mt-4 max-w-[44ch] text-[#52525B]">
                Direct answers on fees, repayment caps, wallet signers, and
                testing the full flow on Solana Devnet.
              </p>
            </div>

            <div className="divide-y divide-[#E4E4E7] overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white px-6 sm:px-7 lg:col-span-7">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openIndex === idx;
                const panelId = `kite-faq-panel-${idx}`;
                const buttonId = `kite-faq-trigger-${idx}`;
                return (
                  <div key={item.question} className="py-5">
                    <button
                      id={buttonId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                      className="flex w-full cursor-pointer items-center justify-between gap-4 py-1 text-left"
                    >
                      <span className="font-editorial text-[20px] leading-[1.28] text-[#18181B]">
                        {item.question}
                      </span>
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E4E4E7] bg-[#F5F5F5] text-[#1D4ED8] transition-transform duration-200 ease-out ${
                          isOpen ? "rotate-180" : "rotate-0"
                        }`}
                      >
                        <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                    </button>
                    {isOpen && (
                      <div
                        id={panelId}
                        role="region"
                        aria-labelledby={buttonId}
                        className="landing-body mt-3 max-w-[60ch] text-[#52525B]"
                      >
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </LandingReveal>
      </div>
    </section>
  );
}
