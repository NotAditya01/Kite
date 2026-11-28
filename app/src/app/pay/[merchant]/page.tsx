import type { Metadata } from "next";
import { CheckoutClient } from "@/components/CheckoutClient";

export const metadata: Metadata = {
  title: "Pay Merchant · Kite Checkout on Solana Devnet",
  description:
    "Pay a Kite merchant in kUSDC on Solana Devnet via direct Solana wallet or Pollar embedded checkout with live 80/20 on-chain revenue split.",
};

export default async function PayMerchantPage({
  params,
}: {
  params: Promise<{ merchant: string }>;
}) {
  const { merchant } = await params;
  return <CheckoutClient merchantParam={decodeURIComponent(merchant)} />;
}
