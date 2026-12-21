"use client";

import {
  ArrowLeft,
  Loader2,
  MapPin,
  RefreshCw,
  Send,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { MaintenancePriority } from "@repo/types";
import { getApiErrorMessage } from "@repo/api-client";
import { useImageCrop } from "@repo/ui";
import { EmptyState } from "@/components/data/empty-state";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { Alert } from "@/components/feedback/alert";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { PageHeader } from "@/components/layout/page-header";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { uploadApi } from "@/lib/api-domains";
import { getActionErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { createMaintenanceRequestSchema } from "@/lib/validation";
import {
  ImageUploadGrid,
  type UploadGridItem,
} from "./image-upload-grid";
import { PRIORITY_OPTIONS } from "./labels";
import { useCreateMaintenance } from "./mutations";
import { useActiveContractsForMaintenance } from "./queries";

const MAX_IMAGES = 10;
const MAX_BYTES = 5 * 1024 * 1024;

const createId = (): string => {
  const cryptoObject = (globalThis as { crypto?: { randomUUID?: () => string } })
    .crypto;

  return cryptoObject?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
};

interface FormErrors {
  title?: string;
  description?: string;
  form?: string;
}

export function MaintenanceCreatePage() {
  const router = useRouter();
  const { toast } = useToast();
  const contractsQuery = useActiveContractsForMaintenance();
  const createMutation = useCreateMaintenance();
  const { crop: cropImage, dialog: cropDialog } = useImageCrop();

  const contracts = useMemo(
    () => contractsQuery.data ?? [],
    [contractsQuery.data],
  );

  const [contractId, setContractId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<MaintenancePriority>("medium");
  const [items, setItems] = useState<UploadGridItem[]>([]);
  const [errors, setErrors] = useState<FormErrors>({});

  const itemsRef = useRef<UploadGridItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    return () => {
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  useEffect(() => {
    if (contractId === null && contracts.length > 0) {
      setContractId(contracts[0].id);
    }
  }, [contractId, contracts]);

  const selectedContract =
    contracts.find((contract) => contract.id === contractId) ?? null;

  const uploadOne = useCallback(async (id: string, file: File) => {
    setItems((previous) =>
      previous.map((item) =>
        item.id === id
          ? { ...item, status: "uploading", error: undefined }
          : item,
      ),
    );

    try {
      const result = await uploadApi.upload("maintenance", file);

      setItems((previous) =>
        previous.map((item) =>
          item.id === id
            ? { ...item, status: "done", mediaId: result.mediaId, error: undefined }
            : item,
        ),
      );
    } catch (error) {
      setItems((previous) =>
        previous.map((item) =>
          item.id === id
            ? {
                ...item,
                status: "error",
                error: getActionErrorMessage(
                  error,
                  "Không tải được ảnh",
                  "tệp ảnh",
                ),
              }
            : item,
        ),
      );
    }
  }, []);

  const handleFiles = useCallback(
    async (files: File[]) => {
      const remaining = MAX_IMAGES - itemsRef.current.length;

      if (remaining <= 0) {
        toast({
          title: "Đã đủ số ảnh",
          description: `Mỗi yêu cầu chỉ được đính kèm tối đa ${MAX_IMAGES} ảnh.`,
          variant: "error",
        });
        return;
      }

      const accepted: { id: string; file: File }[] = [];
      let skipped = 0;

      for (const file of files) {
        if (accepted.length >= remaining) {
          skipped += 1;
          continue;
        }

        if (!file.type.startsWith("image/") || file.size > MAX_BYTES) {
          skipped += 1;
          continue;
        }

        accepted.push({ id: createId(), file });
      }

      if (skipped > 0) {
        toast({
          title: "Một số ảnh không hợp lệ",
          description: `Chỉ nhận ảnh PNG/JPG/WEBP tối đa 5MB, tối đa ${MAX_IMAGES} ảnh.`,
          variant: "error",
        });
      }

      if (accepted.length === 0) {
        return;
      }

      const cropped: { id: string; file: File }[] = [];
      for (const { id, file } of accepted) {
        const result = await cropImage(file, "maintenance");
        if (result === null) break;
        cropped.push({ id, file: result });
      }

      if (cropped.length === 0) {
        return;
      }

      const newItems: UploadGridItem[] = cropped.map(({ id, file }) => ({
        id,
        file,
        previewUrl: URL.createObjectURL(file),
        status: "uploading",
      }));

      setItems((previous) => [...previous, ...newItems]);
      cropped.forEach(({ id, file }) => {
        void uploadOne(id, file);
      });
    },
    [cropImage, toast, uploadOne],
  );

  const handleRemove = useCallback((id: string) => {
    setItems((previous) => {
      const target = previous.find((item) => item.id === id);

      if (target !== undefined) {
        URL.revokeObjectURL(target.previewUrl);
      }

      return previous.filter((item) => item.id !== id);
    });
  }, []);

  const handleRetry = useCallback(
    (id: string) => {
      const target = itemsRef.current.find((item) => item.id === id);

      if (target !== undefined) {
        void uploadOne(id, target.file);
      }
    },
    [uploadOne],
  );

  const uploading = items.some((item) => item.status === "uploading");
  const failedCount = items.filter((item) => item.status === "error").length;

  const validate = (): boolean => {
    if (selectedContract === null) {
      setErrors({ form: "Bạn cần hợp đồng đang hiệu lực để báo sự cố." });
      return false;
    }

    const mediaIds = items
      .filter((item) => item.status === "done" && item.mediaId !== undefined)
      .map((item) => item.mediaId as number);
    const parsed = createMaintenanceRequestSchema.safeParse({
      contractId: selectedContract.id,
      title,
      description: description.trim() === "" ? null : description,
      priority,
      imageMediaIds: mediaIds.length > 0 ? mediaIds : undefined,
    });

    if (parsed.success) {
      setErrors({});
      return true;
    }

    const next: FormErrors = {};

    for (const issue of parsed.error.issues) {
      const field = issue.path[0];

      if (field === "title") {
        next.title ??= issue.message;
      } else if (field === "description") {
        next.description ??= issue.message;
      } else if (field === "imageMediaIds") {
        next.form ??= issue.message;
      }
    }

    if (Object.keys(next).length === 0) {
      next.form = parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.";
    }

    setErrors(next);

    return false;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (selectedContract === null || uploading || failedCount > 0) {
      return;
    }

    if (!validate()) {
      return;
    }

    const mediaIds = items
      .filter((item) => item.status === "done" && item.mediaId !== undefined)
      .map((item) => item.mediaId as number);

    try {
      const request = await createMutation.mutateAsync({
        contractId: selectedContract.id,
        title: title.trim(),
        description:
          description.trim() === "" ? undefined : description.trim(),
        priority,
        imageMediaIds: mediaIds.length > 0 ? mediaIds : undefined,
      });

      toast({
        title: "Đã gửi yêu cầu sự cố",
        description: "Chủ nhà sẽ xem và phản hồi trong thời gian sớm nhất.",
        variant: "success",
      });
      router.push(`/tai-khoan/su-co/${request.id}`);
    } catch (error) {
      const message = getActionErrorMessage(
        error,
        "Không thể gửi yêu cầu sự cố",
        "hợp đồng",
      );
      setErrors((previous) => ({ ...previous, form: message }));
      toast({
        title: "Không gửi được yêu cầu",
        description: message,
        variant: "error",
      });
    }
  };

  const breadcrumb = (
    <Breadcrumb
      items={[
        { label: "Sự cố", href: "/tai-khoan/su-co" },
        { label: "Báo sự cố" },
      ]}
    />
  );

  if (contractsQuery.isPending) {
    return (
      <div className="space-y-5">
        <PageHeader breadcrumb={breadcrumb} title="Báo sự cố" />
        <div aria-hidden className="max-w-3xl space-y-4">
          <SkeletonCard variant="row" />
          <SkeletonCard variant="row" />
          <SkeletonCard variant="row" />
        </div>
      </div>
    );
  }

  if (contractsQuery.isError) {
    return (
      <div className="space-y-5">
        <PageHeader breadcrumb={breadcrumb} title="Báo sự cố" />
        <Alert variant="destructive" title="Không tải được hợp đồng">
          <p>{getApiErrorMessage(contractsQuery.error)}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => {
              void contractsQuery.refetch();
            }}
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Thử lại
          </Button>
        </Alert>
      </div>
    );
  }

  if (contracts.length === 0) {
    return (
      <div className="space-y-5">
        <PageHeader breadcrumb={breadcrumb} title="Báo sự cố" />
        <EmptyState
          icon={<Wrench className="size-6" aria-hidden />}
          title="Bạn cần hợp đồng đang hiệu lực"
          description="Chỉ có thể báo sự cố khi bạn đang thuê phòng với hợp đồng còn hiệu lực. Hãy kiểm tra hợp đồng hoặc liên hệ chủ nhà nếu cần hỗ trợ."
          action={
            <Button
              nativeButton={false}
              render={<Link href="/tai-khoan/hop-dong" />}
              className="gap-1.5"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Xem hợp đồng của tôi
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={breadcrumb}
        title="Báo sự cố"
        description="Mô tả càng rõ và thêm ảnh càng giúp chủ nhà xử lý nhanh hơn."
      />

      <form onSubmit={handleSubmit} noValidate className="max-w-3xl space-y-6">
        {errors.form !== undefined && (
          <Alert variant="destructive" title="Không gửi được yêu cầu">
            {errors.form}
          </Alert>
        )}

        <section className="space-y-2">
          {contracts.length > 1 ? (
            <>
              <label
                htmlFor="maintenance-contract"
                className="text-sm font-medium text-foreground"
              >
                Phòng đang thuê <span className="text-destructive">*</span>
              </label>
              <Select
                id="maintenance-contract"
                value={contractId === null ? "" : String(contractId)}
                onValueChange={(value) => setContractId(Number(value))}
                placeholder="Chọn phòng"
                options={contracts.map((contract) => ({
                  value: String(contract.id),
                  label: `Phòng ${contract.room.roomNumber} — ${contract.room.house.name}`,
                }))}
              />
            </>
          ) : (
            selectedContract !== null && (
              <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-raised p-3.5">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-status-green-bg text-status-green-fg">
                  <ShieldCheck className="size-5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground">
                    Phòng {selectedContract.room.roomNumber} —{" "}
                    {selectedContract.room.house.name}
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <MapPin className="size-3.5 shrink-0" aria-hidden />
                    Hợp đồng đang hiệu lực
                  </p>
                </div>
              </div>
            )
          )}
        </section>

        <div className="space-y-2">
          <label
            htmlFor="maintenance-title"
            className="text-sm font-medium text-foreground"
          >
            Tiêu đề <span className="text-destructive">*</span>
          </label>
          <input
            id="maintenance-title"
            type="text"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);

              if (errors.title !== undefined) {
                setErrors((previous) => ({ ...previous, title: undefined }));
              }
            }}
            maxLength={255}
            aria-invalid={errors.title !== undefined}
            aria-describedby={
              errors.title !== undefined ? "maintenance-title-error" : undefined
            }
            placeholder="Ví dụ: Vòi nước trong nhà tắm bị rỉ"
            className={cn(
              "h-11 w-full rounded-xl border border-border bg-surface-raised px-3.5 text-sm text-foreground shadow-xs outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40",
              errors.title !== undefined &&
                "border-destructive focus-visible:ring-destructive/30",
            )}
          />
          {errors.title !== undefined && (
            <p id="maintenance-title-error" role="alert" className="text-xs text-destructive">
              {errors.title}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="maintenance-description"
            className="text-sm font-medium text-foreground"
          >
            Mô tả chi tiết{" "}
            <span className="font-normal text-muted-foreground">
              (không bắt buộc)
            </span>
          </label>
          <textarea
            id="maintenance-description"
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);

              if (errors.description !== undefined) {
                setErrors((previous) => ({
                  ...previous,
                  description: undefined,
                }));
              }
            }}
            rows={5}
            maxLength={5000}
            aria-invalid={errors.description !== undefined}
            aria-describedby={
              errors.description !== undefined
                ? "maintenance-description-error"
                : undefined
            }
            placeholder="Sự cố xảy ra khi nào, ở đâu, tình trạng hiện tại ra sao…"
            className={cn(
              "w-full resize-y rounded-xl border border-border bg-surface-raised px-3.5 py-3 text-sm text-foreground shadow-xs outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40",
              errors.description !== undefined &&
                "border-destructive focus-visible:ring-destructive/30",
            )}
          />
          <div className="flex items-center justify-between gap-3">
            {errors.description !== undefined ? (
              <p
                id="maintenance-description-error"
                role="alert"
                className="text-xs text-destructive"
              >
                {errors.description}
              </p>
            ) : (
              <span />
            )}
            <span className="text-xs tabular-nums text-muted-foreground">
              {description.length}/5000
            </span>
          </div>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-foreground">
            Mức ưu tiên <span className="text-destructive">*</span>
          </legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PRIORITY_OPTIONS.map((option) => {
              const checked = priority === option.value;
              const id = `maintenance-priority-${option.value}`;

              return (
                <label
                  key={option.value}
                  htmlFor={id}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors",
                    checked
                      ? "border-primary bg-secondary text-foreground"
                      : "border-border bg-surface-raised text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <input
                    id={id}
                    type="radio"
                    name="maintenance-priority"
                    value={option.value}
                    checked={checked}
                    onChange={() => setPriority(option.value)}
                    className="size-4 accent-[var(--color-primary)]"
                  />
                  {option.label}
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="space-y-2">
          <ImageUploadGrid
            id="maintenance-images"
            items={items}
            max={MAX_IMAGES}
            disabled={createMutation.isPending}
            onFiles={(files) => {
              void handleFiles(files);
            }}
            onRemove={handleRemove}
            onRetry={handleRetry}
          />
          {failedCount > 0 && (
            <Alert variant="warning" title="Có ảnh tải lên thất bại">
              Hãy thử lại hoặc xoá các ảnh lỗi trước khi gửi yêu cầu.
            </Alert>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-11"
            nativeButton={false}
            render={<Link href="/tai-khoan/su-co" />}
          >
            Huỷ
          </Button>
          <Button
            type="submit"
            size="lg"
            className="h-11 gap-1.5"
            disabled={
              createMutation.isPending ||
              uploading ||
              failedCount > 0
            }
          >
            {createMutation.isPending || uploading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Send className="size-4" aria-hidden />
            )}
            Gửi yêu cầu
          </Button>
        </div>
      </form>
      {cropDialog}
    </div>
  );
}
