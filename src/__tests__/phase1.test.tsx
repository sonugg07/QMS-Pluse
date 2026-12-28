import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PRIMARY_NAV_ITEMS } from "@/config/navigation";
import {
  QMS_OFFICIAL_RESOURCES,
  QMS_TESTNET,
  getExplorerAddressUrl,
  getExplorerBlockUrl,
  getExplorerTxUrl,
} from "@/config/network";
import { truncateHex } from "@/lib/utils";
import { AppShell } from "@/components/layout/app-shell";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import HomePage from "@/app/page";
import DashboardOverviewPage from "@/app/dashboard/page";
import PayPage from "@/app/pay/page";
import StrategyLabPage from "@/app/strategy/page";
import GovernanceRewardsPage from "@/app/governance/page";
import IntelligencePage from "@/app/intelligence/page";
import ActivityPage from "@/app/activity/page";
import SettingsPage from "@/app/settings/page";
import HelpCenterPage from "@/app/help/page";
import { FEATURE_GUIDES, GENERAL_FAQS } from "@/config/help-content";

vi.mock("wagmi", () => ({
  useAccount: () => ({
    address: undefined,
    chainId: undefined,
    isConnected: false,
    connector: undefined,
  }),
  useBalance: () => ({ data: undefined, refetch: vi.fn() }),
  useConnect: () => ({
    connectors: [],
    connect: vi.fn(),
    connectAsync: vi.fn(),
    isPending: false,
    error: null,
  }),
  useDisconnect: () => ({ disconnect: vi.fn() }),
  useSwitchChain: () => ({ switchChainAsync: vi.fn(), isPending: false }),
  useEstimateGas: () => ({ data: undefined }),
  useGasPrice: () => ({ data: 1_000_000_000n }),
  useSendTransaction: () => ({
    data: undefined,
    isPending: false,
    error: null,
    sendTransaction: vi.fn(),
    sendTransactionAsync: vi.fn(),
    reset: vi.fn(),
  }),
  useWaitForTransactionReceipt: () => ({
    data: undefined,
    isLoading: false,
    isSuccess: false,
    isError: false,
    error: null,
  }),
  usePublicClient: () => undefined,
  useWalletClient: () => ({ data: undefined }),
  useWriteContract: () => ({
    data: undefined,
    isPending: false,
    error: null,
    writeContractAsync: vi.fn(),
  }),
  useSignMessage: () => ({ signMessageAsync: vi.fn() }),
}));

vi.mock("@/components/providers/web3-provider", () => ({
  useQmsPulse: () => ({
    rpcStatus: "connected",
    transportMode: "websocket",
    wsConnected: true,
    wsError: null,
    head: {
      chainId: 19480,
      chainIdVerified: true,
      latestBlockNumber: 147400n,
      latestBlockTimestamp: Date.now(),
      latestTxCount: 12,
      finalizedBlockNumber: 147398n,
      finalityLagBlocks: 2,
      gasPriceWei: 100000000n,
      difficulty: null,
      activeRpcUrl: "https://rpc.testnet.qms.finance",
      usedBackup: false,
      latencyMs: 42,
      fetchedAt: new Date().toISOString(),
    },
    rpcError: null,
    lastUpdatedAt: new Date().toISOString(),
    backupRpcUrl: null,
    setBackupRpcUrl: vi.fn(),
    refreshHead: vi.fn(),
    authenticatedAddress: null,
    isAuthenticating: false,
    authError: null,
    signInWithWallet: vi.fn(),
    signOutWallet: vi.fn(),
  }),
}));

describe("QMS Testnet configuration and official resources", () => {
  it("exposes verified QMS Testnet HTTPS, WebSocket, faucet, and status URLs", () => {
    expect(QMS_TESTNET.name).toBe("QMS Testnet");
    expect(QMS_TESTNET.chainId).toBe(19480);
    expect(QMS_TESTNET.rpcUrl).toBe("https://rpc.testnet.qms.finance");
    expect(QMS_TESTNET.wsRpcUrl).toBe("wss://rpc.testnet.qms.finance");
    expect(QMS_TESTNET.explorerUrl).toBe("https://testnet.qmsscan.io");
    expect(QMS_TESTNET.faucetUrl).toBe("https://faucet.testnet.qms.finance");
    expect(QMS_TESTNET.statusUrl).toBe("https://status.testnet.qms.finance");
  });

  it("includes all 7 official QMS resource destinations", () => {
    expect(QMS_OFFICIAL_RESOURCES.map((r) => r.url)).toEqual([
      "https://qms.finance/",
      "https://docs.qms.finance/",
      "https://x.com/QMSnetwork",
      "https://t.me/QMSNetworkOfficial",
      "https://testnet.qmsscan.io",
      "https://faucet.testnet.qms.finance",
      "https://status.testnet.qms.finance",
    ]);
  });

  it("formats explorer URLs and hex truncation", () => {
    expect(getExplorerAddressUrl("0x1234")).toBe(
      "https://testnet.qmsscan.io/address/0x1234"
    );
    expect(getExplorerTxUrl("0xabcd")).toBe(
      "https://testnet.qmsscan.io/tx/0xabcd"
    );
    expect(getExplorerBlockUrl(42)).toBe(
      "https://testnet.qmsscan.io/block/42"
    );
    expect(truncateHex("0x1234567890abcdef1234567890abcdef12345678")).toBe(
      "0x1234…5678"
    );
  });
});

describe("Navigation, Footer, Landing, Workspace, and Upgraded Modules", () => {
  beforeEach(() => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/strategy") || url.includes("/api/governance")) {
        return new Response(
          JSON.stringify({
            contractAddress: null,
            contractDeployed: false,
            records: [],
            history: [],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          verifiedTransactions: [],
          privateInvoices: [],
          strategyRecords: [],
          governanceActivity: [],
          explorerAddressTransactions: [],
          networkTransactions: [],
          blocks: [],
          dailyTransactions: [],
          backend: "local-file",
          fetchedAt: new Date().toISOString(),
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    });
  });

  it("exposes exact 7-item navigation structure with one-line descriptions", () => {
    expect(PRIMARY_NAV_ITEMS.map((i) => i.href)).toEqual([
      "/dashboard",
      "/pay",
      "/strategy",
      "/governance",
      "/intelligence",
      "/activity",
      "/settings",
    ]);
    expect(PRIMARY_NAV_ITEMS.map((i) => i.label)).toEqual([
      "Overview",
      "QMS Pay",
      "Strategy Lab",
      "Governance & Rewards",
      "Block Intelligence",
      "Activity Center",
      "Settings",
    ]);
  });

  it("renders AppShell navigation, official resources, footer disclaimer, and mobile menu", () => {
    render(
      <AppShell>
        <div>Shell Content</div>
      </AppShell>
    );

    expect(screen.getByText("Shell Content")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Connect Wallet/i })
    ).toBeInTheDocument();
    expect(screen.queryByText(/WS Live/i)).not.toBeInTheDocument();
    expect(
      screen.getByText(/not an official QMS product or endorsed by QMS/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Group Split/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Payment Links/i)).not.toBeInTheDocument();

    for (const resource of QMS_OFFICIAL_RESOURCES) {
      const links = screen.getAllByRole("link", {
        name: new RegExp(resource.label, "i"),
      });
      expect(links.some((a) => a.getAttribute("href") === resource.url)).toBe(
        true
      );
    }

    fireEvent.click(screen.getByRole("button", { name: /Connect Wallet/i }));
    expect(screen.getByText(/Connect to QMS Pulse/i)).toBeInTheDocument();
    expect(screen.getByText(/Works With EVM Wallets/i)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Close connect wallet modal/i })
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Open navigation menu/i })
    );
    expect(
      screen.getByRole("button", { name: /Close navigation menu/i })
    ).toBeInTheDocument();
  });

  it("renders SidebarNav with 7 items and keeps Official QMS Resources out", () => {
    render(<SidebarNav />);
    for (const item of PRIMARY_NAV_ITEMS) {
      expect(screen.getByText(item.label)).toBeInTheDocument();
      expect(screen.getByText(item.description)).toBeInTheDocument();
    }
    expect(
      screen.queryByText(/Official QMS Resources/i)
    ).not.toBeInTheDocument();
  });

  it("renders focused Landing Page without Group Split or QR Payment Links", async () => {
    render(<HomePage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /Payments\. Privacy\. Powered by QMS\./i
    );
    expect(
      screen.getByText(
        /Explore the QMS ecosystem in one place\. Make payments, manage strategies, participate in governance/i
      )
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Launch App/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Explore Network/i)).toBeInTheDocument();
    expect(screen.getByText(/Block Intelligence Preview/i)).toBeInTheDocument();
    expect(
      screen.queryByText(/Live QMS Testnet Telemetry/i)
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Group Split/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/QR Payment/i)).not.toBeInTheDocument();
  });

  it("renders Dashboard Overview with live QMS metrics", async () => {
    render(<DashboardOverviewPage />);
    expect(screen.getByText("Welcome to QMS Pulse")).toBeInTheDocument();
    expect(screen.getByText("Real QMS Testnet Balance")).toBeInTheDocument();
    expect(screen.getByText("Network Status")).toBeInTheDocument();
    expect(screen.getByText("Latest Block Height")).toBeInTheDocument();
    expect(screen.getByText("Transaction Activity")).toBeInTheDocument();
    expect(screen.getByText("Finality Status")).toBeInTheDocument();
    expect(screen.getByText("#147,400")).toBeInTheDocument();
    expect(await screen.findByText("Live Block Feed")).toBeInTheDocument();
  });

  it("renders upgraded QMS Pay tabs without Group Split or Payment Links", () => {
    render(<PayPage />);

    expect(screen.queryByRole("tab", { name: /Group Split/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Payment Links/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Review Transfer/i }));
    expect(
      screen.getByText(/Connect your MetaMask or Rabby wallet first/i)
    ).toBeInTheDocument();

    const receiveTab = screen.getByRole("tab", { name: /Receive/i });
    fireEvent.mouseDown(receiveTab);
    fireEvent.click(receiveTab);
    expect(
      screen.getByText(/Connect your wallet to receive QMS/i)
    ).toBeInTheDocument();

    const memoTab = screen.getByRole("tab", { name: /Encrypted Memo/i });
    fireEvent.mouseDown(memoTab);
    fireEvent.click(memoTab);
    expect(
      screen.getByText(/Encryption & Key Management/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Create Encrypted Memo/i)).toBeInTheDocument();
    expect(
      screen.getByLabelText(/One-Time Access Code \(Manual or Auto-Generated\)/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Generate Code/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Memos Received/i)).toBeInTheDocument();
    expect(screen.getByText(/Memos Sent/i)).toBeInTheDocument();
    expect(screen.getByText(/Payment Received/i)).toBeInTheDocument();
    expect(screen.getByText(/Payment Sent/i)).toBeInTheDocument();
    expect(screen.getByText(/Public Payment Activity/i)).toBeInTheDocument();

    const invoiceTab = screen.getByRole("tab", { name: /Private Invoices/i });
    fireEvent.mouseDown(invoiceTab);
    fireEvent.click(invoiceTab);
    expect(
      screen.getByRole("button", { name: /Create Private Invoice/i })
    ).toBeInTheDocument();
  });

  it("renders Strategy Lab and Governance & Rewards with honest not-deployed boundary", async () => {
    render(<StrategyLabPage />);
    expect(
      await screen.findByText(/Strategy Vault Contract Not Deployed/i)
    ).toBeInTheDocument();

    render(<GovernanceRewardsPage />);
    expect(
      await screen.findByText(/Governance & Rewards Contract Not Deployed/i)
    ).toBeInTheDocument();
  });

  it("renders Block Intelligence, Activity Center, and Settings", async () => {
    render(<IntelligencePage />);
    expect(await screen.findByText("Difficulty History")).toBeInTheDocument();
    expect(screen.getByText("Latest Blocks")).toBeInTheDocument();

    render(<ActivityPage />);
    const input = await screen.findByLabelText("Search activity");
    fireEvent.change(input, { target: { value: "0xdeadbeef" } });
    expect(
      await screen.findByText(/No records matching "0xdeadbeef"/i)
    ).toBeInTheDocument();

    render(<SettingsPage />);
    expect(
      screen.getByText(/Application & RPC Preferences/i)
    ).toBeInTheDocument();
  });

  it("renders How It Works guide and all 12 FAQs cleanly on Landing Page and /help", () => {
    const { unmount } = render(<HomePage />);
    expect(
      screen.getByText(/Client-side payment privacy and honest finality verification/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/How It Works/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Frequently asked questions/i)
    ).toBeInTheDocument();

    for (const guide of FEATURE_GUIDES) {
      expect(screen.getAllByText(guide.title).length).toBeGreaterThan(0);
    }

    for (const faq of GENERAL_FAQS) {
      expect(screen.getByText(faq.question)).toBeInTheDocument();
    }

    unmount();

    render(<HelpCenterPage />);
    expect(
      screen.getByRole("heading", { name: /Help & How QMS Pulse Works/i })
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /What are Quantum \+ Privacy features\?/i })
    );
    expect(
      screen.getAllByText(/AES-256-GCM/i).length
    ).toBeGreaterThan(0);
  });

  it("keeps Quantum + Privacy guide inside QMS Pay without adding extra nav items", () => {
    render(<PayPage />);
    const toggle = screen.getByRole("button", {
      name: /QMS Pay & Quantum \+ Privacy Guide/i,
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByText(/Quantum \+ Privacy \(Inside QMS Pay\)/i)
    ).toBeInTheDocument();
  });

  it("defaults to light theme and toggles cleanly between light and dark modes", () => {
    window.localStorage.removeItem("qms-pulse-theme");
    document.documentElement.classList.remove("dark");

    render(
      <ThemeProvider>
        <ThemeToggle showLabels />
      </ThemeProvider>
    );

    const lightBtn = screen.getByRole("button", {
      name: /Switch to Light theme/i,
    });
    const darkBtn = screen.getByRole("button", {
      name: /Switch to Dark theme/i,
    });

    expect(lightBtn).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    fireEvent.click(darkBtn);
    expect(darkBtn).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(window.localStorage.getItem("qms-pulse-theme")).toBe("dark");

    fireEvent.click(lightBtn);
    expect(lightBtn).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(window.localStorage.getItem("qms-pulse-theme")).toBe("light");
  });
});
