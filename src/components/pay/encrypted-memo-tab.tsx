"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Rocket,
  RotateCcw,
  Send,
  Shield,
  ShieldAlert,
  Unlock,
} from "lucide-react";
import { isAddress, keccak256, toHex, zeroAddress, type Address } from "viem";
import {
  useAccount,
  usePublicClient,
  useSignMessage,
  useWalletClient,
  useWriteContract,
} from "wagmi";
import { getExplorerAddressUrl, getExplorerTxUrl, QMS_TESTNET } from "@/config/network";
import {
  CANONICAL_QMS_TOKENS,
  ERC20_MINIMAL_ABI,
  formatTokenUnits,
  parseTokenAmountUnits,
} from "@/config/tokens";
import {
  detectEscrowProtocolVersion,
  MEMO_ESCROW_CONTRACT_STORAGE_KEY,
  QMS_MEMO_ESCROW_ABI,
  QMS_MEMO_ESCROW_BYTECODE,
  QMS_MEMO_ESCROW_CONTRACT_ADDRESS,
  readEscrowMemoCompat,
} from "@/contracts/qmsMemoEscrow";
import { formatRelativeTime } from "@/lib/format";
import type { PublicEncryptedMemoRecord } from "@/lib/persistence";
import {
  decodeShareBox,
  decryptPrivateContent,
  deriveAccessCodeCommitment,
  encodeShareBox,
  encryptPrivateContent,
  generateMemoIdHex,
  generateOneTimeAccessCode,
  parseMemoShareLink,
  type SharedBoxEnvelope,
} from "@/lib/privacy-crypto";
import { cn, truncateHex } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/dashboard/empty-state";
import {
  TokenSelector,
  type SelectableToken,
} from "@/components/pay/token-selector";
import { useQmsPulse } from "@/components/providers/web3-provider";
import { useToast } from "@/components/ui/toast";
import type {
  EscrowPublicStatus,
  PublicEscrowPaymentRecord,
} from "@/app/api/memos/escrow/route";

type MemoRoleTab =
  | "memos_received"
  | "memos_sent"
  | "payments_received"
  | "payments_sent";

type ExplorerStatusFilter = "ALL" | EscrowPublicStatus;

function friendlyWalletError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (lower.includes("user rejected") || lower.includes("rejected the request") || lower.includes("denied transaction")) {
    return "Transaction or signature was rejected in your wallet.";
  }
  if (lower.includes("insufficient funds") || lower.includes("exceeds balance")) {
    return "Insufficient QMS balance to cover value and network gas fees.";
  }
  if (lower.includes("feeontransferunsupported")) {
    return "This ERC-20 token charges transfer fees and is not supported by QmsMemoEscrow.";
  }
  if (lower.includes("selftransfernotallowed")) {
    return "Recipient wallet must be different from your connected sender wallet.";
  }
  if (lower.includes("accesscodealreadyused")) {
    return "This access code has already been used.";
  }
  if (lower.includes("accesscodeexpired")) {
    return "This access code has expired.";
  }
  if (lower.includes("invalidaccesscode")) {
    return "Invalid access code for this memo.";
  }
  if (lower.includes("envelopetoolarge")) {
    return "Encrypted memo exceeds maximum on-chain size (4 KB).";
  }
  if (lower.includes("memonotfound")) {
    return "Memo ID was not found on this QmsMemoEscrow contract.";
  }
  if (lower.includes("escrowexpired")) {
    return "This escrow payment has expired and can no longer be claimed.";
  }
  if (lower.includes("escrownotexpired")) {
    return "This payment cannot be refunded before its expiration timestamp.";
  }
  if (lower.includes("unauthorizedrecipient")) {
    return "Only the authorized recipient wallet can perform this action.";
  }
  if (lower.includes("unauthorizedsender")) {
    return "Only the original sender wallet can refund this expired payment.";
  }
  return msg.length > 180 ? `${msg.slice(0, 177)}...` : msg;
}

function getPaymentBadgeVariant(
  status: string | undefined
): "success" | "warning" | "destructive" | "cyan" | "secondary" {
  switch (status?.toUpperCase()) {
    case "CLAIMED":
      return "success";
    case "LOCKED":
      return "cyan";
    case "EXPIRED":
      return "warning";
    case "REFUNDED":
      return "secondary";
    default:
      return "secondary";
  }
}

interface EncryptedMemoTabProps {
  initialMemoId?: string;
  initialContractAddress?: string;
}

export function EncryptedMemoTab({
  initialMemoId,
  initialContractAddress,
}: EncryptedMemoTabProps = {}) {
  const { address, chainId, isConnected } = useAccount();
  const { authenticatedAddress } = useQmsPulse();
  const publicClient = usePublicClient({ chainId: QMS_TESTNET.chainId });
  const { data: walletClient } = useWalletClient({
    chainId: QMS_TESTNET.chainId,
  });
  const { writeContractAsync } = useWriteContract();
  const { signMessageAsync } = useSignMessage();
  const { pushToast } = useToast();

  // Escrow contract state
  const [savedContractAddress, setSavedContractAddress] =
    useState<Address | null>(QMS_MEMO_ESCROW_CONTRACT_ADDRESS);
  const [customContractInput, setCustomContractInput] = useState("");
  const [deployingContract, setDeployingContract] = useState(false);

  // Create form state
  const [recipient, setRecipient] = useState("");
  const [plaintext, setPlaintext] = useState("");
  const [manualAccessCode, setManualAccessCode] = useState("");
  const [expiryLocal, setExpiryLocal] = useState("");
  const [attachPayment, setAttachPayment] = useState(false);
  const [selectedToken, setSelectedToken] = useState<SelectableToken>({
    ...CANONICAL_QMS_TOKENS[0]!,
    balanceWei: null,
    supported: true,
  });
  const [paymentAmount, setPaymentAmount] = useState("");
  const [txProgress, setTxProgress] = useState<string | null>(null);
  const [pendingTxHash, setPendingTxHash] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Issued one-time code banner shown ONCE immediately after confirmed creation
  const [issuedReceipt, setIssuedReceipt] = useState<{
    memoId: string;
    accessCode: string;
    shareUrl: string;
    recipient: string;
    txHash: string;
    expiresAt: string | null;
    paymentSummary: string | null;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  // Dashboard memos + redemption + claim/refund
  const [memos, setMemos] = useState<PublicEncryptedMemoRecord[]>([]);
  const [loadingMemos, setLoadingMemos] = useState(false);
  const [roleTab, setRoleTab] = useState<MemoRoleTab>("memos_received");
  const [redeemInputs, setRedeemInputs] = useState<Record<string, string>>({});
  const [directMemoQuery, setDirectMemoQuery] = useState(initialMemoId ?? "");
  const [directCodeInput, setDirectCodeInput] = useState("");
  const [sharedBox, setSharedBox] = useState<SharedBoxEnvelope | null>(null);
  const [directError, setDirectError] = useState<string | null>(null);
  const [directDecrypted, setDirectDecrypted] = useState<{
    memoId: string;
    message: string;
    sender: string;
  } | null>(null);
  const [redeemingDirect, setRedeemingDirect] = useState(false);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [decryptedMessages, setDecryptedMessages] = useState<
    Record<string, string>
  >({});
  const [memoActionErrors, setMemoActionErrors] = useState<
    Record<string, string>
  >({});

  // Public Blockchain Payment Explorer state
  const [escrowDeployed, setEscrowDeployed] = useState(false);
  const [escrowProtocolVersion, setEscrowProtocolVersion] = useState<1 | 2 | null>(null);
  const [escrowRecords, setEscrowRecords] = useState<
    PublicEscrowPaymentRecord[]
  >([]);
  const [loadingExplorer, setLoadingExplorer] = useState(true);
  const [explorerStatusFilter, setExplorerStatusFilter] =
    useState<ExplorerStatusFilter>("ALL");

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (
      initialContractAddress &&
      isAddress(initialContractAddress) &&
      !QMS_MEMO_ESCROW_CONTRACT_ADDRESS
    ) {
      window.localStorage.setItem(
        MEMO_ESCROW_CONTRACT_STORAGE_KEY,
        initialContractAddress
      );
      setSavedContractAddress(initialContractAddress as Address);
    } else if (!QMS_MEMO_ESCROW_CONTRACT_ADDRESS) {
      const saved = window.localStorage.getItem(MEMO_ESCROW_CONTRACT_STORAGE_KEY);
      if (saved && isAddress(saved)) {
        setSavedContractAddress(saved as Address);
      }
    }

    if (initialMemoId) {
      setDirectMemoQuery(initialMemoId);
    }

    const hash = window.location.hash;
    if (hash && hash.includes("box=")) {
      const boxParam = new URLSearchParams(hash.slice(1)).get("box");
      if (boxParam) {
        const decoded = decodeShareBox(boxParam);
        if (decoded) {
          setSharedBox(decoded);
          setDirectMemoQuery(decoded.memoId);
          if (decoded.code) {
            setDirectCodeInput(decoded.code);
          }
          if (
            decoded.contract &&
            isAddress(decoded.contract) &&
            !QMS_MEMO_ESCROW_CONTRACT_ADDRESS
          ) {
            window.localStorage.setItem(
              MEMO_ESCROW_CONTRACT_STORAGE_KEY,
              decoded.contract
            );
            setSavedContractAddress(decoded.contract as Address);
          }
        }
      }
    }
  }, [initialContractAddress, initialMemoId]);

  const activeContractAddress =
    QMS_MEMO_ESCROW_CONTRACT_ADDRESS ?? savedContractAddress;

  const loadMemos = useCallback(async () => {
    if (!address) {
      setMemos([]);
      return;
    }
    setLoadingMemos(true);
    try {
      const params = new URLSearchParams({ address });
      if (activeContractAddress) {
        params.set("contractAddress", activeContractAddress);
      }
      const res = await fetch(`/api/memos?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as {
          memos?: PublicEncryptedMemoRecord[];
          contractAddress?: string | null;
          escrowProtocolVersion?: 1 | 2 | null;
        };
        setMemos(json.memos ?? []);
        if (json.escrowProtocolVersion) {
          setEscrowProtocolVersion(json.escrowProtocolVersion);
        }
        if (
          json.contractAddress &&
          isAddress(json.contractAddress) &&
          !activeContractAddress &&
          !QMS_MEMO_ESCROW_CONTRACT_ADDRESS
        ) {
          setSavedContractAddress(json.contractAddress as Address);
          if (typeof window !== "undefined") {
            window.localStorage.setItem(
              MEMO_ESCROW_CONTRACT_STORAGE_KEY,
              json.contractAddress
            );
          }
        }
      }
    } finally {
      setLoadingMemos(false);
    }
  }, [address, activeContractAddress]);

  const loadPublicExplorer = useCallback(async () => {
    setLoadingExplorer(true);
    try {
      const params = new URLSearchParams();
      if (activeContractAddress) {
        params.set("contractAddress", activeContractAddress);
      }
      if (explorerStatusFilter !== "ALL") {
        params.set("status", explorerStatusFilter);
      }
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await fetch(`/api/memos/escrow${qs}`, { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as {
          contractAddress?: string | null;
          contractDeployed?: boolean;
          protocolVersion?: 1 | 2 | null;
          records?: PublicEscrowPaymentRecord[];
        };
        setEscrowDeployed(Boolean(json.contractDeployed));
        if (json.protocolVersion) {
          setEscrowProtocolVersion(json.protocolVersion);
        } else if (!json.contractDeployed) {
          setEscrowProtocolVersion(null);
        }
        setEscrowRecords(json.records ?? []);
        if (
          json.contractAddress &&
          isAddress(json.contractAddress) &&
          !activeContractAddress &&
          !QMS_MEMO_ESCROW_CONTRACT_ADDRESS
        ) {
          setSavedContractAddress(json.contractAddress as Address);
          if (typeof window !== "undefined") {
            window.localStorage.setItem(
              MEMO_ESCROW_CONTRACT_STORAGE_KEY,
              json.contractAddress
            );
          }
        }
      }
    } finally {
      setLoadingExplorer(false);
    }
  }, [activeContractAddress, explorerStatusFilter]);

  useEffect(() => {
    void loadMemos();
  }, [loadMemos]);

  useEffect(() => {
    void loadPublicExplorer();
  }, [loadPublicExplorer]);

  // Clear stale decrypted browser memory when wallet changes
  useEffect(() => {
    setDecryptedMessages({});
    setMemoActionErrors({});
    setDirectDecrypted(null);
    setDirectError(null);
  }, [address]);

  async function handleDeployEscrowContract() {
    if (!isConnected || !address || !walletClient) {
      pushToast({
        title: "Connect wallet first",
        description: `Connect MetaMask or Rabby on ${QMS_TESTNET.name} (${QMS_TESTNET.chainId}).`,
        variant: "error",
      });
      return;
    }
    if (chainId !== QMS_TESTNET.chainId) {
      pushToast({
        title: "Wrong network",
        description: `Switch to ${QMS_TESTNET.name} (Chain ${QMS_TESTNET.chainId}).`,
        variant: "error",
      });
      return;
    }
    if (!publicClient) return;

    setDeployingContract(true);
    try {
      const hash = await walletClient.deployContract({
        abi: QMS_MEMO_ESCROW_ABI,
        bytecode: QMS_MEMO_ESCROW_BYTECODE,
        args: [],
        account: address,
      });

      pushToast({
        title: "Deployment submitted",
        description: "Waiting for QMS Testnet confirmation…",
        variant: "info",
      });

      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (!receipt.contractAddress || receipt.status !== "success") {
        throw new Error("QmsMemoEscrow deployment failed on-chain.");
      }

      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          MEMO_ESCROW_CONTRACT_STORAGE_KEY,
          receipt.contractAddress
        );
      }
      setSavedContractAddress(receipt.contractAddress);
      setEscrowProtocolVersion(2);
      setEscrowDeployed(true);
      await fetch("/api/memos/escrow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register_contract",
          contractAddress: receipt.contractAddress,
        }),
      }).catch(() => {});
      pushToast({
        title: "QmsMemoEscrow deployed",
        description: `Live at ${truncateHex(receipt.contractAddress)} on Chain ${QMS_TESTNET.chainId}.`,
        variant: "success",
      });
      await Promise.all([loadMemos(), loadPublicExplorer()]);
    } catch (err) {
      pushToast({
        title: "Deployment failed",
        description: friendlyWalletError(err),
        variant: "error",
      });
    } finally {
      setDeployingContract(false);
    }
  }

  async function handleConnectExistingContract(e: React.FormEvent) {
    e.preventDefault();
    const candidate = customContractInput.trim();
    if (!isAddress(candidate)) {
      pushToast({
        title: "Invalid address",
        description: "Enter a valid QmsMemoEscrow contract address.",
        variant: "error",
      });
      return;
    }
    if (publicClient) {
      const code = await publicClient
        .getCode({ address: candidate as Address })
        .catch(() => null);
      if (!code || code === "0x") {
        pushToast({
          title: "No contract bytecode",
          description: `Address ${truncateHex(candidate)} has no deployed contract on Chain ${QMS_TESTNET.chainId}.`,
          variant: "error",
        });
        return;
      }
    }
    if (typeof window !== "undefined") {
      window.localStorage.setItem(MEMO_ESCROW_CONTRACT_STORAGE_KEY, candidate);
    }
    setSavedContractAddress(candidate as Address);
    setCustomContractInput("");
    await fetch("/api/memos/escrow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "register_contract",
        contractAddress: candidate,
      }),
    }).catch(() => {});
    pushToast({
      title: "Escrow contract linked",
      description: `Using ${truncateHex(candidate)} on ${QMS_TESTNET.name}.`,
      variant: "success",
    });
    await Promise.all([loadMemos(), loadPublicExplorer()]);
  }

  async function handleCreateEncryptedMemo(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setIssuedReceipt(null);
    setPendingTxHash(null);
    setTxProgress(null);

    if (!isConnected || !address) {
      setFormError("Connect your MetaMask or Rabby wallet first.");
      return;
    }
    if (chainId !== QMS_TESTNET.chainId) {
      setFormError(
        `Wrong network detected. Switch to ${QMS_TESTNET.name} (Chain ID ${QMS_TESTNET.chainId}).`
      );
      return;
    }

    const trimmedRecipient = recipient.trim();
    if (!isAddress(trimmedRecipient)) {
      setFormError("Enter a valid recipient EVM wallet address.");
      return;
    }
    if (trimmedRecipient.toLowerCase() === zeroAddress) {
      setFormError("Recipient address cannot be the zero address.");
      return;
    }
    if (trimmedRecipient.toLowerCase() === address.toLowerCase()) {
      setFormError(
        "Recipient wallet address must be another wallet (cannot match your sender wallet)."
      );
      return;
    }

    if (!plaintext.trim()) {
      setFormError("Enter a private memo message to encrypt.");
      return;
    }

    const trimmedManualCode = manualAccessCode.trim();
    if (trimmedManualCode && trimmedManualCode.length < 6) {
      setFormError(
        "Custom manual access code must be at least 6 characters (or leave blank to auto-generate)."
      );
      return;
    }

    let expiresAtIso: string | null = null;
    let expiresAtUnix = 0n;
    if (expiryLocal.trim()) {
      const parsedMs = Date.parse(expiryLocal);
      if (!Number.isFinite(parsedMs) || parsedMs <= Date.now() + 30_000) {
        setFormError(
          "Optional expiry date must be at least 1 minute in the future."
        );
        return;
      }
      expiresAtIso = new Date(parsedMs).toISOString();
      expiresAtUnix = BigInt(Math.floor(parsedMs / 1000));
    }

    let paymentUnits = 0n;
    if (attachPayment) {
      if (!selectedToken.supported || !selectedToken.verified) {
        setFormError("Select a verified and supported token on QMS Testnet.");
        return;
      }
      try {
        paymentUnits = parseTokenAmountUnits(
          paymentAmount,
          selectedToken.decimals
        );
      } catch (err) {
        setFormError(
          err instanceof Error ? err.message : "Invalid payment amount."
        );
        return;
      }

      if (selectedToken.balanceWei !== null) {
        const bal = BigInt(selectedToken.balanceWei);
        if (paymentUnits > bal) {
          setFormError(
            `Insufficient ${selectedToken.symbol} balance (${formatTokenUnits(bal, selectedToken.decimals, 6)} available).`
          );
          return;
        }
      }
    }

    if (!activeContractAddress || !escrowDeployed) {
      setFormError(
        "QmsMemoEscrow contract is not deployed on Chain 19480 yet. Deploy or connect the contract above before submitting on-chain memos."
      );
      return;
    }

    if (!publicClient) {
      setFormError("QMS Testnet RPC client is unavailable.");
      return;
    }

    setSubmitting(true);
    try {
      const protocolVer = await detectEscrowProtocolVersion(
        publicClient,
        activeContractAddress
      );
      if (protocolVer < 2) {
        throw new Error(
          "Connected QmsMemoEscrow is legacy v1. Click 'Upgrade to v2 (Wallet Tx)' above so recipients can decrypt cross-browser using only the access code."
        );
      }

      setTxProgress("Encrypting message locally and generating 125-bit access code…");

      const memoId = generateMemoIdHex();
      const accessCode = trimmedManualCode || generateOneTimeAccessCode();

      const envelope = await encryptPrivateContent({
        plaintext: plaintext.trim(),
        secret: accessCode,
        senderAddress: address,
        recipientAddress: trimmedRecipient,
      });

      const accessCodeCommitment = await deriveAccessCodeCommitment({
        memoId,
        recipientAddress: trimmedRecipient,
        accessCode,
      });

      const onChainCommitment = keccak256(accessCodeCommitment);

      const ciphertextHash = keccak256(
        toHex(`${envelope.ciphertext}:${envelope.iv}:${envelope.salt}:${envelope.keyId}`)
      );

      const encryptedEnvelopeHex = toHex(
        JSON.stringify({
          c: envelope.ciphertext,
          i: envelope.iv,
          s: envelope.salt,
          k: envelope.keyId,
        })
      );

      if ((encryptedEnvelopeHex.length - 2) / 2 > 4096) {
        throw new Error(
          "Encrypted memo is too large for on-chain storage (max 4 KB envelope)."
        );
      }

      // Handle ERC-20 allowance approval before escrow lock
      if (attachPayment && !selectedToken.isNative) {
        const currentAllowance = await publicClient.readContract({
          address: selectedToken.address,
          abi: ERC20_MINIMAL_ABI,
          functionName: "allowance",
          args: [address, activeContractAddress],
        });

        if (currentAllowance < paymentUnits) {
          setTxProgress(
            `Step 1/2: Approve ${selectedToken.symbol} spending in your wallet…`
          );
          const approveHash = await writeContractAsync({
            address: selectedToken.address,
            abi: ERC20_MINIMAL_ABI,
            functionName: "approve",
            args: [activeContractAddress, paymentUnits],
            chainId: QMS_TESTNET.chainId,
          });
          setPendingTxHash(approveHash);
          setTxProgress(
            `Step 1/2: Waiting for ${selectedToken.symbol} approval confirmation…`
          );
          const approveReceipt = await publicClient.waitForTransactionReceipt({
            hash: approveHash,
          });
          if (approveReceipt.status !== "success") {
            throw new Error("ERC-20 token approval failed on-chain.");
          }
        }
      }

      setTxProgress(
        attachPayment
          ? `Confirm QmsMemoEscrow transaction in your wallet (${formatTokenUnits(paymentUnits, selectedToken.decimals, 6)} ${selectedToken.symbol})…`
          : "Confirm encrypted memo registration in your wallet…"
      );

      const memoTxHash = await writeContractAsync({
        address: activeContractAddress,
        abi: QMS_MEMO_ESCROW_ABI,
        functionName: "createMemo",
        args: [
          memoId,
          trimmedRecipient as Address,
          attachPayment ? selectedToken.address : zeroAddress,
          attachPayment ? paymentUnits : 0n,
          expiresAtUnix,
          ciphertextHash,
          onChainCommitment,
          attachPayment,
          encryptedEnvelopeHex,
        ],
        value: attachPayment && selectedToken.isNative ? paymentUnits : 0n,
        chainId: QMS_TESTNET.chainId,
      });

      setPendingTxHash(memoTxHash);
      setTxProgress("Transaction submitted — waiting for block confirmation…");

      const receipt = await publicClient.waitForTransactionReceipt({
        hash: memoTxHash,
      });
      if (receipt.status !== "success") {
        throw new Error("Blockchain transaction reverted.");
      }

      setTxProgress("Recording verified ciphertext & access commitment…");

      const res = await fetch("/api/memos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memoId,
          contractAddress: activeContractAddress,
          senderAddress: address,
          recipientAddress: trimmedRecipient,
          txHash: memoTxHash,
          ...envelope,
          expiresAt: expiresAtIso,
          accessCodeCommitment,
          hasPayment: attachPayment,
          paymentToken: attachPayment ? selectedToken.address : null,
          paymentSymbol: attachPayment ? selectedToken.symbol : null,
          paymentName: attachPayment ? selectedToken.name : null,
          paymentDecimals: attachPayment ? selectedToken.decimals : null,
          paymentAmountWei: attachPayment ? paymentUnits.toString() : null,
        }),
      });

      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed to save encrypted memo.");
      }

      const paymentSummary = attachPayment
        ? `${formatTokenUnits(paymentUnits, selectedToken.decimals, 6)} ${selectedToken.symbol}`
        : null;

      const boxToken = encodeShareBox({
        memoId,
        contract: activeContractAddress,
        sender: address.toLowerCase(),
        recipient: trimmedRecipient.toLowerCase(),
        ciphertext: envelope.ciphertext,
        iv: envelope.iv,
        salt: envelope.salt,
        code: accessCode,
        txHash: memoTxHash,
        expiresAt: expiresAtIso,
      });
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      const shareUrl = `${origin}/pay?tab=memo&contract=${activeContractAddress}&memoId=${memoId}#box=${boxToken}`;

      setIssuedReceipt({
        memoId,
        accessCode,
        shareUrl,
        recipient: trimmedRecipient,
        txHash: memoTxHash,
        expiresAt: expiresAtIso,
        paymentSummary,
      });

      setPlaintext("");
      setManualAccessCode("");
      setPaymentAmount("");
      setExpiryLocal("");
      setAttachPayment(false);

      pushToast({
        title: attachPayment
          ? "Encrypted memo & escrow locked"
          : "Encrypted memo confirmed on-chain",
        description: "Copy and share the one-time access code privately with the recipient.",
        variant: "success",
      });

      await Promise.all([loadMemos(), loadPublicExplorer()]);
    } catch (err) {
      const msg = friendlyWalletError(err);
      setFormError(msg);
      pushToast({ title: "Memo transaction failed", description: msg, variant: "error" });
    } finally {
      setSubmitting(false);
      setTxProgress(null);
    }
  }

  async function verifyAndRedeemCode(input: {
    memoIdentifier: string;
    codeInput: string;
    fallbackBox?: SharedBoxEnvelope | null;
    recordKey?: string;
    memoRecord?: PublicEncryptedMemoRecord;
  }) {
    if (!address || !isConnected) {
      throw new Error("Connect the authorized recipient wallet first.");
    }

    const code = input.codeInput.trim();
    if (!code) {
      throw new Error("Enter the one-time access code.");
    }

    const memoIdLower = input.memoIdentifier.toLowerCase();
    const isHexMemoId = /^0x[a-f0-9]{64}$/.test(memoIdLower);
    const localRecord =
      input.memoRecord ??
      memos.find(
        (m) =>
          m.id === input.recordKey || m.memo_id?.toLowerCase() === memoIdLower
      );

    const matchingBox =
      input.fallbackBox && input.fallbackBox.memoId.toLowerCase() === memoIdLower
        ? input.fallbackBox
        : null;

    const targetContract =
      ((localRecord?.contract_address || matchingBox?.contract) as Address | null) ??
      activeContractAddress;

    let contractVersion: 1 | 2 = 1;
    let chainMemo: Awaited<ReturnType<typeof readEscrowMemoCompat>> | null = null;

    if (publicClient && targetContract && isHexMemoId) {
      contractVersion = await detectEscrowProtocolVersion(
        publicClient,
        targetContract
      );
      if (contractVersion >= 2 || !localRecord?.ciphertext) {
        try {
          chainMemo = await readEscrowMemoCompat(
            publicClient,
            targetContract,
            memoIdLower as `0x${string}`,
            contractVersion,
            contractVersion >= 2
          );
          if (chainMemo.sender === zeroAddress) {
            chainMemo = null;
          }
        } catch {
          chainMemo = null;
        }
      }
    }

    const resolvedRecipient =
      chainMemo?.recipient ??
      localRecord?.recipient_address ??
      matchingBox?.recipient ??
      null;
    const resolvedSender =
      chainMemo?.sender ??
      localRecord?.sender_address ??
      matchingBox?.sender ??
      null;
    const resolvedExpiresAt =
      chainMemo && chainMemo.expiresAt > 0n
        ? new Date(Number(chainMemo.expiresAt) * 1000).toISOString()
        : (localRecord?.expires_at ?? matchingBox?.expiresAt ?? null);
    const resolvedCodeStatus = chainMemo?.codeRedeemed
      ? "used"
      : localRecord?.code_status;

    if (
      resolvedRecipient &&
      resolvedRecipient.toLowerCase() !== address.toLowerCase()
    ) {
      throw new Error(
        "Only the authorized recipient wallet can decrypt this memo."
      );
    }

    if (resolvedCodeStatus === "used") {
      throw new Error("This access code has already been used.");
    }

    if (resolvedExpiresAt && Date.parse(resolvedExpiresAt) <= Date.now()) {
      throw new Error("This access code has expired.");
    }

    const envelopeSource = localRecord?.ciphertext
      ? {
          ciphertext: localRecord.ciphertext,
          iv: localRecord.iv,
          salt: localRecord.salt,
          sender: localRecord.sender_address,
          recipient: localRecord.recipient_address,
        }
      : chainMemo?.encryptedEnvelope && resolvedSender && resolvedRecipient
        ? {
            ciphertext: chainMemo.encryptedEnvelope.c,
            iv: chainMemo.encryptedEnvelope.i,
            salt: chainMemo.encryptedEnvelope.s,
            sender: resolvedSender,
            recipient: resolvedRecipient,
          }
        : matchingBox
          ? {
              ciphertext: matchingBox.ciphertext,
              iv: matchingBox.iv,
              salt: matchingBox.salt,
              sender: matchingBox.sender,
              recipient: matchingBox.recipient,
            }
          : null;

    // Pre-decrypt locally BEFORE touching wallet/on-chain state so typos never burn codes or pop MetaMask
    let preDecrypted: string | null = null;
    if (envelopeSource) {
      preDecrypted = await decryptPrivateContent({
        ciphertext: envelopeSource.ciphertext,
        iv: envelopeSource.iv,
        salt: envelopeSource.salt,
        secret: code,
        senderAddress: envelopeSource.sender,
        recipientAddress: envelopeSource.recipient,
      });
    }

    const redeemCommitment = await deriveAccessCodeCommitment({
      memoId: input.memoIdentifier,
      recipientAddress: address,
      accessCode: code,
    });

    const isSessionVerified =
      Boolean(authenticatedAddress) &&
      authenticatedAddress!.toLowerCase() === address.toLowerCase();

    // v2 On-Chain Atomic One-Time Redemption (works cross-browser/cross-device without Share Links)
    if (
      contractVersion >= 2 &&
      targetContract &&
      publicClient &&
      chainMemo &&
      isHexMemoId
    ) {
      if (chainId !== QMS_TESTNET.chainId) {
        throw new Error(
          `Switch to ${QMS_TESTNET.name} (${QMS_TESTNET.chainId}) to redeem this access code.`
        );
      }

      if (!preDecrypted) {
        throw new Error("Encrypted payload unavailable on this memo.");
      }

      await publicClient.simulateContract({
        address: targetContract,
        abi: QMS_MEMO_ESCROW_ABI,
        functionName: "redeemAccessCode",
        args: [memoIdLower as `0x${string}`, redeemCommitment],
        account: address,
      });

      const redeemHash = await writeContractAsync({
        address: targetContract,
        abi: QMS_MEMO_ESCROW_ABI,
        functionName: "redeemAccessCode",
        args: [memoIdLower as `0x${string}`, redeemCommitment],
        chainId: QMS_TESTNET.chainId,
      });

      const redeemReceipt = await publicClient.waitForTransactionReceipt({
        hash: redeemHash,
      });
      if (redeemReceipt.status !== "success") {
        throw new Error("On-chain access code redemption reverted.");
      }

      if (isSessionVerified) {
        fetch("/api/memos/redeem", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            memoId: memoIdLower,
            recipientAddress: address,
            redeemCommitment,
          }),
        }).catch(() => {});
      }

      return {
        decrypted: preDecrypted,
        sender: envelopeSource?.sender ?? chainMemo.sender,
        memoId: memoIdLower,
        backendRedeemed: true,
      };
    }

    // Legacy v1 / off-chain DB fallback path
    let signature: `0x${string}` | undefined;
    let signedTimestamp: number | undefined;

    if (!isSessionVerified) {
      const ts = Date.now();
      const signMsg = [
        "QMS Pulse One-Time Memo Redemption",
        `Memo ID: ${input.memoIdentifier}`,
        `Recipient: ${address.toLowerCase()}`,
        `Commitment: ${redeemCommitment.toLowerCase()}`,
        `Timestamp: ${ts}`,
      ].join("\n");
      signature = await signMessageAsync({ message: signMsg });
      signedTimestamp = ts;
    }

    const res = await fetch("/api/memos/redeem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        memoId: input.memoIdentifier,
        recipientAddress: address,
        redeemCommitment,
        signature,
        signedTimestamp,
      }),
    });

    const json = (await res.json()) as {
      error?: string;
      codeStatus?: "unused" | "used" | "expired";
      memo?: PublicEncryptedMemoRecord;
    };

    if (res.status === 404 && matchingBox) {
      if (!preDecrypted) {
        const decryptedFallback = await decryptPrivateContent({
          ciphertext: matchingBox.ciphertext,
          iv: matchingBox.iv,
          salt: matchingBox.salt,
          secret: code,
          senderAddress: matchingBox.sender,
          recipientAddress: matchingBox.recipient,
        });
        return {
          decrypted: decryptedFallback,
          sender: matchingBox.sender,
          memoId: matchingBox.memoId,
          backendRedeemed: false,
        };
      }
      return {
        decrypted: preDecrypted,
        sender: matchingBox.sender,
        memoId: matchingBox.memoId,
        backendRedeemed: false,
      };
    }

    if (!res.ok) {
      if (json.codeStatus && input.recordKey) {
        setMemos((prev) =>
          prev.map((m) =>
            m.id === input.recordKey ? { ...m, code_status: json.codeStatus } : m
          )
        );
      }
      throw new Error(json.error || "Access code verification failed.");
    }

    const targetMemo = json.memo;
    if (!targetMemo || !targetMemo.ciphertext) {
      if (matchingBox && matchingBox.recipient.toLowerCase() === address.toLowerCase()) {
        const decryptedFromBox =
          preDecrypted ??
          (await decryptPrivateContent({
            ciphertext: matchingBox.ciphertext,
            iv: matchingBox.iv,
            salt: matchingBox.salt,
            secret: code,
            senderAddress: matchingBox.sender,
            recipientAddress: matchingBox.recipient,
          }));
        return {
          decrypted: decryptedFromBox,
          sender: matchingBox.sender,
          memoId: matchingBox.memoId,
          backendRedeemed: true,
        };
      }
      throw new Error(
        "This memo was created on legacy v1 without on-chain encrypted storage. Paste the sender's Share Link above with your access code."
      );
    }

    const decrypted =
      preDecrypted ??
      (await decryptPrivateContent({
        ciphertext: targetMemo.ciphertext,
        iv: targetMemo.iv,
        salt: targetMemo.salt,
        secret: code,
        senderAddress: targetMemo.sender_address,
        recipientAddress: targetMemo.recipient_address,
      }));

    return {
      decrypted,
      sender: targetMemo.sender_address,
      memoId: targetMemo.memo_id ?? targetMemo.id,
      backendRedeemed: true,
    };
  }

  function handleDirectMemoInputChange(val: string) {
    setDirectMemoQuery(val);
    setDirectError(null);
    const parsed = parseMemoShareLink(val);
    if (parsed) {
      if (
        parsed.contract &&
        isAddress(parsed.contract) &&
        !QMS_MEMO_ESCROW_CONTRACT_ADDRESS
      ) {
        setSavedContractAddress(parsed.contract as Address);
        if (typeof window !== "undefined") {
          window.localStorage.setItem(
            MEMO_ESCROW_CONTRACT_STORAGE_KEY,
            parsed.contract
          );
        }
      }
      if (parsed.memoId) {
        setDirectMemoQuery(parsed.memoId);
      }
      if (parsed.box) {
        setSharedBox(parsed.box);
        if (parsed.box.code) {
          setDirectCodeInput(parsed.box.code);
        }
      }
    }
  }

  async function handleDirectRedeem(e: React.FormEvent) {
    e.preventDefault();
    setDirectError(null);
    setDirectDecrypted(null);

    if (!address || !isConnected) {
      setDirectError("Connect the authorized recipient wallet first.");
      return;
    }

    const matchingBox =
      sharedBox &&
      (!directMemoQuery.trim() ||
        sharedBox.memoId.toLowerCase() === directMemoQuery.trim().toLowerCase())
        ? sharedBox
        : null;

    const code = directCodeInput.trim() || matchingBox?.code?.trim() || "";
    if (!code) {
      setDirectError(
        matchingBox
          ? "This older Share Link does not embed the access code — enter the one-time access code in the second box."
          : "Enter the one-time access code."
      );
      return;
    }

    setRedeemingDirect(true);
    try {
      let targetMemoId = directMemoQuery.trim();
      let matchedMemoRecord: PublicEncryptedMemoRecord | undefined;

      // When user provides ONLY the access code (leaving Memo ID blank), automatically match across received memos
      if (!targetMemoId) {
        const findMatchingCandidate = async (
          list: PublicEncryptedMemoRecord[]
        ) => {
          const receivedWithCipher = list.filter(
            (m) =>
              m.recipient_address.toLowerCase() === address.toLowerCase() &&
              Boolean(m.ciphertext && m.iv && m.salt)
          );
          // Prefer unused memos first, then check used ones so replay gives "already been used" accurately
          const ordered = [
            ...receivedWithCipher.filter((m) => m.code_status !== "used"),
            ...receivedWithCipher.filter((m) => m.code_status === "used"),
          ];
          for (const candidate of ordered) {
            try {
              await decryptPrivateContent({
                ciphertext: candidate.ciphertext,
                iv: candidate.iv,
                salt: candidate.salt,
                secret: code,
                senderAddress: candidate.sender_address,
                recipientAddress: candidate.recipient_address,
              });
              return candidate;
            } catch {
              // Try next candidate
            }
          }
          return undefined;
        };

        let latestReceived = categorizedMemos.memos_received;
        matchedMemoRecord = await findMatchingCandidate(latestReceived);

        // If no cached match yet (e.g. memo just arrived on-chain), fetch latest from RPC/API automatically
        if (!matchedMemoRecord) {
          const params = new URLSearchParams({ address });
          if (activeContractAddress) {
            params.set("contractAddress", activeContractAddress);
          }
          const freshRes = await fetch(`/api/memos?${params.toString()}`, {
            cache: "no-store",
          }).catch(() => null);
          if (freshRes?.ok) {
            const freshJson = (await freshRes.json()) as {
              memos?: PublicEncryptedMemoRecord[];
            };
            if (freshJson.memos) {
              setMemos(freshJson.memos);
              latestReceived = freshJson.memos.filter(
                (m) => m.recipient_address.toLowerCase() === address.toLowerCase()
              );
              matchedMemoRecord = await findMatchingCandidate(latestReceived);
            }
          }
        }

        if (matchedMemoRecord) {
          targetMemoId = matchedMemoRecord.memo_id ?? matchedMemoRecord.id;
        }

        if (!targetMemoId && sharedBox && sharedBox.recipient.toLowerCase() === address.toLowerCase()) {
          try {
            await decryptPrivateContent({
              ciphertext: sharedBox.ciphertext,
              iv: sharedBox.iv,
              salt: sharedBox.salt,
              secret: code,
              senderAddress: sharedBox.sender,
              recipientAddress: sharedBox.recipient,
            });
            targetMemoId = sharedBox.memoId;
          } catch {
            // Keep searching fallback
          }
        }

        if (!targetMemoId) {
          const fallbackReceived =
            latestReceived.find((m) => m.code_status !== "used") ??
            latestReceived[0];
          if (
            fallbackReceived?.is_onchain_only &&
            !fallbackReceived.ciphertext &&
            !sharedBox
          ) {
            throw new Error(
              "This received memo is on legacy QmsMemoEscrow v1 (before on-chain encrypted storage). Paste the sender's Share Link above with your access code, or ask the sender to upgrade to v2 for code-only decryption."
            );
          }
          targetMemoId =
            fallbackReceived?.memo_id ||
            fallbackReceived?.id ||
            sharedBox?.memoId ||
            "";
        }
      }

      if (!targetMemoId) {
        throw new Error(
          "No received memos found for this wallet yet. Paste the Memo ID or Share Link from the sender (or refresh)."
        );
      }

      const result = await verifyAndRedeemCode({
        memoIdentifier: targetMemoId,
        codeInput: code,
        fallbackBox: sharedBox,
        recordKey: matchedMemoRecord?.id,
        memoRecord: matchedMemoRecord,
      });

      setDirectDecrypted({
        memoId: result.memoId,
        message: result.decrypted,
        sender: result.sender,
      });
      if (matchedMemoRecord) {
        setDecryptedMessages((prev) => ({
          ...prev,
          [matchedMemoRecord.id]: result.decrypted,
        }));
      }
      setDirectCodeInput("");
      if (sharedBox && sharedBox.memoId.toLowerCase() === result.memoId.toLowerCase()) {
        setSharedBox(null);
        setDirectMemoQuery("");
      }
      pushToast({
        title: "Memo decrypted",
        description: result.backendRedeemed
          ? "One-time access code verified and permanently marked as USED."
          : "Decrypted locally via recipient wallet verification.",
        variant: "success",
      });
      await loadMemos();
    } catch (err) {
      setDirectError(friendlyWalletError(err));
    } finally {
      setRedeemingDirect(false);
    }
  }

  async function handleRedeemAndDecrypt(memo: PublicEncryptedMemoRecord) {
    if (!address || !isConnected) {
      setMemoActionErrors((prev) => ({
        ...prev,
        [memo.id]: "Connect the authorized recipient wallet first.",
      }));
      return;
    }

    const codeInput = (redeemInputs[memo.id] ?? "").trim();
    if (!codeInput) {
      setMemoActionErrors((prev) => ({
        ...prev,
        [memo.id]: "Enter the one-time access code shared by the sender.",
      }));
      return;
    }

    const memoIdentifier = memo.memo_id ?? memo.id;
    setRedeemingId(memo.id);
    setMemoActionErrors((prev) => ({ ...prev, [memo.id]: "" }));

    try {
      const result = await verifyAndRedeemCode({
        memoIdentifier,
        codeInput,
        fallbackBox: sharedBox,
        recordKey: memo.id,
        memoRecord: memo,
      });

      setDecryptedMessages((prev) => ({ ...prev, [memo.id]: result.decrypted }));
      setRedeemInputs((prev) => ({ ...prev, [memo.id]: "" }));
      pushToast({
        title: "One-time access code redeemed",
        description: result.backendRedeemed
          ? "Memo decrypted locally and code permanently marked as USED."
          : "Decrypted locally via recipient wallet verification.",
        variant: "success",
      });
      await loadMemos();
    } catch (err) {
      const msg = friendlyWalletError(err);
      setMemoActionErrors((prev) => ({ ...prev, [memo.id]: msg }));
    } finally {
      setRedeemingId(null);
    }
  }

  async function handleEscrowAction(
    memo: PublicEncryptedMemoRecord,
    action: "claim" | "refund"
  ) {
    if (!address || !isConnected || chainId !== QMS_TESTNET.chainId) {
      setMemoActionErrors((prev) => ({
        ...prev,
        [memo.id]: `Connect your wallet on ${QMS_TESTNET.name} (${QMS_TESTNET.chainId}).`,
      }));
      return;
    }

    const escrowAddr =
      (memo.contract_address as Address | null) ?? activeContractAddress;
    if (!escrowAddr || !memo.memo_id || !publicClient) {
      setMemoActionErrors((prev) => ({
        ...prev,
        [memo.id]: "Missing on-chain memoId or escrow contract address.",
      }));
      return;
    }

    setSettlingId(memo.id);
    setMemoActionErrors((prev) => ({ ...prev, [memo.id]: "" }));

    try {
      const fnName =
        action === "claim" ? "claimPayment" : "refundExpiredPayment";

      await publicClient.simulateContract({
        address: escrowAddr,
        abi: QMS_MEMO_ESCROW_ABI,
        functionName: fnName,
        args: [memo.memo_id as `0x${string}`],
        account: address,
      });

      const hash = await writeContractAsync({
        address: escrowAddr,
        abi: QMS_MEMO_ESCROW_ABI,
        functionName: fnName,
        args: [memo.memo_id as `0x${string}`],
        chainId: QMS_TESTNET.chainId,
      });

      pushToast({
        title:
          action === "claim"
            ? "Claim transaction submitted"
            : "Refund transaction submitted",
        description: "Waiting for QMS Testnet confirmation…",
        variant: "info",
      });

      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") {
        throw new Error("Transaction reverted on-chain.");
      }

      const res = await fetch("/api/memos/escrow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memoId: memo.memo_id,
          contractAddress: escrowAddr,
          action,
          txHash: hash,
          walletAddress: address,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed to record settlement.");
      }

      setMemos((prev) =>
        prev.map((m) =>
          m.id === memo.id
            ? {
                ...m,
                payment_status: action === "claim" ? "claimed" : "refunded",
                claim_tx_hash: action === "claim" ? hash : m.claim_tx_hash,
                refund_tx_hash: action === "refund" ? hash : m.refund_tx_hash,
                payment_settled_at: new Date().toISOString(),
              }
            : m
        )
      );

      pushToast({
        title:
          action === "claim"
            ? "Escrow payment claimed"
            : "Expired payment refunded",
        description: `Tx ${truncateHex(hash, 8, 6)} confirmed on-chain.`,
        variant: "success",
      });

      await Promise.all([loadMemos(), loadPublicExplorer()]);
    } catch (err) {
      const msg = friendlyWalletError(err);
      setMemoActionErrors((prev) => ({ ...prev, [memo.id]: msg }));
      pushToast({
        title: action === "claim" ? "Claim failed" : "Refund failed",
        description: msg,
        variant: "error",
      });
    } finally {
      setSettlingId(null);
    }
  }

  const normalizedAddr = address?.toLowerCase() ?? "";

  const categorizedMemos = useMemo(() => {
    const received = memos.filter(
      (m) => m.recipient_address.toLowerCase() === normalizedAddr
    );
    const sent = memos.filter(
      (m) => m.sender_address.toLowerCase() === normalizedAddr
    );
    const payReceived = received.filter((m) => m.has_payment);
    const paySent = sent.filter((m) => m.has_payment);
    return {
      memos_received: received,
      memos_sent: sent,
      payments_received: payReceived,
      payments_sent: paySent,
    };
  }, [memos, normalizedAddr]);

  const activeMemoList = categorizedMemos[roleTab];

  const usdEstimate =
    attachPayment &&
    selectedToken.exchangeRateUsd &&
    paymentAmount.trim() &&
    Number.isFinite(Number(paymentAmount)) &&
    Number(paymentAmount) > 0
      ? (Number(paymentAmount) * Number(selectedToken.exchangeRateUsd)).toFixed(2)
      : null;

  return (
    <div className="space-y-6">
      {/* =====================================================================
          CONTRACT INTEGRATION / HONEST DEPLOYMENT BOUNDARY
         ===================================================================== */}
      <Card>
        <CardContent className="p-4 sm:p-5">
          {!escrowDeployed ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-500"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5FC]">
                      QmsMemoEscrow Contract Not Deployed on Chain{" "}
                      {QMS_TESTNET.chainId}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                      Deploy <code className="text-[#0D58F2] dark:text-[#67E8F9]">QmsMemoEscrow.sol</code> from your
                      connected wallet or link an already-deployed contract address to enable
                      on-chain memo commitments and multi-token escrow.
                    </p>
                  </div>
                </div>
                <Badge variant="warning" className="text-[10px]">
                  Contract Not Deployed
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleDeployEscrowContract()}
                  disabled={deployingContract}
                >
                  {deployingContract ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {deployingContract
                      ? "Deploying…"
                      : "Deploy QmsMemoEscrow (Wallet Tx)"}
                  </span>
                </Button>

                <form
                  onSubmit={handleConnectExistingContract}
                  className="flex flex-1 flex-wrap items-center gap-2 sm:min-w-[260px]"
                >
                  <Input
                    value={customContractInput}
                    onChange={(e) => setCustomContractInput(e.target.value)}
                    placeholder="Or paste deployed QmsMemoEscrow 0x… address"
                    className="h-8 flex-1 font-mono text-xs"
                  />
                  <Button type="submit" size="sm" variant="outline">
                    Connect Address
                  </Button>
                </form>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={escrowProtocolVersion === 1 ? "warning" : "success"}
                    className="text-[10px]"
                  >
                    {escrowProtocolVersion === 1
                      ? "Escrow Legacy v1"
                      : "Escrow v2 Live"}
                  </Badge>
                  <span className="font-semibold text-[#0F172A] dark:text-[#F1F5FC]">
                    QmsMemoEscrow
                  </span>
                  {activeContractAddress ? (
                    <a
                      href={getExplorerAddressUrl(activeContractAddress)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[#0D58F2] hover:underline dark:text-[#67E8F9]"
                    >
                      <span>{truncateHex(activeContractAddress, 8, 6)}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {escrowProtocolVersion === 1 ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void handleDeployEscrowContract()}
                      disabled={deployingContract}
                    >
                      {deployingContract ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {deployingContract
                          ? "Upgrading…"
                          : "Upgrade to v2 (Wallet Tx)"}
                      </span>
                    </Button>
                  ) : (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      On-chain encrypted envelopes + atomic code redemption · Chain{" "}
                      {QMS_TESTNET.chainId}
                    </span>
                  )}
                </div>
              </div>
              {escrowProtocolVersion === 1 ? (
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Legacy v1 does not store encrypted envelopes on-chain, so
                  cross-browser recipients need the Share Link. Upgrade to{" "}
                  <strong>QmsMemoEscrow v2</strong> above so recipients can
                  decrypt across any device using only the access code.
                </p>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>

      {/* =====================================================================
          1. CREATE ENCRYPTED MEMO + OPTIONAL MULTI-TOKEN PAYMENT ESCROW
         ===================================================================== */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#0D58F2]" aria-hidden="true" />
            <span>Create Encrypted Memo</span>
          </CardTitle>
          <CardDescription>
            Encrypt confidential memos locally with Web Crypto AES-256-GCM, bind
            decryption strictly to the recipient wallet with a one-time access
            code, and optionally lock verified QMS or ERC-20 tokens in escrow.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* Dark-mode fixed Encryption & Key Management info callout */}
          <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/75 p-3.5 text-xs text-slate-700 dark:border-[#2C4478] dark:bg-[#172548] dark:text-slate-200">
            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#0D58F2] dark:text-[#67E8F9]" />
            <div>
              <p className="font-semibold text-[#0F172A] dark:text-white">
                Encryption &amp; Key Management
              </p>
              <p className="mt-1 text-slate-600 dark:text-slate-300">
                Plaintext messages and raw one-time access codes are never stored
                on-chain or sent to our database. On-chain escrow records store
                only a <code className="text-[#0D58F2] dark:text-[#67E8F9]">keccak256</code> digest and commitment hash.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateEncryptedMemo} className="space-y-4">
            {/* Auto-detected Sender + Recipient + Expiry */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#0F172A] dark:text-[#F1F5FC]">
                  Sender Wallet (Connected)
                </label>
                <div className="flex h-9 items-center justify-between rounded-md border border-slate-200 bg-[#F8FAFF] px-3 font-mono text-xs text-slate-700 dark:border-[#2A3B68] dark:bg-[#10182C] dark:text-slate-200">
                  <span>
                    {isConnected && address
                      ? truncateHex(address, 10, 8)
                      : "Wallet not connected"}
                  </span>
                  <Badge
                    variant={
                      isConnected && chainId === QMS_TESTNET.chainId
                        ? "success"
                        : "warning"
                    }
                    className="text-[10px]"
                  >
                    {isConnected
                      ? chainId === QMS_TESTNET.chainId
                        ? "Chain 19480"
                        : `Chain ${chainId}`
                      : "Disconnected"}
                  </Badge>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="memo-recipient"
                  className="text-xs font-medium text-[#0F172A] dark:text-[#F1F5FC]"
                >
                  Recipient Wallet Address
                </label>
                <Input
                  id="memo-recipient"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="0x… another user's wallet address"
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1.5 md:col-span-2">
                <label
                  htmlFor="memo-plaintext"
                  className="text-xs font-medium text-[#0F172A] dark:text-[#F1F5FC]"
                >
                  Private Message (Encrypted Locally)
                </label>
                <Input
                  id="memo-plaintext"
                  maxLength={500}
                  value={plaintext}
                  onChange={(e) => setPlaintext(e.target.value)}
                  placeholder="Confidential instructions, invoice note, or settlement details…"
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="memo-expiry"
                  className="text-xs font-medium text-[#0F172A] dark:text-[#F1F5FC]"
                >
                  Memo &amp; Escrow Expiry (optional)
                </label>
                <Input
                  id="memo-expiry"
                  type="datetime-local"
                  value={expiryLocal}
                  onChange={(e) => setExpiryLocal(e.target.value)}
                  className="text-xs"
                />
              </div>
            </div>

            {/* Manual or Auto-Generated One-Time Access Code */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="memo-access-code"
                  className="text-xs font-medium text-[#0F172A] dark:text-[#F1F5FC]"
                >
                  One-Time Access Code (Manual or Auto-Generated)
                </label>
                <button
                  type="button"
                  onClick={() => setManualAccessCode(generateOneTimeAccessCode())}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D58F2] hover:underline dark:text-[#67E8F9]"
                >
                  <KeyRound className="h-3 w-3" aria-hidden="true" />
                  <span>Generate Code</span>
                </button>
              </div>
              <Input
                id="memo-access-code"
                value={manualAccessCode}
                onChange={(e) => setManualAccessCode(e.target.value)}
                placeholder="Type your own secret code (min 6 chars) or leave blank to auto-generate QMS-…"
                className="font-mono text-xs"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Single-use code bound to the recipient wallet. Never written plaintext on-chain or in DB.
              </p>
            </div>

            {/* Optional Attach Multi-Token Payment */}
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFF] p-4 dark:border-[#283963] dark:bg-[#10182C]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Coins className="h-4 w-4 text-[#0D58F2] dark:text-[#67E8F9]" />
                  <div>
                    <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5FC]">
                      Attach Payment (Multi-Token Escrow)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Lock QMS or any verified ERC-20 token in smart contract
                      escrow until the recipient claims it.
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant={attachPayment ? "default" : "outline"}
                  onClick={() => setAttachPayment((prev) => !prev)}
                >
                  {attachPayment ? "Payment Attached ✓" : "+ Attach Payment"}
                </Button>
              </div>

              {attachPayment ? (
                <div className="mt-4 space-y-4 border-t border-slate-200/80 pt-4 dark:border-[#24345C]">
                  <TokenSelector
                    walletAddress={address}
                    selectedToken={selectedToken}
                    onSelectToken={setSelectedToken}
                  />

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label
                        htmlFor="memo-payment-amount"
                        className="font-medium text-[#0F172A] dark:text-[#F1F5FC]"
                      >
                        Payment Amount ({selectedToken.symbol})
                      </label>
                      {selectedToken.balanceWei !== null ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPaymentAmount(
                              formatTokenUnits(
                                selectedToken.balanceWei!,
                                selectedToken.decimals,
                                Math.min(selectedToken.decimals, 8)
                              )
                            )
                          }
                          className="font-mono text-[11px] font-semibold text-[#0D58F2] hover:underline dark:text-[#67E8F9]"
                        >
                          Use Max (
                          {formatTokenUnits(
                            selectedToken.balanceWei,
                            selectedToken.decimals,
                            6
                          )}
                          )
                        </button>
                      ) : null}
                    </div>
                    <Input
                      id="memo-payment-amount"
                      type="text"
                      inputMode="decimal"
                      value={paymentAmount}
                      onChange={(e) => setPaymentAmount(e.target.value)}
                      placeholder={`0.00 ${selectedToken.symbol}`}
                      className="font-mono text-xs"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        {usdEstimate
                          ? `Est. value: ~$${usdEstimate} USD`
                          : "USD price feed unavailable on QMS Testnet"}
                      </span>
                      <span>
                        {expiryLocal
                          ? "Refundable by sender after expiry if unclaimed."
                          : "Set an expiry date above to enable expired-payment refunds."}
                      </span>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {txProgress ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/75 p-3 text-xs text-[#0D58F2] dark:border-[#2C4478] dark:bg-[#172548] dark:text-[#67E8F9]">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  <span>{txProgress}</span>
                </div>
                {pendingTxHash ? (
                  <a
                    href={getExplorerTxUrl(pendingTxHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 font-mono underline"
                  >
                    <span>{truncateHex(pendingTxHash)}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>
            ) : null}

            {formError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-500/35 dark:bg-red-950/30 dark:text-red-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            ) : null}

            <Button type="submit" disabled={submitting || !isConnected}>
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Lock className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? "Confirming Transaction…"
                  : "Encrypt & Store Memo"}
              </span>
            </Button>
          </form>

          {/* One-Time Access Code Receipt Shown Once Immediately After Creation */}
          {issuedReceipt ? (
            <div className="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50/90 p-4 text-xs dark:border-emerald-500/35 dark:bg-emerald-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    Encrypted Memo Confirmed &amp; One-Time Access Code Generated
                  </span>
                </div>
                <Badge variant="success" className="text-[10px]">
                  Single-Use Code
                </Badge>
              </div>

              <p className="text-slate-700 dark:text-slate-300">
                Share this access code privately with recipient{" "}
                <code className="font-semibold">
                  {truncateHex(issuedReceipt.recipient, 8, 6)}
                </code>
                . It works only <strong>once</strong>, is bound to their wallet,
                and is not stored in plaintext anywhere.
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-white p-3 dark:border-emerald-500/30 dark:bg-[#0F172A]">
                <code className="select-all font-mono text-sm font-bold text-[#0F172A] dark:text-[#67E8F9]">
                  {issuedReceipt.accessCode}
                </code>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await navigator.clipboard.writeText(issuedReceipt.accessCode);
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 1800);
                    }}
                  >
                    {copiedCode ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedCode ? "Copied" : "Copy Access Code"}</span>
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await navigator.clipboard.writeText(issuedReceipt.shareUrl);
                      setCopiedShareLink(true);
                      setTimeout(() => setCopiedShareLink(false), 1800);
                    }}
                  >
                    {copiedShareLink ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedShareLink ? "Link Copied" : "Copy Share Link"}</span>
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                <span>Memo ID: {truncateHex(issuedReceipt.memoId, 8, 6)}</span>
                {issuedReceipt.paymentSummary ? (
                  <span>Escrow Locked: {issuedReceipt.paymentSummary}</span>
                ) : null}
                <a
                  href={getExplorerTxUrl(issuedReceipt.txHash)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#0D58F2] hover:underline dark:text-[#67E8F9]"
                >
                  <span>View Tx on QMS Scan</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* =====================================================================
          2. YOUR ENCRYPTED MEMOS (ROLE-BASED RECIPIENT & SENDER DASHBOARD)
         ===================================================================== */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm">Your Encrypted Memos</CardTitle>
              <CardDescription>
                Role-separated view for memos and attached multi-token escrow
                payments tied to your connected wallet.
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void loadMemos()}
              disabled={loadingMemos}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingMemos ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {(
              [
                { id: "memos_received", label: "Memos Received" },
                { id: "memos_sent", label: "Memos Sent" },
                { id: "payments_received", label: "Payment Received" },
                { id: "payments_sent", label: "Payment Sent" },
              ] as const
            ).map((tab) => {
              const count = categorizedMemos[tab.id].length;
              const isActive = roleTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleTab(tab.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    isActive
                      ? "border-transparent bg-gradient-to-r from-[#0D58F2] to-[#6D5DF6] text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-600 hover:border-[#0D58F2]/40 dark:border-[#283963] dark:bg-[#131C33] dark:text-slate-300"
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 font-mono text-[10px]",
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-700 dark:bg-[#1B2A4D] dark:text-slate-300"
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Always-Visible Recipient Code Redemption Box */}
          {isConnected && address ? (
            <form
              onSubmit={handleDirectRedeem}
              className="space-y-3 rounded-xl border border-[#BFD8FF] bg-[#F2F7FF]/90 p-4 text-xs dark:border-[#2C4478] dark:bg-[#131F3E]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-[#0F172A] dark:text-[#F1F5FC]">
                  <KeyRound className="h-4 w-4 text-[#0D58F2] dark:text-[#67E8F9]" />
                  <span>Redeem Access Code (Recipient)</span>
                  {sharedBox ? (
                    <Badge variant="success" className="text-[10px]">
                      Share Link Loaded
                    </Badge>
                  ) : null}
                </div>
                <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  Wallet: {truncateHex(address, 6, 4)}
                </span>
              </div>

              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                <strong>Method 1 (Code only):</strong> Enter your one-time access code
                on the right. <strong>Method 2 (Share Link):</strong> Paste or open the
                sender&apos;s Share Link on the left and click Redeem.
              </p>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <Input
                  value={directMemoQuery}
                  onChange={(e) => handleDirectMemoInputChange(e.target.value)}
                  placeholder="Memo ID (0x…) or paste Share Link from sender"
                  aria-label="Memo ID or Share Link"
                  className="h-8 font-mono text-xs"
                />
                <div className="flex items-center gap-2">
                  <Input
                    value={directCodeInput}
                    onChange={(e) => setDirectCodeInput(e.target.value)}
                    placeholder="Enter one-time access code (manual or QMS-…)"
                    aria-label="One-time access code"
                    className="h-8 flex-1 font-mono text-xs"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={redeemingDirect}
                  >
                    {redeemingDirect ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{redeemingDirect ? "Redeeming…" : "Redeem"}</span>
                  </Button>
                </div>
              </div>

              {directError ? (
                <p
                  role="alert"
                  className="text-[11px] font-medium text-red-600 dark:text-red-400"
                >
                  {directError}
                </p>
              ) : null}

              {directDecrypted ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-[#0F172A] dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-[#F1F5FC]">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    Decrypted Message · From {truncateHex(directDecrypted.sender)}
                  </p>
                  <p className="mt-1 break-words text-xs">
                    {directDecrypted.message}
                  </p>
                </div>
              ) : null}
            </form>
          ) : null}

          {!isConnected || !address ? (
            <EmptyState
              icon={<Unlock className="h-5 w-5" aria-hidden="true" />}
              title="Connect wallet to access encrypted memos"
              description="Connect your sender or recipient wallet to view memos, redeem one-time access codes, or claim attached payments."
            />
          ) : loadingMemos ? (
            <p className="py-4 text-xs text-slate-500">Loading memos…</p>
          ) : activeMemoList.length === 0 ? (
            <p className="py-4 text-xs text-slate-500">
              No records in this role view for {truncateHex(address)}.
            </p>
          ) : (
            <div className="space-y-3">
              {activeMemoList.map((memo) => {
                const isRecipient =
                  memo.recipient_address.toLowerCase() === normalizedAddr;
                const isSender =
                  memo.sender_address.toLowerCase() === normalizedAddr;
                const decrypted = decryptedMessages[memo.id];
                const errText = memoActionErrors[memo.id];
                const isExpired =
                  memo.code_status === "expired" ||
                  (Boolean(memo.expires_at) &&
                    Date.parse(memo.expires_at!) <= Date.now());
                const paymentFormatted =
                  memo.has_payment && memo.payment_amount_wei
                    ? `${formatTokenUnits(
                        memo.payment_amount_wei,
                        memo.payment_decimals ?? 18,
                        6
                      )} ${memo.payment_symbol ?? "TOKEN"}`
                    : null;

                return (
                  <div
                    key={memo.id}
                    className="space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFF] p-4 text-xs dark:border-[#283963] dark:bg-[#10182C]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={isRecipient ? "cyan" : "default"} className="text-[10px]">
                          {isRecipient ? "Received" : "Sent"}
                        </Badge>
                        <Badge
                          variant={
                            memo.code_status === "used"
                              ? "secondary"
                              : memo.code_status === "expired"
                                ? "warning"
                                : "success"
                          }
                          className="text-[10px]"
                        >
                          Code: {(memo.code_status ?? "unused").toUpperCase()}
                        </Badge>
                        {memo.has_payment && paymentFormatted ? (
                          <Badge
                            variant={getPaymentBadgeVariant(memo.payment_status)}
                            className="font-mono text-[10px]"
                          >
                            {paymentFormatted} ·{" "}
                            {(memo.payment_status ?? "locked").toUpperCase()}
                          </Badge>
                        ) : null}
                      </div>
                      <span className="text-slate-500 dark:text-slate-400">
                        {formatRelativeTime(memo.created_at)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                      <span>
                        From: {truncateHex(memo.sender_address)}
                      </span>
                      <span>
                        To: {truncateHex(memo.recipient_address)}
                      </span>
                      {memo.memo_id ? (
                        <span>ID: {truncateHex(memo.memo_id, 6, 4)}</span>
                      ) : null}
                      {memo.expires_at ? (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Expires {new Date(memo.expires_at).toLocaleString()}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px]">
                      {memo.tx_hash ? (
                        <a
                          href={getExplorerTxUrl(memo.tx_hash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono font-medium text-[#0D58F2] hover:underline dark:text-[#67E8F9]"
                        >
                          <span>Create Tx {truncateHex(memo.tx_hash, 6, 4)}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                      {memo.claim_tx_hash ? (
                        <a
                          href={getExplorerTxUrl(memo.claim_tx_hash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                        >
                          <span>
                            Claim Tx {truncateHex(memo.claim_tx_hash, 6, 4)}
                          </span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                      {memo.refund_tx_hash ? (
                        <a
                          href={getExplorerTxUrl(memo.refund_tx_hash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono font-medium text-amber-600 hover:underline dark:text-amber-400"
                        >
                          <span>
                            Refund Tx {truncateHex(memo.refund_tx_hash, 6, 4)}
                          </span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                    </div>

                    {/* Message Decryption & One-Time Redemption */}
                    {decrypted ? (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-[#0F172A] dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-[#F1F5FC]">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                          Decrypted Message
                        </p>
                        <p className="mt-1 break-words text-xs">{decrypted}</p>
                      </div>
                    ) : isRecipient ? (
                      memo.is_onchain_only ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600 dark:border-[#24345C] dark:bg-[#131C33] dark:text-slate-300">
                          <span>
                            Legacy v1 on-chain memo detected (encrypted message is not
                            stored on v1 contracts). Paste the sender&apos;s Share Link
                            above with your access code to decrypt.
                          </span>
                          {memo.memo_id ? (
                            <button
                              type="button"
                              onClick={() => setDirectMemoQuery(memo.memo_id!)}
                              className="font-mono font-semibold text-[#0D58F2] hover:underline dark:text-[#67E8F9]"
                            >
                              Fill Memo ID ↑
                            </button>
                          ) : null}
                        </div>
                      ) : memo.code_status === "used" ? (
                        <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600 dark:border-[#24345C] dark:bg-[#131C33] dark:text-slate-300">
                          This one-time access code has already been redeemed
                          {memo.redeemed_at
                            ? ` (${formatRelativeTime(memo.redeemed_at)})`
                            : ""}
                          . Single-use codes cannot be used twice.
                        </p>
                      ) : isExpired ? (
                        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-300">
                          This access code has expired.
                        </p>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <Input
                            type="text"
                            value={redeemInputs[memo.id] ?? ""}
                            onChange={(e) =>
                              setRedeemInputs((prev) => ({
                                ...prev,
                                [memo.id]: e.target.value,
                              }))
                            }
                            placeholder="Enter one-time access code (QMS-…) to redeem & decrypt"
                            className="h-8 flex-1 font-mono text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={redeemingId === memo.id}
                            onClick={() => void handleRedeemAndDecrypt(memo)}
                          >
                            {redeemingId === memo.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {redeemingId === memo.id
                                ? "Redeeming…"
                                : "Redeem Access Code"}
                            </span>
                          </Button>
                        </div>
                      )
                    ) : (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Only authorized recipient{" "}
                        <code>{truncateHex(memo.recipient_address)}</code> can
                        redeem the access code and decrypt this memo.
                      </p>
                    )}

                    {/* Separate Escrow Claim (Recipient) / Refund (Sender when Expired) */}
                    {memo.has_payment &&
                    memo.payment_status === "locked" &&
                    !isExpired &&
                    isRecipient ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 dark:border-[#24345C]">
                        <span className="text-[11px] text-slate-600 dark:text-slate-300">
                          Escrow ready to claim:{" "}
                          <strong className="font-mono">
                            {paymentFormatted}
                          </strong>
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          disabled={settlingId === memo.id}
                          onClick={() => void handleEscrowAction(memo, "claim")}
                        >
                          {settlingId === memo.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          <span>Claim Payment ({paymentFormatted})</span>
                        </Button>
                      </div>
                    ) : null}

                    {memo.has_payment &&
                    (memo.payment_status === "expired" ||
                      (memo.payment_status === "locked" && isExpired)) &&
                    isSender ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 dark:border-[#24345C]">
                        <span className="text-[11px] text-amber-700 dark:text-amber-300">
                          Escrow expired unclaimed. You can refund principal to
                          your sender wallet.
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={settlingId === memo.id}
                          onClick={() =>
                            void handleEscrowAction(memo, "refund")
                          }
                        >
                          {settlingId === memo.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="h-3.5 w-3.5" />
                          )}
                          <span>Refund Expired ({paymentFormatted})</span>
                        </Button>
                      </div>
                    ) : null}

                    {errText ? (
                      <p
                        role="alert"
                        className="text-[11px] font-medium text-red-600 dark:text-red-400"
                      >
                        {errText}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* =====================================================================
          3. PUBLIC BLOCKCHAIN PAYMENT EXPLORER
         ===================================================================== */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Coins className="h-4 w-4 text-[#0D58F2]" aria-hidden="true" />
                <span>Public Payment Activity (On-Chain Escrow Explorer)</span>
              </CardTitle>
              <CardDescription>
                Live payment escrow ledger read directly from{" "}
                <code className="text-[#0D58F2] dark:text-[#67E8F9]">QmsMemoEscrow</code> events and contract state on{" "}
                {QMS_TESTNET.name}. Private messages and access codes are never
                exposed.
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void loadPublicExplorer()}
              disabled={loadingExplorer}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingExplorer ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {(["ALL", "LOCKED", "CLAIMED", "EXPIRED", "REFUNDED"] as const).map(
              (status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setExplorerStatusFilter(status)}
                  className={cn(
                    "rounded-full border px-3 py-1 font-mono text-[11px] font-semibold transition-colors",
                    explorerStatusFilter === status
                      ? "border-transparent bg-[#0D58F2] text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:border-[#0D58F2]/40 dark:border-[#283963] dark:bg-[#131C33] dark:text-slate-300"
                  )}
                >
                  {status}
                </button>
              )
            )}
          </div>
        </CardHeader>

        <CardContent>
          {!escrowDeployed ? (
            <EmptyState
              icon={<ShieldAlert className="h-5 w-5" aria-hidden="true" />}
              title="QmsMemoEscrow contract not deployed"
              description="Deploy or connect QmsMemoEscrow on Chain 19480 above to index real on-chain multi-token escrow activity."
            />
          ) : loadingExplorer ? (
            <p className="py-4 text-xs text-slate-500">
              Querying on-chain escrow events from QMS Testnet…
            </p>
          ) : escrowRecords.length === 0 ? (
            <p className="py-4 text-xs text-slate-500">
              No on-chain escrow payments found for filter {explorerStatusFilter}.
            </p>
          ) : (
            <div className="space-y-3">
              {escrowRecords.map((rec) => (
                <div
                  key={rec.memoId}
                  className="space-y-2 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3.5 text-xs dark:border-[#283963] dark:bg-[#10182C]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#0F172A] dark:text-[#F1F5FC]">
                        {formatTokenUnits(rec.amountWei, rec.decimals, 6)}{" "}
                        {rec.tokenSymbol}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        ({rec.tokenName})
                      </span>
                      <Badge
                        variant={getPaymentBadgeVariant(rec.status)}
                        className="font-mono text-[10px]"
                      >
                        {rec.status}
                      </Badge>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      Memo {truncateHex(rec.memoId, 6, 4)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    <a
                      href={getExplorerAddressUrl(rec.sender)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#0D58F2] hover:underline"
                    >
                      Sender: {truncateHex(rec.sender)}
                    </a>
                    <a
                      href={getExplorerAddressUrl(rec.recipient)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#0D58F2] hover:underline"
                    >
                      Recipient: {truncateHex(rec.recipient)}
                    </a>
                    <span>Created: {new Date(rec.createdAt).toLocaleString()}</span>
                    {rec.settledAt ? (
                      <span>
                        {rec.status === "REFUNDED" ? "Refunded" : "Claimed"}:{" "}
                        {new Date(rec.settledAt).toLocaleString()}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-[11px]">
                    {rec.creationTxHash ? (
                      <a
                        href={getExplorerTxUrl(rec.creationTxHash)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[#0D58F2] hover:underline dark:text-[#67E8F9]"
                      >
                        <span>
                          Creation Tx {truncateHex(rec.creationTxHash, 6, 4)}
                        </span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}
                    {rec.claimTxHash ? (
                      <a
                        href={getExplorerTxUrl(rec.claimTxHash)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-emerald-600 hover:underline dark:text-emerald-400"
                      >
                        <span>Claim Tx {truncateHex(rec.claimTxHash, 6, 4)}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}
                    {rec.refundTxHash ? (
                      <a
                        href={getExplorerTxUrl(rec.refundTxHash)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-amber-600 hover:underline dark:text-amber-400"
                      >
                        <span>
                          Refund Tx {truncateHex(rec.refundTxHash, 6, 4)}
                        </span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
