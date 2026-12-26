import type { Address } from "viem";
import {
  QMS_GOVERNANCE_REWARDS_BYTECODE,
  QMS_GOVERNANCE_REWARDS_COMPILED_ABI,
} from "./compiledArtifacts";

export const GOVERNANCE_CONTRACT_STORAGE_KEY = "qms_pulse_governance_contract";

export const QMS_GOVERNANCE_CONTRACT_ADDRESS =
  (process.env.NEXT_PUBLIC_GOVERNANCE_CONTRACT_ADDRESS?.trim() ||
    null) as Address | null;

export const QMS_GOVERNANCE_REWARDS_ABI = QMS_GOVERNANCE_REWARDS_COMPILED_ABI;
export { QMS_GOVERNANCE_REWARDS_BYTECODE };
