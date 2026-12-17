import { afterEach, describe, expect, it, vi } from "vitest";
import { QMS_TESTNET } from "@/config/network";
import {
  executeWithRpcFailover,
  fetchChainHeadSnapshot,
  fetchNativeBalance,
  QmsRpcError,
  resolveRpcEndpoints,
  verifyTransactionOnChain,
} from "@/lib/rpc";

describe("QMS Testnet RPC resilience and failover", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("resolves primary and valid backup RPC endpoints", () => {
    expect(resolveRpcEndpoints("https://backup.qms.test")).toEqual([
      QMS_TESTNET.rpcUrl,
      "https://backup.qms.test",
    ]);
    expect(resolveRpcEndpoints("not-a-url")).toEqual([QMS_TESTNET.rpcUrl]);
  });

  it("fails over to backup RPC when primary is unavailable or rate-limited", async () => {
    let primaryCalls = 0;
    const result = await executeWithRpcFailover(async (_client, rpcUrl) => {
      if (rpcUrl === QMS_TESTNET.rpcUrl) {
        primaryCalls += 1;
        throw new Error("HTTP 429 Too Many Requests");
      }
      return { ok: true, rpcUrl };
    }, "https://backup.qms.test");

    expect(primaryCalls).toBe(1);
    expect(result.usedBackup).toBe(true);
    expect(result.rpcUrl).toBe("https://backup.qms.test");
    expect(result.data.ok).toBe(true);
  });

  it("classifies timeout and rate-limit errors accurately when all endpoints fail", async () => {
    await expect(
      executeWithRpcFailover(async () => {
        throw new Error("Request timed out");
      })
    ).rejects.toMatchObject({ code: "TIMEOUT" });

    await expect(
      executeWithRpcFailover(async () => {
        throw new Error("429 rate limit exceeded");
      })
    ).rejects.toMatchObject({ code: "RATE_LIMITED" });
  });

  it("rejects RPC endpoints reporting a non-19480 chain ID", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x1" }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    await expect(fetchChainHeadSnapshot()).rejects.toBeInstanceOf(QmsRpcError);
    expect(fetchMock).toHaveBeenCalled();
  });

  it("reads native balance and verifies transaction receipts against mocked QMS RPC", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const payload = JSON.parse(String(init?.body ?? "{}")) as {
        id: number;
        method: string;
      };
      if (payload.method === "eth_chainId") {
        return new Response(
          JSON.stringify({ jsonrpc: "2.0", id: payload.id, result: "0x4c18" }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (payload.method === "eth_getBalance") {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: payload.id,
            result: "0x1bc16d674ec80000", // 2 QMS
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (payload.method === "eth_getTransactionByHash") {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: payload.id,
            result: {
              hash: `0x${"a".repeat(64)}`,
              from: "0x1111111111111111111111111111111111111111",
              to: "0x2222222222222222222222222222222222222222",
              value: "0xde0b6b3a7640000", // 1 QMS
              nonce: "0x1",
              gas: "0x5208",
              gasPrice: "0x3b9aca00",
              input: "0x",
              blockHash: `0x${"b".repeat(64)}`,
              blockNumber: "0xa",
              transactionIndex: "0x0",
              type: "0x0",
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (payload.method === "eth_getTransactionReceipt") {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: payload.id,
            result: {
              transactionHash: `0x${"a".repeat(64)}`,
              transactionIndex: "0x0",
              blockHash: `0x${"b".repeat(64)}`,
              blockNumber: "0xa",
              from: "0x1111111111111111111111111111111111111111",
              to: "0x2222222222222222222222222222222222222222",
              cumulativeGasUsed: "0x5208",
              gasUsed: "0x5208",
              effectiveGasPrice: "0x3b9aca00",
              logs: [],
              logsBloom: `0x${"0".repeat(512)}`,
              status: "0x1",
              type: "0x0",
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (payload.method === "eth_blockNumber") {
        return new Response(
          JSON.stringify({ jsonrpc: "2.0", id: payload.id, result: "0xc" }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({ jsonrpc: "2.0", id: payload.id, result: null }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    });

    const bal = await fetchNativeBalance(
      "0x1111111111111111111111111111111111111111"
    );
    expect(bal.data).toBe(2_000_000_000_000_000_000n);

    const verified = await verifyTransactionOnChain(
      `0x${"a".repeat(64)}` as `0x${string}`
    );
    expect(verified.status).toBe("success");
    expect(verified.valueWei).toBe(1_000_000_000_000_000_000n);
    expect(verified.confirmations).toBe(3);
  });
});
