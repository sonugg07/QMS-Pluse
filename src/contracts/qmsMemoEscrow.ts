import type { Address } from "viem";
import {
  QMS_MEMO_ESCROW_BYTECODE,
  QMS_MEMO_ESCROW_COMPILED_ABI,
} from "./compiledArtifacts";

export const MEMO_ESCROW_CONTRACT_STORAGE_KEY =
  "qms_pulse_memo_escrow_contract";

export const QMS_MEMO_ESCROW_CONTRACT_ADDRESS =
  (process.env.NEXT_PUBLIC_MEMO_ESCROW_CONTRACT_ADDRESS?.trim() ||
    null) as Address | null;

export const QMS_MEMO_ESCROW_ABI = QMS_MEMO_ESCROW_COMPILED_ABI;
export { QMS_MEMO_ESCROW_BYTECODE };
