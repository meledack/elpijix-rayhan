import { AlertTriangle } from "lucide-react";
import { Button } from "./Button";
import { Modal } from "./Modal";

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Hapus",
  cancelLabel = "Batal",
  loading = false,
  tone = "crimson",
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  tone?: "crimson" | "teal";
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      accent={tone === "crimson" ? "crimson" : "teal"}
      title={
        <span className="flex items-center gap-2">
          <AlertTriangle className={tone === "crimson" ? "h-5 w-5 text-crimson" : "h-5 w-5 text-teal"} />
          {title}
        </span>
      }
      description={description}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "crimson" ? "danger" : "primary"}
            size="sm"
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="pb-2 text-sm text-slate-400">
        Tindakan ini tercatat pada audit trail dan tidak dapat dibatalkan otomatis.
      </p>
    </Modal>
  );
}
