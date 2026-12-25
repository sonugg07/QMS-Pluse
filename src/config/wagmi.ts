import { createConfig, cookieStorage, createStorage } from "wagmi";
import { injected } from "wagmi/connectors";
import { createQmsChain } from "./network";
import { buildQmsTransport } from "@/lib/rpc";

export function createQmsWagmiConfig(backupRpcOverride?: string | null) {
  const chain = createQmsChain(backupRpcOverride);
  return createConfig({
    chains: [chain],
    ssr: true,
    multiInjectedProviderDiscovery: true,
    storage: createStorage({
      storage: cookieStorage,
    }),
    connectors: [
      injected({
        shimDisconnect: true,
      }),
    ],
    transports: {
      [chain.id]: buildQmsTransport(backupRpcOverride),
    },
  });
}

export const defaultWagmiConfig = createQmsWagmiConfig();
