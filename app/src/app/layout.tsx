import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kite: Working capital advances for merchants on Solana",
  description:
    "Draw instant USDC advances from the Kite pool and repay automatically from a small share of every customer sale—no fixed monthly EMI.",
  other: {
    "page-type": "software",
    "site-kind": "software",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-type="software"
      data-radius="soft"
      data-buttons="pill"
    >
      <body className="min-h-screen bg-[#F5F5F5] text-[#18181B] antialiased selection:bg-[#1D4ED8]/15 selection:text-[#18181B]">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
