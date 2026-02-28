"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createAppKit } from "@reown/appkit/react";
import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import { monadTestnet } from "@reown/appkit/networks";
import { WagmiProvider, type Config } from "wagmi";

// Get Reown/WalletConnect Project ID from environment
const projectId = process.env.NEXT_PUBLIC_REOWN_PROJECT_ID || "demo-project-id";

// Set up Wagmi Adapter for Monad Testnet (no Farcaster connector)
const wagmiAdapter = new WagmiAdapter({
  networks: [monadTestnet],
  projectId,
  ssr: true,
});

// Create AppKit instance targeting Monad Testnet
createAppKit({
  adapters: [wagmiAdapter],
  networks: [monadTestnet],
  projectId,
  metadata: {
    name: "Hylo",
    description: "Speculative prediction market on Monad Testnet",
    url: typeof window !== "undefined" ? window.location.origin : "",
    icons: [],
  },
  features: {
    analytics: false,
    email: false,
    socials: false,
    onramp: false,
  },
  themeMode: "dark",
  themeVariables: {
    "--w3m-accent": "#6E54FF", // Monad purple
    "--w3m-border-radius-master": "16px",
  },
  allWallets: "SHOW",
});

export const config = wagmiAdapter.wagmiConfig as Config;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      refetchOnMount: false,
      refetchOnReconnect: false,
      staleTime: 5 * 60 * 1000,
    },
  },
});

export function WalletProvider({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
