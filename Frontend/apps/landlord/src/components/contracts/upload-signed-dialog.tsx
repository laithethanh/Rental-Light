import type { ContractDetail } from "@repo/types";
import type { UploadResult } from "@repo/api-client";
import { Button, Modal, toast } from "@repo/ui";
import { FileUp } from "lucide-react";
import { useEffect, useState } from "react";
import { getActionErrorMessage } from "../../lib/errors";
import { useContractActions } from "../../hooks/use-contracts";
import { FileUploadField } from "../ui/file-upload-field";

export interface UploadSignedDialogProps {
  contract: ContractDetail;
  houseId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function UploadSignedDialog({
  contract,
  houseId,
  open,
  onOpenChange,
}: UploadSignedDialogProps) {
  const actions = useContractActions(contract.id);
  const [files, setFiles] = useState<UploadResult[]>([]);

  useEffect(() => {
    if (!open) setFiles([]);
  }, [open]);

  const submit = async () => {
    const file = files[0];
    if (file === undefined) {
      toast.error("Chọn tệp PDF hợp đồng đã ký.");
      return;
    }
    try {
      await actions.uploadSigned.mutateAsync({
        contractId: contract.id,
        houseId,
        mediaId: file.mediaId,
      });
      onOpenChange(false);
    } catch (error) {
      toast.error(
        getActionErrorMessage(
          error,
          "Không thể tải lên hợp đồng đã ký",
          "hợp đồng",
        ),
      );
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Tải lên hợp đồng đã ký"
      description="Tải bản PDF có đầy đủ chữ ký của hai bên để hoàn tất bước ký."
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={actions.uploadSigned.isPending}
          >
            Hủy
          </Button>
          <Button
            onClick={() => void submit()}
            loading={actions.uploadSigned.isPending}
            leftIcon={<FileUp />}
          >
            Tải lên
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          {contract.contractCode} · Phòng {contract.room.roomNumber} ·{" "}
          {contract.tenant.fullName}
        </div>
        <FileUploadField
          label="Tệp hợp đồng đã ký"
          purpose="contract_pdf"
          value={files}
          onChange={setFiles}
          accept="application/pdf,.pdf"
          maxSizeMb={20}
          required
          hint="Chỉ nhận tệp PDF, tối đa 20 MB."
        />
      </div>
    </Modal>
  );
}
