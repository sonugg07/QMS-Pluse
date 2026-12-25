export interface WalletBrandInfo {
  readonly id: string;
  readonly name: string;
  readonly logo: string;
  readonly matchers: readonly string[];
  readonly installUrl: string;
  readonly transportType: "injected" | "walletconnect";
}

export interface EcosystemAssetInfo {
  readonly symbol: string;
  readonly name: string;
  readonly logo: string;
  readonly role: string;
  readonly isPrimary?: boolean;
}

export const SUPPORTED_WALLETS: readonly WalletBrandInfo[] = [
  {
    id: "metamask",
    name: "MetaMask",
    logo: "/logos/wallets/metamask.jpg",
    matchers: ["metamask", "io.metamask"],
    installUrl: "https://metamask.io/download/",
    transportType: "injected",
  },
  {
    id: "rabby",
    name: "Rabby Wallet",
    logo: "/logos/wallets/rabby.png",
    matchers: ["rabby", "io.rabby"],
    installUrl: "https://rabby.io/",
    transportType: "injected",
  },
  {
    id: "coinbase",
    name: "Coinbase Wallet",
    logo: "/logos/wallets/coinbase.png",
    matchers: ["coinbase", "com.coinbase.wallet"],
    installUrl: "https://www.coinbase.com/wallet",
    transportType: "injected",
  },
  {
    id: "trust",
    name: "Trust Wallet",
    logo: "/logos/wallets/trust.png",
    matchers: ["trust", "com.trustwallet.app"],
    installUrl: "https://trustwallet.com/",
    transportType: "injected",
  },
  {
    id: "brave",
    name: "Brave Wallet",
    logo: "/logos/wallets/brave.png",
    matchers: ["brave", "com.brave.wallet"],
    installUrl: "https://brave.com/wallet/",
    transportType: "injected",
  },
  {
    id: "rainbow",
    name: "Rainbow",
    logo: "/logos/wallets/rainbow.png",
    matchers: ["rainbow", "me.rainbow"],
    installUrl: "https://rainbow.me/",
    transportType: "injected",
  },
  {
    id: "browser",
    name: "Browser Wallet",
    logo: "/logos/wallets/browser-wallet.png",
    matchers: ["injected"],
    installUrl: "https://ethereum.org/en/wallets/find-wallet/",
    transportType: "injected",
  },
  {
    id: "walletconnect",
    name: "WalletConnect",
    logo: "/logos/wallets/walletconnect.png",
    matchers: ["walletconnect"],
    installUrl: "https://walletconnect.com/",
    transportType: "walletconnect",
  },
] as const;

export const QMS_ECOSYSTEM_ASSETS: readonly EcosystemAssetInfo[] = [
  {
    symbol: "QMS",
    name: "QMS Native",
    logo: "/qms-pulse-logo.svg",
    role: "Primary Native Gas & Settlement",
    isPrimary: true,
  },
  {
    symbol: "USDC",
    name: "USD Coin",
    logo: "/logos/tokens/usdc.png",
    role: "EVM Ecosystem Standard",
  },
  {
    symbol: "USDT",
    name: "Tether USD",
    logo: "/logos/tokens/usdt.png",
    role: "EVM Ecosystem Standard",
  },
  {
    symbol: "WETH",
    name: "Wrapped Ether",
    logo: "/logos/tokens/weth.png",
    role: "EVM Ecosystem Standard",
  },
  {
    symbol: "BTC",
    name: "Bitcoin",
    logo: "/logos/tokens/btc.png",
    role: "Ecosystem Reference",
  },
] as const;

export function resolveWalletBrand(
  connectorName?: string,
  connectorId?: string
): WalletBrandInfo {
  const haystack = `${connectorName ?? ""} ${connectorId ?? ""}`.toLowerCase();
  const matched = SUPPORTED_WALLETS.find((w) =>
    w.matchers.some((m) => haystack.includes(m))
  );
  return (
    matched ??
    SUPPORTED_WALLETS.find((w) => w.id === "browser") ??
    SUPPORTED_WALLETS[0]!
  );
}
