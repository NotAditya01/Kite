"use client";

import "@pollar/react/styles.css";

import { useMemo, type ReactNode } from "react";
import { PollarClient, type PollarClientConfig } from "@pollar/core";
import { PollarProvider } from "@pollar/react";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import {
  ConnectionProvider,
  WalletProvider,
} from "@solana/wallet-adapter-react";
import {
  PhantomWalletAdapter,
  SolflareWalletAdapter,
} from "@solana/wallet-adapter-wallets";
import { clusterApiUrl } from "@solana/web3.js";

export interface ProvidersProps {
  children: ReactNode;
}

const POLLAR_CLIENT_CACHE_KEY = "__kite_pollar_client_singleton__" as const;

type PollarSingletonCache = {
  key: string;
  client: PollarClient;
};

function getPollarClientOrConfig(): PollarClient | PollarClientConfig {
  const apiKey =
    process.env.NEXT_PUBLIC_POLLAR_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_POLLAR_API_KEY?.trim() ||
    "";
  const baseUrl = process.env.NEXT_PUBLIC_POLLAR_BASE_URL?.trim();

  const config: PollarClientConfig = {
    apiKey,
    ...(baseUrl ? { baseUrl } : {}),
  };

  // On SSR, avoid eagerly instantiating a client singleton across requests.
  if (typeof window === "undefined") {
    return config;
  }

  const cacheKey = `${apiKey}::${baseUrl ?? ""}`;
  const g = globalThis as typeof globalThis & {
    [POLLAR_CLIENT_CACHE_KEY]?: PollarSingletonCache;
  };

  if (g[POLLAR_CLIENT_CACHE_KEY]?.key === cacheKey) {
    return g[POLLAR_CLIENT_CACHE_KEY].client;
  }

  const client = new PollarClient(config);
  g[POLLAR_CLIENT_CACHE_KEY] = { key: cacheKey, client };
  return client;
}

export function Providers({ children }: ProvidersProps) {
  const endpoint = useMemo(() => {
    const configured = process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim();
    return configured || clusterApiUrl(WalletAdapterNetwork.Devnet);
  }, []);

  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new SolflareWalletAdapter()],
    []
  );

  const pollarClient = useMemo(() => getPollarClientOrConfig(), []);

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        <PollarProvider client={pollarClient}>{children}</PollarProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
