import type { Metadata } from "next";
import { CreditRecordClient } from "@/components/CreditRecordClient";

export const metadata: Metadata = {
  title: "Merchant Credit Record · Kite on Solana Devnet",
  description:
    "Public, verifiable on-chain repayment and credit history for a Kite merchant on Solana Devnet.",
};

export default async function MerchantCreditRecordPage({
  params,
}: {
  params: Promise<{ merchant: string }>;
}) {
  const { merchant } = await params;
  return <CreditRecordClient merchantParam={decodeURIComponent(merchant)} />;
}
