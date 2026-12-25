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
import HomePage from "@/app/page";
import DashboardOverviewPage from "@/app/dashboard/page";
import PayPage from "@/app/pay/page";
import IntelligencePage from "@/app/intelligence/page";
import ActivityPage from "@/app/activity/page";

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
  useWriteContract: () => ({ writeContractAsync: vi.fn() }),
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

describe("Navigation, Footer, Overview, Pay, Intelligence, and Activity UI", () => {
  beforeEach(() => {
    vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            verifiedTransactions: [],
            paymentRequests: [],
            groupBills: [],
            explorerAddressTransactions: [],
            networkTransactions: [],
            blocks: [],
            dailyTransactions: [],
            backend: "local-file",
            fetchedAt: new Date().toISOString(),
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
    );
  });

  it("renders AppShell navigation, official resources, footer disclaimer, and mobile menu", () => {
    expect(PRIMARY_NAV_ITEMS.map((i) => i.href)).toEqual([
      "/dashboard",
      "/pay",
      "/intelligence",
      "/activity",
    ]);

    render(
      <AppShell>
        <div>Shell Content</div>
      </AppShell>
    );

    expect(screen.getByText("Shell Content")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Connect Wallet/i })).toBeInTheDocument();
    expect(screen.getByText(/WS Live/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Official QMS Resources/i).length).toBeGreaterThan(0);
    expect(
      screen.getByText(/not an official QMS product or endorsed by QMS/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/may be reset by network operators/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Source Repository on GitHub/i)
    ).not.toBeInTheDocument();

    for (const resource of QMS_OFFICIAL_RESOURCES) {
      const links = screen.getAllByRole("link", {
        name: new RegExp(resource.label, "i"),
      });
      expect(links.some((a) => a.getAttribute("href") === resource.url)).toBe(
        true
      );
    }

    fireEvent.click(screen.getByRole("button", { name: /Connect Wallet/i }));
    expect(
      screen.getByText(/Connect to QMS Pulse/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Works With EVM Wallets/i)
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Close connect wallet modal/i })
    );

    fireEvent.click(screen.getByRole("button", { name: /Open navigation menu/i }));
    expect(
      screen.getByRole("button", { name: /Close navigation menu/i })
    ).toBeInTheDocument();
  });

  it("keeps Official QMS Resources out of the inside workspace SidebarNav", () => {
    render(<SidebarNav />);
    expect(screen.getByText("Overview")).toBeInTheDocument();
    expect(screen.getByText("QMS Pay")).toBeInTheDocument();
    expect(screen.getByText("Block Intelligence")).toBeInTheDocument();
    expect(screen.getByText("Activity Center")).toBeInTheDocument();
    expect(
      screen.queryByText(/Official QMS Resources/i)
    ).not.toBeInTheDocument();
  });

  it("renders Landing Home matching the video-inspired hero, bento, 3-tab showcase, and CTA", async () => {
    render(<HomePage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /The future of QMS payments is here/i
    );
    expect(screen.getByText(/Next-gen QMS payments/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Evolving beyond traditional systems/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Our Solution streamlines QMS transactions/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Unlock the future of QMS payments/i)
    ).toBeInTheDocument();
    expect(screen.getAllByText("#147,400").length).toBeGreaterThan(0);

    // Switch interactive showcase tab
    fireEvent.click(screen.getByRole("button", { name: /Show Payment Links & QR/i }));
    expect(screen.getByText(/QMS Links & QR/i)).toBeInTheDocument();
  });

  it("renders Dashboard Overview with holdings card, live tiles, and RPC block height", async () => {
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

  it("validates Send QMS form and switches QMS Pay tabs cleanly", () => {
    render(<PayPage />);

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

    const splitTab = screen.getByRole("tab", { name: /Group Split/i });
    fireEvent.mouseDown(splitTab);
    fireEvent.click(splitTab);
    expect(screen.getByText(/Create Group Split/i)).toBeInTheDocument();
  });

  it("renders Block Intelligence charts and Activity Center filter controls", async () => {
    render(<IntelligencePage />);
    expect(await screen.findByText("Difficulty History")).toBeInTheDocument();
    expect(screen.getByText("Latest Blocks")).toBeInTheDocument();

    render(<ActivityPage />);
    const input = await screen.findByLabelText("Search activity");
    fireEvent.change(input, { target: { value: "0xdeadbeef" } });
    expect(
      await screen.findByText(/No records matching "0xdeadbeef"/i)
    ).toBeInTheDocument();
  });
});
