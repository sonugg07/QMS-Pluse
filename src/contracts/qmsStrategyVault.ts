import type { Address } from "viem";
import {
  QMS_STRATEGY_VAULT_BYTECODE,
  QMS_STRATEGY_VAULT_COMPILED_ABI,
} from "./compiledArtifacts";

export const STRATEGY_CONTRACT_STORAGE_KEY = "qms_pulse_strategy_contract";

export const QMS_STRATEGY_CONTRACT_ADDRESS =
  (process.env.NEXT_PUBLIC_STRATEGY_CONTRACT_ADDRESS?.trim() ||
    null) as Address | null;

export const QMS_STRATEGY_VAULT_ABI = QMS_STRATEGY_VAULT_COMPILED_ABI;
export { QMS_STRATEGY_VAULT_BYTECODE };
