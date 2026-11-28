"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Menu, X } from "lucide-react";
import { KiteMark } from "@/components/KiteMark";

const NAV_ITEMS = [
  { label: "How it works", href: "#how-it-works" },
  { label: "Calculator", href: "#workbench" },
  { label: "Architecture", href: "#architecture" },
  { label: "FAQ", href: "#faq" },
] as const;

export function LandingNav() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 8);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const isSolid = scrolled || menuOpen;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 h-[72px] border-b transition-[background-color,border-color,backdrop-filter] duration-200 ${
        isSolid
          ? "border-[#E4E4E7] bg-[#F5F5F5]/92 backdrop-blur-md"
          : "border-[#E4E4E7]/85 bg-transparent"
      }`}
    >
      <div className="kite-wrap flex h-full items-center justify-between gap-6 px-4 sm:px-6">
        <a className="kite-skip-link" href="#top">
          Skip to content
        </a>

        <a
          href="#top"
          aria-label="Kite home"
          className="inline-flex h-11 shrink-0 items-center focus-visible:rounded-md"
        >
          <KiteMark tone="cobalt" size={22} />
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-8 md:flex"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="kite-nav-link landing-sm whitespace-nowrap font-medium text-[#52525B] hover:text-[#18181B]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="landing-sm inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-[#D4D4D8] bg-white/95 px-4 font-medium text-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.04)] transition-[border-color,background-color,color,box-shadow] duration-150 hover:border-[#18181B] hover:bg-white"
          >
            <span>Launch App</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </Link>

          <button
            type="button"
            aria-label={
              menuOpen ? "Close navigation menu" : "Open navigation menu"
            }
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#D4D4D8] bg-white/95 text-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.04)] transition-[border-color,background-color,color] duration-150 hover:border-[#18181B] hover:bg-white md:hidden"
          >
            {menuOpen ? (
              <X className="h-[18px] w-[18px]" strokeWidth={1.75} />
            ) : (
              <Menu className="h-[18px] w-[18px]" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="fixed inset-x-0 top-[72px] bottom-0 z-50 border-t border-[#E4E4E7] bg-[#F5F5F5] md:hidden">
          <div className="kite-wrap flex h-full flex-col justify-between px-4 py-6 sm:px-6">
            <nav
              aria-label="Mobile navigation"
              className="divide-y divide-[#E4E4E7]"
            >
              {NAV_ITEMS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="landing-body flex h-14 items-center justify-between font-medium text-[#18181B]"
                >
                  <span>{item.label}</span>
                  <ArrowRight
                    className="h-4 w-4 text-[#52525B]"
                    strokeWidth={1.75}
                  />
                </a>
              ))}
            </nav>

            <Link
              href="/dashboard"
              onClick={() => setMenuOpen(false)}
              className="landing-body inline-flex h-11 w-full items-center justify-center gap-2 rounded-md border border-[#D4D4D8] bg-white/95 px-5 font-medium text-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.04)] transition-[border-color,background-color,color,box-shadow] duration-150 hover:border-[#18181B] hover:bg-white"
            >
              <span>Launch App</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
