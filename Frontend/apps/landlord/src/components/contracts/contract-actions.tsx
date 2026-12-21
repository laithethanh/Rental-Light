import type { ContractDetail } from "@repo/types";
import { Button, ConfirmDialog } from "@repo/ui";
import {
  Ban,
  CalendarPlus,
  CheckCheck,
  FileSignature,
  FileUp,
  MoreHorizontal,
  Pencil,
  Play,
  ReceiptText,
  ShieldCheck,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useContractActions } from "../../hooks/use-contracts";
import {
  ContractActionDialog,
  type ContractActionKind,
} from "./contract-action-dialogs";
import { UploadSignedDialog } from "./upload-signed-dialog";

const STOP = (event: React.MouseEvent) => {
  event.preventDefault();
  event.stopPropagation();
};

export type ContractDialogAction =
  | ContractActionKind
  | "upload-signed"
  | "send-for-signature"
  | "rent-change";

export interface ContractActionsProps {
  contract: ContractDetail;
  houseId: number;
  canManage: boolean;
  action: ContractDialogAction | null;
  onActionChange: (action: ContractDialogAction | null) => void;
}

export function ContractActions({
  contract,
  houseId,
  canManage,
  action,
  onActionChange,
}: ContractActionsProps) {
  const actions = useContractActions(contract.id);
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const dialog: ContractActionKind | null =
    action !== null &&
    action !== "upload-signed" &&
    action !== "send-for-signature" &&
    action !== "rent-change"
      ? action
      : null;
  const uploadOpen = action === "upload-signed";
  const sendOpen = action === "send-for-signature";

  useEffect(() => {
    if (!menuOpen) return;
    const handle = (event: MouseEvent) => {
      if (menuRef.current !== null && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [menuOpen]);

  if (!canManage) return null;

  const blockers: string[] = [];
  if (contract.contractPdfMediaId === null) {
    blockers.push("Chưa tải lên hợp đồng đã ký (PDF).");
  }
  if (
    !contract.occupants.some(
      (occupant) => occupant.isRepresentative && occupant.userId !== null,
    )
  ) {
    blockers.push("Người đại diện chưa liên kết tài khoản người dùng.");
  }

  const status = contract.status;
  const detailPath = `/houses/${houseId}/contracts/${contract.id}`;

  const menuItems: Array<{
    key: string;
    label: string;
    icon: React.ReactNode;
    onSelect: () => void;
    destructive?: boolean;
  }> = [];

  if (status === "draft") {
    menuItems.push({
      key: "cancel",
      label: "Hủy hợp đồng",
      icon: <Ban className="size-4" strokeWidth={1.9} />,
      onSelect: () => onActionChange("cancel"),
      destructive: true,
    });
  }
  if (status === "pending_signature") {
    menuItems.push({
      key: "cancel",
      label: "Hủy hợp đồng",
      icon: <Ban className="size-4" strokeWidth={1.9} />,
      onSelect: () => onActionChange("cancel"),
      destructive: true,
    });
  }
  if (status === "active") {
    menuItems.push(
      {
        key: "extend",
        label: "Gia hạn hợp đồng",
        icon: <CalendarPlus className="size-4" strokeWidth={1.9} />,
        onSelect: () => onActionChange("extend"),
      },
      {
        key: "terminate",
        label: "Chấm dứt trước hạn",
        icon: <XCircle className="size-4" strokeWidth={1.9} />,
        onSelect: () => onActionChange("terminate"),
        destructive: true,
      },
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2" onClick={STOP}>
        {status === "draft" ? (
          <>
            <Button
              variant="outline"
              leftIcon={<Pencil />}
              onClick={() => navigate(`${detailPath}/edit`)}
            >
              Sửa
            </Button>
            <Button
              leftIcon={<FileSignature />}
              onClick={() => onActionChange("send-for-signature")}
              loading={actions.sendForSignature.isPending}
            >
              Gửi khách ký
            </Button>
          </>
        ) : null}

        {status === "pending_signature" ? (
          <>
            <Button
              variant={contract.contractPdfMediaId === null ? "primary" : "outline"}
              leftIcon={<FileUp />}
              onClick={() => onActionChange("upload-signed")}
            >
              {contract.contractPdfMediaId === null
                ? "Tải bản đã ký"
                : "Thay bản đã ký"}
            </Button>
            <Button
              leftIcon={<Play />}
              onClick={() => onActionChange("activate")}
              disabled={blockers.length > 0}
              title={
                blockers.length > 0
                  ? "Cần tải PDF đã ký và có người đại diện liên kết tài khoản."
                  : undefined
              }
            >
              Kích hoạt
            </Button>
          </>
        ) : null}

        {status === "active" ? (
          <>
            <Button
              variant="outline"
              leftIcon={<TrendingUp />}
              onClick={() => onActionChange("rent-change")}
            >
              Đổi giá thuê
            </Button>
            <Button
              leftIcon={<CheckCheck />}
              onClick={() => onActionChange("finish")}
            >
              Kết thúc hợp đồng
            </Button>
          </>
        ) : null}

        {status === "finished" || status === "terminated" ? (
          <Button leftIcon={<ReceiptText />} onClick={() => onActionChange("liquidate")}>
            Thanh lý hợp đồng
          </Button>
        ) : null}

        {status === "liquidated" || status === "draft" ? (
          status === "liquidated" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-status-gray-bg px-3 py-1 text-xs font-medium text-status-gray-fg">
              <ShieldCheck className="size-3.5" strokeWidth={2} aria-hidden />
              Hồ sơ đã khép lại
            </span>
          ) : null
        ) : null}

        {menuItems.length > 0 ? (
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              aria-label="Thao tác khác"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
              className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <MoreHorizontal className="size-4" strokeWidth={1.9} aria-hidden />
            </button>
            {menuOpen ? (
              <div className="absolute right-0 z-30 mt-1 w-56 overflow-hidden rounded-xl border border-border bg-card p-1 shadow-pop animate-console-scale-in">
                {menuItems.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      item.onSelect();
                    }}
                    className={
                      item.destructive
                        ? "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-destructive transition-colors hover:bg-destructive/10"
                        : "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-foreground transition-colors hover:bg-muted"
                    }
                  >
                    {item.icon}
                    {item.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <ContractActionDialog
        kind={dialog}
        contract={contract}
        houseId={houseId}
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) onActionChange(null);
        }}
        activationBlockers={blockers}
      />

      <UploadSignedDialog
        contract={contract}
        houseId={houseId}
        open={uploadOpen}
        onOpenChange={(open) => {
          if (!open) onActionChange(null);
        }}
      />

      <ConfirmDialog
        open={sendOpen}
        onOpenChange={(open) => {
          if (!open) onActionChange(null);
        }}
        title="Gửi hợp đồng cho khách thuê ký?"
        description={`Hợp đồng ${contract.contractCode} sẽ chuyển sang trạng thái Chờ ký. Khách thuê nhận thông báo và ký trên ứng dụng.`}
        confirmLabel="Gửi cho khách"
        loading={actions.sendForSignature.isPending}
        onConfirm={() => {
          void actions.sendForSignature.mutateAsync({
            contractId: contract.id,
            houseId,
          });
        }}
      />
    </>
  );
}
