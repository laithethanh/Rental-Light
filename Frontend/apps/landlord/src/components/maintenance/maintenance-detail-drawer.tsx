import type {
  MaintenanceCostBearer,
  MaintenanceRequestDetail,
} from "@repo/types";
import {
  Button,
  Modal,
  StatusBadge,
  Textarea,
  TextField,
  toast,
} from "@repo/ui";
import { Select } from "../ui/select";
import { useSession } from "@repo/ui/vite";
import {
  CheckCircle2,
  Image as ImageIcon,
  MessageSquare,
  ReceiptText,
  Send,
  UserCheck,
  Wrench,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useMaintenanceActions, useMaintenanceDetail } from "../../hooks/use-maintenance";
import { useSignedFileUrl } from "../../hooks/use-signed-file";
import { cn } from "../../lib/cn";
import { getActionErrorMessage } from "../../lib/errors";
import {
  displayOrDash,
  formatDateTimeValue,
  formatVnd,
} from "../../lib/format";
import { DetailDrawer } from "../ui/detail-drawer";
import { FileUploadField } from "../ui/file-upload-field";
import { ImageViewer, type ImageViewerItem } from "../ui/image-viewer";

const MONEY_INPUT = /^\d+(\.\d{1,2})?$/;
const MAX_IMAGES = 10;

const COST_BEARER_LABEL: Record<MaintenanceCostBearer, string> = {
  landlord: "Chủ trọ chịu",
  tenant: "Người thuê chịu",
  none: "Miễn phí",
};

export interface MaintenanceDetailDrawerProps {
  requestId: number | null;
  houseId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canManage: boolean;
  canBill: boolean;
  onOpenBill?: (billId: number) => void;
}

export function MaintenanceDetailDrawer({
  requestId,
  houseId,
  open,
  onOpenChange,
  canManage,
  canBill,
  onOpenBill,
}: MaintenanceDetailDrawerProps) {
  const detailQuery = useMaintenanceDetail(open ? requestId : null);
  const actions = useMaintenanceActions(houseId);
  const request = detailQuery.data;

  if (request === undefined) {
    return (
      <DetailDrawer
        open={open}
        onOpenChange={onOpenChange}
        title="Chi tiết sự cố"
        loading={detailQuery.isLoading}
        error={detailQuery.isError ? detailQuery.error : undefined}
        errorTitle="Không tải được chi tiết sự cố"
        onRetry={() => void detailQuery.refetch()}
        retrying={detailQuery.isFetching}
      />
    );
  }

  const writable = canManage;
  const canAssign = writable && request.status === "open";
  const canProcess = writable && request.status === "assigned";
  const canFix = writable && request.status === "processing";
  const canReject =
    writable && (request.status === "open" || request.status === "assigned");
  const canCharge =
    canManage &&
    canBill &&
    request.status === "fixed" &&
    request.costBearer === "tenant" &&
    request.contractId !== null &&
    request.chargeBillId === null;

  return (
    <DetailDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={request.title}
      description={`Phòng ${request.roomNumber} · ${request.houseName}`}
      badge={<StatusBadge domain="maintenance" status={request.status} />}
      loading={detailQuery.isLoading && request === undefined}
      error={detailQuery.isError ? detailQuery.error : undefined}
      errorTitle="Không tải được chi tiết sự cố"
      onRetry={() => void detailQuery.refetch()}
      retrying={detailQuery.isFetching}
      footer={
        canManage ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {canReject ? <RejectButton request={request} actions={actions} /> : null}
            {canAssign ? <AssignButton request={request} actions={actions} /> : null}
            {canProcess ? (
              <Button
                size="sm"
                loading={actions.updateStatus.isPending}
                leftIcon={<Wrench />}
                onClick={() =>
                  void actions.updateStatus.mutateAsync({
                    requestId: request.id,
                    input: { status: "processing" },
                  })
                }
              >
                Bắt đầu xử lý
              </Button>
            ) : null}
            {canFix ? <CompleteRepairButton request={request} actions={actions} /> : null}
            {canCharge ? (
              <ChargeButton request={request} actions={actions} />
            ) : null}
            {request.chargeBillId !== null ? (
              <Button
                size="sm"
                variant="outline"
                leftIcon={<ReceiptText />}
                onClick={() => onOpenBill?.(request.chargeBillId as number)}
              >
                Xem hóa đơn phí
              </Button>
            ) : null}
          </div>
        ) : undefined
      }
    >
      <div className="space-y-5">
        <section className="grid gap-2.5 sm:grid-cols-2">
          <Meta label="Mức ưu tiên">
            <StatusBadge domain="maintenance_priority" status={request.priority} />
          </Meta>
          <Meta label="Người thuê">{displayOrDash(request.tenantName)}</Meta>
          <Meta label="Điện thoại">{displayOrDash(request.tenantPhone)}</Meta>
          <Meta label="Người xử lý">{displayOrDash(request.assigneeName)}</Meta>
          <Meta label="Ngày gửi">{formatDateTimeValue(request.createdAt)}</Meta>
          <Meta label="Hoàn tất lúc">
            {request.resolvedAt === null
              ? "-"
              : formatDateTimeValue(request.resolvedAt)}
          </Meta>
          <Meta label="Chi phí dự kiến">
            {request.estimatedCost === null
              ? "-"
              : formatVnd(request.estimatedCost)}
          </Meta>
          <Meta label="Chi phí thực tế">
            {request.actualCost === null ? "-" : formatVnd(request.actualCost)}
          </Meta>
          <Meta label="Người chịu phí">
            {COST_BEARER_LABEL[request.costBearer]}
          </Meta>
        </section>

        <section className="surface-panel p-3.5">
          <h3 className="text-sm font-semibold text-foreground">Mô tả sự cố</h3>
          <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
            {request.description?.trim() ? request.description : "Không có mô tả."}
          </p>
          {request.rejectReason !== null ? (
            <p className="mt-3 rounded-lg bg-status-red-bg/60 px-3 py-2 text-xs text-status-red-fg">
              Lý do từ chối: {request.rejectReason}
            </p>
          ) : null}
        </section>

        <ImagesSection
          request={request}
          canUpload={writable && request.images.length < MAX_IMAGES}
          uploading={actions.addImages.isPending}
          onUpload={async (mediaIds) => {
            await actions.addImages.mutateAsync({
              requestId: request.id,
              imageMediaIds: mediaIds,
            });
          }}
        />

        <CommentsSection
          request={request}
          canComment={canManage}
          sending={actions.addComment.isPending}
          onSend={async (message) => {
            await actions.addComment.mutateAsync({
              requestId: request.id,
              message,
            });
          }}
        />
      </div>
    </DetailDrawer>
  );
}

function Meta({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-muted/20 px-3 py-2">
      <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <div className="mt-0.5 text-sm font-medium text-foreground">{children}</div>
    </div>
  );
}

function ImagesSection({
  request,
  canUpload,
  uploading,
  onUpload,
}: {
  request: MaintenanceRequestDetail;
  canUpload: boolean;
  uploading: boolean;
  onUpload: (mediaIds: number[]) => Promise<void>;
}) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [uploadingFiles, setUploadingFiles] = useState<
    import("@repo/api-client").UploadResult[]
  >([]);
  const [showUpload, setShowUpload] = useState(false);

  const viewerImages: ImageViewerItem[] = request.images
    .filter((image) => image.url !== null && image.url !== "")
    .map((image) => ({
      url: image.url as string,
      alt: `Ảnh sự cố ${request.title}`,
    }));

  const submitUpload = async () => {
    const ids = uploadingFiles.map((file) => file.mediaId);
    if (ids.length === 0) {
      toast.error("Vui lòng chọn ảnh cần tải lên.");
      return;
    }
    try {
      await onUpload(ids);
      setUploadingFiles([]);
      setShowUpload(false);
    } catch {
      return;
    }
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <ImageIcon className="size-4" aria-hidden />
          Ảnh hiện trường ({request.images.length})
        </h3>
        {canUpload ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowUpload((value) => !value)}
          >
            {showUpload ? "Đóng" : "Thêm ảnh"}
          </Button>
        ) : null}
      </div>

      {request.images.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
          Chưa có ảnh đính kèm.
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {request.images.map((image) => {
            const viewerIndex = viewerImages.findIndex(
              (item) => item.url === image.url,
            );
            return (
              <ImageTile
                key={image.id}
                url={image.url}
                mediaId={image.mediaId}
                alt={`Ảnh sự cố ${request.title}`}
                onClick={() => {
                  if (viewerIndex >= 0) setViewerIndex(viewerIndex);
                }}
              />
            );
          })}
        </div>
      )}

      {showUpload && canUpload ? (
        <div className="space-y-2 rounded-xl border border-border bg-muted/20 p-3">
          <FileUploadField
            label="Ảnh bổ sung"
            purpose="maintenance"
            accept="image/*"
            multiple
            maxFiles={MAX_IMAGES - request.images.length}
            maxSizeMb={5}
            value={uploadingFiles}
            onChange={setUploadingFiles}
            disabled={uploading}
          />
          <div className="flex justify-end">
            <Button
              size="sm"
              loading={uploading}
              disabled={uploadingFiles.length === 0}
              leftIcon={<Send />}
              onClick={() => void submitUpload()}
            >
              Lưu ảnh
            </Button>
          </div>
        </div>
      ) : null}

      {viewerIndex !== null ? (
        <ImageViewer
          open
          onOpenChange={(next) => {
            if (!next) setViewerIndex(null);
          }}
          images={viewerImages}
          initialIndex={viewerIndex}
        />
      ) : null}
    </section>
  );
}

function ImageTile({
  url,
  mediaId,
  alt,
  onClick,
}: {
  url: string | null;
  mediaId: number;
  alt: string;
  onClick: () => void;
}) {
  if (url === null || url === "") {
    return <SignedImageTile mediaId={mediaId} alt={alt} />;
  }
  return (
    <button
      type="button"
      className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-muted"
      onClick={onClick}
    >
      <img src={url} alt={alt} className="size-full object-cover transition-transform group-hover:scale-105" />
    </button>
  );
}

function SignedImageTile({ mediaId, alt }: { mediaId: number; alt: string }) {
  const signed = useSignedFileUrl(mediaId);
  return (
    <div className="relative aspect-square overflow-hidden rounded-lg border border-border bg-muted">
      {signed.data ? (
        <img src={signed.data.url} alt={alt} className="size-full object-cover" />
      ) : (
        <span className="grid size-full place-items-center text-[10px] text-muted-foreground">
          Không có ảnh
        </span>
      )}
    </div>
  );
}

function CommentsSection({
  request,
  canComment,
  sending,
  onSend,
}: {
  request: MaintenanceRequestDetail;
  canComment: boolean;
  sending: boolean;
  onSend: (message: string) => Promise<void>;
}) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sendingLocal, setSendingLocal] = useState(false);
  const busy = sending || sendingLocal;

  useEffect(() => {
    setMessage("");
    setError(null);
  }, [request.id]);

  const submit = async () => {
    const trimmed = message.trim();
    if (trimmed === "") {
      setError("Vui lòng nhập nội dung bình luận.");
      return;
    }
    setSendingLocal(true);
    setError(null);
    try {
      await onSend(trimmed);
      setMessage("");
    } catch (submitError) {
      setError(
        getActionErrorMessage(
          submitError,
          "Không thể gửi bình luận",
          "yêu cầu bảo trì",
        ),
      );
    } finally {
      setSendingLocal(false);
    }
  };

  return (
    <section className="space-y-2.5">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <MessageSquare className="size-4" aria-hidden />
        Trao đổi ({request.comments.length})
      </h3>

      {request.comments.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
          Chưa có bình luận nào.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {request.comments.map((comment) => (
            <li
              key={comment.id}
              className="rounded-xl border border-border bg-card px-3 py-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-foreground">
                  {comment.author.fullName}
                </span>
                <span className="text-muted-foreground">
                  {formatDateTimeValue(comment.createdAt)}
                </span>
              </div>
              <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
                {comment.message}
              </p>
            </li>
          ))}
        </ul>
      )}

      {canComment ? (
        <div className="space-y-2">
          <Textarea
            label="Bình luận"
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
              if (error !== null) setError(null);
            }}
            placeholder="Nhập nội dung trao đổi với người thuê..."
            maxLength={2000}
            error={error ?? undefined}
            disabled={busy}
          />
          <div className="flex justify-end">
            <Button
              size="sm"
              loading={busy}
              leftIcon={<Send />}
              onClick={() => void submit()}
            >
              Gửi bình luận
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function AssignButton({
  request,
  actions,
}: {
  request: MaintenanceRequestDetail;
  actions: ReturnType<typeof useMaintenanceActions>;
}) {
  const session = useSession();
  const [open, setOpen] = useState(false);
  const [assignee, setAssignee] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setAssignee(
        session.user?.id === undefined ? "" : String(session.user.id),
      );
      setError(null);
    }
  }, [open, session.user?.id]);

  const submit = async () => {
    const id = Number(assignee);
    if (!Number.isInteger(id) || id <= 0) {
      setError("Nhập ID người xử lý hợp lệ.");
      return;
    }
    try {
      await actions.assign.mutateAsync({
        requestId: request.id,
        input: { assignedTo: id },
      });
      setOpen(false);
    } catch (submitError) {
      setError(
        getActionErrorMessage(
          submitError,
          "Không thể phân công người xử lý",
          "yêu cầu bảo trì",
        ),
      );
    }
  };

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        leftIcon={<UserCheck />}
        onClick={() => setOpen(true)}
      >
        Phân công
      </Button>
      <Modal
        open={open}
        onOpenChange={(next) => {
          if (!actions.assign.isPending) setOpen(next);
        }}
        title="Phân công xử lý"
        description="Chọn người đang quản lý nhà này để giao xử lý sự cố."
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              disabled={actions.assign.isPending}
              onClick={() => setOpen(false)}
            >
              Hủy
            </Button>
            <Button
              loading={actions.assign.isPending}
              onClick={() => void submit()}
            >
              Phân công
            </Button>
          </>
        }
      >
        <TextField
          label="ID người xử lý"
          type="number"
          min={1}
          required
          value={assignee}
          onChange={(event) => {
            setAssignee(event.target.value);
            if (error !== null) setError(null);
          }}
          error={error ?? undefined}
          placeholder="Nhập ID tài khoản quản lý"
        />
      </Modal>
    </>
  );
}

function RejectButton({
  request,
  actions,
}: {
  request: MaintenanceRequestDetail;
  actions: ReturnType<typeof useMaintenanceActions>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason("");
      setError(null);
    }
  }, [open]);

  const submit = async () => {
    const trimmed = reason.trim();
    if (trimmed === "") {
      setError("Vui lòng nhập lý do từ chối.");
      return;
    }
    try {
      await actions.updateStatus.mutateAsync({
        requestId: request.id,
        input: { status: "rejected", rejectReason: trimmed },
      });
      setOpen(false);
    } catch (submitError) {
      setError(
        getActionErrorMessage(
          submitError,
          "Không thể từ chối yêu cầu bảo trì",
          "yêu cầu bảo trì",
        ),
      );
    }
  };

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        leftIcon={<XCircle />}
        onClick={() => setOpen(true)}
      >
        Từ chối
      </Button>
      <Modal
        open={open}
        onOpenChange={(next) => {
          if (!actions.updateStatus.isPending) setOpen(next);
        }}
        title="Từ chối yêu cầu bảo trì"
        description="Người thuê sẽ nhận được lý do từ chối."
        footer={
          <>
            <Button
              variant="outline"
              disabled={actions.updateStatus.isPending}
              onClick={() => setOpen(false)}
            >
              Hủy
            </Button>
            <Button
              variant="destructive"
              loading={actions.updateStatus.isPending}
              onClick={() => void submit()}
            >
              Từ chối
            </Button>
          </>
        }
      >
        <Textarea
          label="Lý do từ chối"
          required
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            if (error !== null) setError(null);
          }}
          maxLength={500}
          error={error ?? undefined}
          placeholder="Ví dụ: Không thuộc phạm vi sửa chữa của chủ trọ."
        />
      </Modal>
    </>
  );
}

function CompleteRepairButton({
  request,
  actions,
}: {
  request: MaintenanceRequestDetail;
  actions: ReturnType<typeof useMaintenanceActions>;
}) {
  const [open, setOpen] = useState(false);
  const [estimatedCost, setEstimatedCost] = useState("");
  const [actualCost, setActualCost] = useState("");
  const [costBearer, setCostBearer] = useState<MaintenanceCostBearer>(
    request.costBearer,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setEstimatedCost(request.estimatedCost ?? "");
      setActualCost(request.actualCost ?? "");
      setCostBearer(request.costBearer);
      setError(null);
    }
  }, [open, request.actualCost, request.costBearer, request.estimatedCost]);

  const submit = async () => {
    const estimated = estimatedCost.trim();
    const actual = actualCost.trim();
    if (estimated !== "" && !MONEY_INPUT.test(estimated)) {
      setError("Chi phí dự kiến phải là số không âm, tối đa 2 chữ số thập phân.");
      return;
    }
    if (actual !== "" && !MONEY_INPUT.test(actual)) {
      setError("Chi phí thực tế phải là số không âm, tối đa 2 chữ số thập phân.");
      return;
    }
    try {
      await actions.updateStatus.mutateAsync({
        requestId: request.id,
        input: {
          status: "fixed",
          costBearer,
          ...(estimated === "" ? {} : { estimatedCost: estimated }),
          ...(actual === "" ? {} : { actualCost: actual }),
        },
      });
      setOpen(false);
    } catch (submitError) {
      setError(
        getActionErrorMessage(
          submitError,
          "Không thể xác nhận đã sửa xong",
          "yêu cầu bảo trì",
        ),
      );
    }
  };

  return (
    <>
      <Button
        size="sm"
        leftIcon={<CheckCircle2 />}
        onClick={() => setOpen(true)}
      >
        Đã sửa xong
      </Button>
      <Modal
        open={open}
        onOpenChange={(next) => {
          if (!actions.updateStatus.isPending) setOpen(next);
        }}
        title="Hoàn tất sửa chữa"
        description="Ghi nhận chi phí và người chịu phí trước khi đóng yêu cầu."
        footer={
          <>
            <Button
              variant="outline"
              disabled={actions.updateStatus.isPending}
              onClick={() => setOpen(false)}
            >
              Hủy
            </Button>
            <Button
              loading={actions.updateStatus.isPending}
              onClick={() => void submit()}
            >
              Xác nhận hoàn tất
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Select
            label="Người chịu chi phí"
            value={costBearer}
            onChange={(event) =>
              setCostBearer(event.target.value as MaintenanceCostBearer)
            }
            disabled={actions.updateStatus.isPending}
          >
            {Object.entries(COST_BEARER_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <TextField
            label="Chi phí dự kiến"
            inputMode="decimal"
            value={estimatedCost}
            onChange={(event) => setEstimatedCost(event.target.value)}
            placeholder="0"
            disabled={actions.updateStatus.isPending}
          />
          <TextField
            label="Chi phí thực tế"
            inputMode="decimal"
            value={actualCost}
            onChange={(event) => setActualCost(event.target.value)}
            placeholder="0"
            disabled={actions.updateStatus.isPending}
          />
          {error !== null ? (
            <p className="text-xs text-destructive">{error}</p>
          ) : null}
        </div>
      </Modal>
    </>
  );
}

function ChargeButton({
  request,
  actions,
}: {
  request: MaintenanceRequestDetail;
  actions: ReturnType<typeof useMaintenanceActions>;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setAmount(
        request.actualCost ??
          request.estimatedCost ??
          "",
      );
      setNote("");
      setError(null);
    }
  }, [open, request.actualCost, request.estimatedCost]);

  const submit = async () => {
    const trimmed = amount.trim();
    if (trimmed === "") {
      setError("Vui lòng nhập số tiền cần thu.");
      return;
    }
    if (!MONEY_INPUT.test(trimmed)) {
      setError("Số tiền phải là số không âm, tối đa 2 chữ số thập phân.");
      return;
    }
    try {
      await actions.chargeToTenant.mutateAsync({
        requestId: request.id,
        input: {
          amount: trimmed,
          ...(note.trim() === "" ? {} : { note: note.trim() }),
        },
      });
      setOpen(false);
    } catch (submitError) {
      setError(
        getActionErrorMessage(
          submitError,
          "Không thể lập hóa đơn phí sửa chữa",
          "yêu cầu bảo trì hoặc hợp đồng",
        ),
      );
    }
  };

  return (
    <>
      <Button
        size="sm"
        leftIcon={<ReceiptText />}
        onClick={() => setOpen(true)}
      >
        Tính phí người thuê
      </Button>
      <Modal
        open={open}
        onOpenChange={(next) => {
          if (!actions.chargeToTenant.isPending) setOpen(next);
        }}
        title="Lập hóa đơn phí sửa chữa"
        description="Hóa đơn phát sinh sẽ được phát hành ngay cho hợp đồng của người thuê."
        footer={
          <>
            <Button
              variant="outline"
              disabled={actions.chargeToTenant.isPending}
              onClick={() => setOpen(false)}
            >
              Hủy
            </Button>
            <Button
              loading={actions.chargeToTenant.isPending}
              onClick={() => void submit()}
            >
              Tạo hóa đơn
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <TextField
            label="Số tiền"
            inputMode="decimal"
            required
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              if (error !== null) setError(null);
            }}
            placeholder="0"
            disabled={actions.chargeToTenant.isPending}
          />
          <Textarea
            label="Ghi chú"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            placeholder="Ghi chú trên hóa đơn"
            disabled={actions.chargeToTenant.isPending}
          />
          {error !== null ? (
            <p className={cn("text-xs text-destructive")}>{error}</p>
          ) : null}
        </div>
      </Modal>
    </>
  );
}
