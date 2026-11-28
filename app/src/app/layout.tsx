import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? "https://kiteprotocol.xyz"
  ),
  title: "Kite: Working capital advances for merchants on Solana",
  description:
    "Draw instant USDC advances from the Kite pool and repay automatically from a small share of every customer sale—no fixed monthly EMI.",
  icons: {
    icon: [
      { url: "/kite-logo.png", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/kite-logo.png",
    apple: "/kite-logo.png",
  },
  openGraph: {
    title: "Kite: Working capital advances for merchants on Solana",
    description:
      "Draw instant USDC advances from the Kite pool and repay automatically from a small share of every customer sale—no fixed monthly EMI.",
    type: "website",
    siteName: "Kite Protocol",
    images: [
      {
        url: "/opengraph-image.svg",
        width: 1200,
        height: 630,
        alt: "Kite Protocol — Working capital advances for merchants on Solana",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Kite: Working capital advances for merchants on Solana",
    description:
      "Draw instant USDC advances from the Kite pool and repay automatically from a small share of every customer sale—no fixed monthly EMI.",
    images: ["/opengraph-image.svg"],
  },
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
