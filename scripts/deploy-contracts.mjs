import { createPublicClient, createWalletClient, defineChain, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import fs from "node:fs";
import path from "node:path";
import solc from "solc";

const RPC_URL =
  process.env.NEXT_PUBLIC_QMS_RPC_URL?.trim() ||
  "https://rpc.testnet.qms.finance";
const CHAIN_ID = Number(process.env.NEXT_PUBLIC_QMS_CHAIN_ID || "19480");
const PRIVATE_KEY = process.env.DEPLOYER_PRIVATE_KEY?.trim();

if (!PRIVATE_KEY || !/^0x[a-fA-F0-9]{64}$/.test(PRIVATE_KEY)) {
  console.error(
    "Set DEPLOYER_PRIVATE_KEY=0x... (funded with QMS Testnet gas) before running this script."
  );
  process.exit(1);
}

function compile(fileName, contractName) {
  const source = fs.readFileSync(
    path.join(process.cwd(), "contracts", "src", fileName),
    "utf8"
  );
  const out = JSON.parse(
    solc.compile(
      JSON.stringify({
        language: "Solidity",
        sources: { [fileName]: { content: source } },
        settings: {
          optimizer: { enabled: true, runs: 200 },
          evmVersion: "paris",
          outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
        },
      })
    )
  );
  const errors = (out.errors || []).filter((e) => e.severity === "error");
  if (errors.length) {
    throw new Error(errors.map((e) => e.formattedMessage).join("\n"));
  }
  const c = out.contracts[fileName][contractName];
  return { abi: c.abi, bytecode: `0x${c.evm.bytecode.object}` };
}

const chain = defineChain({
  id: CHAIN_ID,
  name: "QMS Testnet",
  nativeCurrency: { name: "QMS", symbol: "QMS", decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
});

const account = privateKeyToAccount(PRIVATE_KEY);
const publicClient = createPublicClient({ chain, transport: http(RPC_URL) });
const walletClient = createWalletClient({
  account,
  chain,
  transport: http(RPC_URL),
});

const actualChainId = await publicClient.getChainId();
if (actualChainId !== CHAIN_ID) {
  throw new Error(`Expected chain ${CHAIN_ID}, got ${actualChainId}`);
}

const strat = compile("QmsStrategyVault.sol", "QmsStrategyVault");
const gov = compile("QmsGovernanceRewards.sol", "QmsGovernanceRewards");
const memo = compile("QmsMemoEscrow.sol", "QmsMemoEscrow");

console.log(`Deploying from ${account.address} on Chain ${CHAIN_ID}...`);

const stratHash = await walletClient.deployContract({
  abi: strat.abi,
  bytecode: strat.bytecode,
  args: [50n],
});
const stratReceipt = await publicClient.waitForTransactionReceipt({
  hash: stratHash,
});
console.log(`NEXT_PUBLIC_STRATEGY_CONTRACT_ADDRESS=${stratReceipt.contractAddress}`);

const govHash = await walletClient.deployContract({
  abi: gov.abi,
  bytecode: gov.bytecode,
  args: [],
});
const govReceipt = await publicClient.waitForTransactionReceipt({
  hash: govHash,
});
console.log(
  `NEXT_PUBLIC_GOVERNANCE_CONTRACT_ADDRESS=${govReceipt.contractAddress}`
);

const memoHash = await walletClient.deployContract({
  abi: memo.abi,
  bytecode: memo.bytecode,
  args: [],
});
const memoReceipt = await publicClient.waitForTransactionReceipt({
  hash: memoHash,
});
console.log(
  `NEXT_PUBLIC_MEMO_ESCROW_CONTRACT_ADDRESS=${memoReceipt.contractAddress}`
);
