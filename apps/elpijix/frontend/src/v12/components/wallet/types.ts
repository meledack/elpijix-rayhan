import type { PaymentMethod, Role } from "../../../types";
import type { NovaWalletQuota, NovaWalletTx } from "../../v12Data";

export type WalletActionKind = "kirim" | "terima" | "lainnya";

export type WalletModalState =
  | { kind: "kirim" }
  | { kind: "terima" }
  | { kind: "lainnya" }
  | { kind: "limits" }
  | { kind: "receipt"; tx: NovaWalletTx };

export interface WalletTransferPayload {
  amount: number;
  recipient: string;
  method: PaymentMethod;
  note: string;
}

export interface WalletReceivePayload {
  amount: number;
  payer: string;
  method: "QRIS" | "Transfer Bank";
  note: string;
}

export interface WalletLimits {
  dailyLimit: number;
  subsidyQuota: number;
}

export type WalletQuickAction = "copy-card" | "toggle-number" | "download-csv" | "limits";

export interface WalletActionModalProps {
  state: WalletModalState;
  balance: number;
  cardNumber: string;
  cardRevealed: boolean;
  role: Role;
  limits: WalletLimits;
  quota: NovaWalletQuota;
  onClose: () => void;
  onTransfer: (payload: WalletTransferPayload) => void;
  onReceive: (payload: WalletReceivePayload) => void;
  onQuickAction: (action: WalletQuickAction) => void;
  onSaveLimits: (limits: WalletLimits) => void;
}
