"use client";

import {
  AlertCircle,
  ArrowRight,
  Check,
  Crown,
  ImagePlus,
  Loader2,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { getApiErrorMessage } from "@repo/api-client";
import { useImageCrop } from "@repo/ui";
import { createListingFormSchema } from "@repo/contracts";
import type { CreateListingFormValues } from "@repo/contracts";
import type {
  ListingCategory,
  ListingPackage,
  ListingPackageCatalog,
  ListingSourceHouse,
  ListingSourceRoom,
  RegionCatalog,
} from "@repo/types";
import { Select } from "@/components/ui/select";
import { useSession } from "@/hooks/use-session";
import { listingApi, publicApi, uploadApi } from "@/lib/api-domains";
import { loginHref } from "@/lib/auth-redirect";
import { getActionErrorMessage } from "@/lib/errors";
import { LISTING_CATEGORY_META } from "@/lib/listing-categories";
import { saveListingOrder } from "@/lib/listing-order-storage";
import { cn } from "@/lib/utils";

const MAX_IMAGES = 12;
const MAX_BYTES = 5 * 1024 * 1024;

type ImageItem = {
  id: string;
  file: File | null;
  previewUrl: string;
  status: "uploading" | "done" | "error";
  mediaId?: number;
  error?: string;
};

const createId = (): string =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;

const createIdempotencyKey = (): string => {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (typeof uuid === "string" && uuid.length > 0) {
    return uuid.replace(/-/g, "").slice(0, 64);
  }

  let key = "";
  while (key.length < 32) {
    key += Math.random().toString(36).slice(2);
  }

  return key.slice(0, 64);
};

const formatVnd = (value: string): string =>
  `${Math.round(Number(value)).toLocaleString("vi-VN")} đ`;

const toInputNumber = (value: string | null): string => {
  if (value === null) return "";
  const numeric = Number(value);
  return Number.isFinite(numeric) ? String(numeric) : "";
};

interface FieldErrors {
  category?: string;
  title?: string;
  description?: string;
  price?: string;
  depositAmount?: string;
  area?: string;
  address?: string;
  provinceName?: string;
  wardName?: string;
  contactName?: string;
  contactPhone?: string;
  media?: string;
  form?: string;
}

const ISSUE_FIELD_MAP: Record<string, keyof FieldErrors> = {
  category: "category",
  title: "title",
  description: "description",
  price: "price",
  depositAmount: "depositAmount",
  area: "area",
  address: "address",
  provinceName: "provinceName",
  wardName: "wardName",
  contactName: "contactName",
  contactPhone: "contactPhone",
  mediaIds: "media",
  houseId: "form",
  roomId: "form",
};

const LIVE_FIELD_SCHEMAS = {
  title: createListingFormSchema.shape.title,
  description: createListingFormSchema.shape.description,
  price: createListingFormSchema.shape.price,
  depositAmount: createListingFormSchema.shape.depositAmount,
  area: createListingFormSchema.shape.area,
  address: createListingFormSchema.shape.address,
  provinceName: createListingFormSchema.shape.provinceName,
  wardName: createListingFormSchema.shape.wardName,
  contactName: createListingFormSchema.shape.contactName,
  contactPhone: createListingFormSchema.shape.contactPhone,
} as const;

type LiveField = keyof typeof LIVE_FIELD_SCHEMAS;

const OPTIONAL_LIVE_FIELDS: ReadonlySet<LiveField> = new Set([
  "depositAmount",
  "wardName",
]);

export function CreateListingScreen({
  initialListingId,
  initialStep = 1,
}: {
  initialListingId?: number;
  initialStep?: 1 | 2;
}) {
  const router = useRouter();
  const { status } = useSession();
  const { crop: cropImage, dialog: cropDialog } = useImageCrop();
  const editingId = initialListingId ?? null;
  const [step, setStep] = useState<1 | 2>(initialStep);
  const [category, setCategory] = useState<ListingCategory>("phong_tro");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [depositAmount, setDepositAmount] = useState("");
  const [area, setArea] = useState("");
  const [address, setAddress] = useState("");
  const [provinceName, setProvinceName] = useState("");
  const [wardName, setWardName] = useState("");
  const [regions, setRegions] = useState<RegionCatalog>({ provinces: [] });
  const [regionsError, setRegionsError] = useState<string | null>(null);
  const [regionsReloadKey, setRegionsReloadKey] = useState(0);
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [sources, setSources] = useState<ListingSourceHouse[]>([]);
  const [sourcesError, setSourcesError] = useState<string | null>(null);
  const [sourcesReloadKey, setSourcesReloadKey] = useState(0);
  const [selectedRoomId, setSelectedRoomId] = useState<number | "">("");
  const [selectedHouseId, setSelectedHouseId] = useState<number | undefined>();
  const [images, setImages] = useState<ImageItem[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<Partial<Record<LiveField, boolean>>>(
    {},
  );
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<{ id: number; slug: string } | null>(
    initialStep === 2 && editingId !== null
      ? { id: editingId, slug: "" }
      : null,
  );
  const [catalog, setCatalog] = useState<ListingPackageCatalog | null>(null);
  const [loadingPackages, setLoadingPackages] = useState(initialStep === 2);
  const [packagesError, setPackagesError] = useState<string | null>(null);
  const [buying, setBuying] = useState<number | null>(null);
  const [loadingDraft, setLoadingDraft] = useState(
    initialStep === 1 && editingId !== null,
  );
  const [draftError, setDraftError] = useState<string | null>(null);
  const [resubmitWithPaidOrder, setResubmitWithPaidOrder] = useState(false);
  const [draftReloadKey, setDraftReloadKey] = useState(0);
  const [packagesReloadKey, setPackagesReloadKey] = useState(0);

  const uploading = images.some((image) => image.status === "uploading");
  const uploadFailed = images.some((image) => image.status === "error");

  const mediaIds = useMemo(
    () =>
      images
        .filter((image) => image.status === "done" && image.mediaId !== undefined)
        .map((image) => image.mediaId as number),
    [images],
  );

  const setFieldError = (field: LiveField, message?: string) => {
    setErrors((previous) => {
      const next = { ...previous };
      if (message === undefined) delete next[field];
      else next[field] = message;
      return next;
    });
  };

  const validateLive = (field: LiveField, value: string) => {
    const input =
      value === "" && OPTIONAL_LIVE_FIELDS.has(field) ? undefined : value;
    const parsed = LIVE_FIELD_SCHEMAS[field].safeParse(input);

    setFieldError(
      field,
      parsed.success
        ? undefined
        : (parsed.error.issues[0]?.message ?? "Giá trị không hợp lệ."),
    );
  };

  const handleFieldChange = (
    field: LiveField,
    value: string,
    setValue: (next: string) => void,
  ) => {
    setValue(value);

    if (touched[field] === true || errors[field] !== undefined) {
      validateLive(field, value);
    }
  };

  const handleFieldBlur = (field: LiveField, value: string) => {
    setTouched((previous) =>
      previous[field] === true ? previous : { ...previous, [field]: true },
    );
    validateLive(field, value);
  };

  useEffect(() => {
    if (status === "guest") {
      router.replace(loginHref("/dang-tin"));
    }
  }, [status, router]);

  useEffect(() => {
    if (status !== "authenticated") return;

    let cancelled = false;
    setSourcesError(null);

    listingApi
      .listSources()
      .then((result) => {
        if (!cancelled) setSources(result.houses);
      })
      .catch((error) => {
        if (!cancelled) {
          setSources([]);
          setSourcesError(
            getActionErrorMessage(
              error,
              "Không tải được danh sách phòng của bạn",
              "danh sách nhà và phòng",
            ),
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [status, sourcesReloadKey]);

  useEffect(() => {
    if (status !== "guest") return;

    const next =
      editingId === null ? "/dang-tin" : `/dang-tin?listingId=${editingId}`;

    router.replace(loginHref(next));
  }, [status, editingId, router]);

  useEffect(() => {
    if (initialStep !== 1 || editingId !== null) return;

    setStep(1);
    setCreated(null);
    setCategory("phong_tro");
    setTitle("");
    setDescription("");
    setPrice("");
    setDepositAmount("");
    setArea("");
    setAddress("");
    setProvinceName("");
    setWardName("");
    setContactName("");
    setContactPhone("");
    setSelectedHouseId(undefined);
    setSelectedRoomId("");
    setErrors({});
    setTouched({});
    setDraftError(null);
    setImages((previous) => {
      for (const image of previous) {
        if (image.file !== null) URL.revokeObjectURL(image.previewUrl);
      }
      return [];
    });
  }, [initialStep, editingId]);

  useEffect(() => {
    if (
      editingId === null ||
      status !== "authenticated" ||
      initialStep === 2
    ) {
      return;
    }

    let cancelled = false;
    setStep(1);
    setCreated(null);
    setDraftError(null);
    setResubmitWithPaidOrder(false);
    setLoadingDraft(true);

    listingApi
      .getOwn(editingId)
      .then((detail) => {
        if (cancelled) return;

        setResubmitWithPaidOrder(
          detail.status === "rejected" &&
            detail.packageId !== null &&
            detail.orders.some(
              (order) =>
                order.status === "success" &&
                order.packageId === detail.packageId &&
                order.tier === detail.tier,
            ),
        );
        setCategory(detail.category);
        setTitle(detail.title);
        setDescription(detail.description);
        setPrice(toInputNumber(detail.price));
        setDepositAmount(toInputNumber(detail.depositAmount));
        setArea(toInputNumber(detail.area));
        setAddress(detail.address);
        setProvinceName(detail.provinceName);
        setWardName(detail.wardName ?? "");
        setContactName(detail.contactName);
        setContactPhone(detail.contactPhone);
        setSelectedHouseId(detail.houseId ?? undefined);
        setSelectedRoomId(detail.roomId ?? "");
        setImages(
          detail.images
            .filter((image) => image.url !== null)
            .map((image) => ({
              id: `saved-${image.id}`,
              file: null,
              previewUrl: image.url as string,
              status: "done" as const,
              mediaId: image.mediaId,
            })),
        );
      })
      .catch((error) => {
        if (!cancelled) {
          setDraftError(
            getApiErrorMessage(
              error,
              "Không tải được tin đăng cần chỉnh sửa. Vui lòng thử lại.",
            ),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDraft(false);
      });

    return () => {
      cancelled = true;
    };
  }, [editingId, initialStep, status, draftReloadKey]);

  useEffect(() => {
    if (step !== 2 || catalog !== null) return;

    let cancelled = false;
    setLoadingPackages(true);
    setPackagesError(null);

    listingApi
      .packages()
      .then((result) => {
        if (!cancelled) setCatalog(result);
      })
      .catch((error) => {
        if (!cancelled) {
          setPackagesError(
            getActionErrorMessage(
              error,
              "Không tải được bảng giá gói tin",
              "bảng giá",
            ),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPackages(false);
      });

    return () => {
      cancelled = true;
    };
  }, [step, catalog, packagesReloadKey]);

  useEffect(() => {
    let cancelled = false;
    setRegionsError(null);

    publicApi
      .listRegions()
      .then((catalog) => {
        if (!cancelled) setRegions(catalog);
      })
      .catch((error) => {
        if (!cancelled) {
          setRegions({ provinces: [] });
          setRegionsError(
            getActionErrorMessage(
              error,
              "Không tải được danh mục địa bàn",
              "danh mục tỉnh/thành và phường/xã",
            ),
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [regionsReloadKey]);

  const handleSelectProvince = (value: string) => {
    setProvinceName(value);
    setWardName("");
    handleFieldBlur("provinceName", value);
    validateLive("wardName", "");
  };

  const selectedProvince = useMemo(
    () =>
      regions.provinces.find((province) => province.name === provinceName) ??
      null,
    [provinceName, regions],
  );

  const provinceOptions = useMemo(
    () =>
      regions.provinces.map((province) => ({
        value: province.name,
        label: province.name,
      })),
    [regions],
  );

  const wardOptions = useMemo(
    () =>
      selectedProvince?.wards.map((ward) => ({
        value: ward.name,
        label: ward.name,
      })) ?? [],
    [selectedProvince],
  );

  const handleSelectRoom = (value: string) => {
    if (value === "") {
      setSelectedRoomId("");
      setSelectedHouseId(undefined);
      return;
    }

    const roomId = Number(value);
    const house = sources.find((item) =>
      item.rooms.some((room) => room.id === roomId),
    );
    const room = house?.rooms.find((item) => item.id === roomId);

    if (house === undefined || room === undefined) return;

    setSelectedRoomId(room.id);
    setSelectedHouseId(house.id);
    setCategory(room.propertyType as ListingCategory);
    setPrice(room.priceRoom);
    setDepositAmount(room.depositAmount);
    setArea(room.area ?? "");
    setAddress(house.address);
    setProvinceName(house.provinceName);
    setWardName(house.wardName ?? "");
    if (house.contactName !== null) setContactName(house.contactName);
    if (house.contactPhone !== null) setContactPhone(house.contactPhone);

    validateLive("price", room.priceRoom);
    validateLive("depositAmount", room.depositAmount);
    validateLive("area", room.area ?? "");
    validateLive("address", house.address);
    validateLive("provinceName", house.provinceName);
    validateLive("wardName", house.wardName ?? "");
    if (house.contactName !== null) validateLive("contactName", house.contactName);
    if (house.contactPhone !== null)
      validateLive("contactPhone", house.contactPhone);
  };

  const selectedRoom = useMemo((): ListingSourceRoom | undefined => {
    for (const house of sources) {
      const room = house.rooms.find((item) => item.id === selectedRoomId);
      if (room !== undefined) return room;
    }
    return undefined;
  }, [selectedRoomId, sources]);

  const uploadOne = useCallback(async (item: ImageItem) => {
    if (item.file === null) return;

    try {
      const result = await uploadApi.upload("listing", item.file);
      setImages((previous) =>
        previous.map((current) =>
          current.id === item.id
            ? { ...current, status: "done", mediaId: result.mediaId }
            : current,
        ),
      );
    } catch (error) {
      setImages((previous) =>
        previous.map((current) =>
          current.id === item.id
            ? {
                ...current,
                status: "error",
                error: getActionErrorMessage(
                  error,
                  "Không tải được ảnh",
                  "tệp ảnh",
                ),
              }
            : current,
        ),
      );
    }
  }, []);

  const handleFiles = useCallback(
    async (files: FileList | null) => {
      if (files === null) return;

      const candidates: File[] = [];
      let skipped = 0;

      for (const file of Array.from(files)) {
        if (images.length + candidates.length >= MAX_IMAGES) break;
        if (!file.type.startsWith("image/")) {
          skipped += 1;
          continue;
        }
        if (file.size > MAX_BYTES) {
          skipped += 1;
          continue;
        }
        candidates.push(file);
      }

      const accepted: ImageItem[] = [];
      for (const file of candidates) {
        const cropped = await cropImage(file, "listing");
        if (cropped === null) break;
        accepted.push({
          id: createId(),
          file: cropped,
          previewUrl: URL.createObjectURL(cropped),
          status: "uploading",
        });
      }

      if (skipped > 0) {
        setErrors((previous) => ({
          ...previous,
          media: `${skipped} tệp bị bỏ qua (chỉ nhận ảnh dưới 5MB).`,
        }));
      }

      if (accepted.length === 0) {
        return;
      }

      setImages((previous) => [...previous, ...accepted]);
      for (const item of accepted) {
        void uploadOne(item);
      }
    },
    [cropImage, images.length, uploadOne],
  );

  const removeImage = (id: string) => {
    setImages((previous) => {
      const target = previous.find((item) => item.id === id);
      if (target !== undefined) URL.revokeObjectURL(target.previewUrl);
      return previous.filter((item) => item.id !== id);
    });
  };

  const validate = (): CreateListingFormValues | null => {
    const parsed = createListingFormSchema.safeParse({
      category,
      title,
      description,
      price,
      depositAmount: depositAmount === "" ? undefined : depositAmount,
      area,
      address,
      provinceName,
      wardName: wardName.trim() === "" ? undefined : wardName,
      contactName,
      contactPhone,
      houseId: selectedHouseId,
      roomId: selectedRoomId === "" ? undefined : selectedRoomId,
      mediaIds:
        mediaIds.length > 0 || editingId !== null ? mediaIds : undefined,
    });

    if (parsed.success) {
      setErrors({});
      return parsed.data;
    }

    const next: FieldErrors = {};

    for (const issue of parsed.error.issues) {
      const field = ISSUE_FIELD_MAP[String(issue.path[0])];

      if (field !== undefined && next[field] === undefined) {
        next[field] = issue.message;
      }
    }

    if (Object.keys(next).length === 0) {
      next.form = parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.";
    }

    setErrors(next);
    return null;
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (status !== "authenticated") {
      router.replace(loginHref("/dang-tin"));
      return;
    }

    if (uploading || uploadFailed) return;

    const values = validate();

    if (values === null) return;

    setSubmitting(true);
    setErrors({});

    try {
      const listing =
        editingId === null
          ? await listingApi.create(values)
          : await listingApi.update(editingId, values);

      const canResubmitWithPaidOrder =
        editingId !== null &&
        listing.status === "rejected" &&
        listing.packageId !== null &&
        listing.orders.some(
          (order) =>
            order.status === "success" &&
            order.packageId === listing.packageId &&
            order.tier === listing.tier,
        );

      if (canResubmitWithPaidOrder) {
        await listingApi.submit(listing.id);
        router.push("/tai-khoan/tin-dang");
        router.refresh();
        return;
      }

      setCreated({ id: listing.id, slug: listing.slug });
      setStep(2);
      setLoadingPackages(true);
      router.replace(`/dang-tin?listingId=${listing.id}&step=package`);
    } catch (error) {
      setErrors({
        form: getActionErrorMessage(
          error,
          "Không thể lưu tin đăng",
          "tin đăng",
        ),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleBuy = async (pkg: ListingPackage) => {
    if (created === null) return;

    if (status !== "authenticated") {
      router.replace(loginHref("/dang-tin"));
      return;
    }

    setBuying(pkg.id);
    setErrors({});

    try {
      const idempotencyKey = createIdempotencyKey();
      saveListingOrder(created.id, {
        packageId: pkg.id,
        idempotencyKey,
        type: "new",
      });

      const result = await listingApi.purchase(
        created.id,
        pkg.id,
        idempotencyKey,
      );

      if (result.paymentUrl !== null) {
        window.location.assign(result.paymentUrl);
        return;
      }

      setErrors({
        form: "Đơn đã tạo nhưng chưa có cổng thanh toán. Vui lòng liên hệ hỗ trợ.",
      });
    } catch (error) {
      setErrors({
        form: getActionErrorMessage(
          error,
          "Không thể tạo đơn thanh toán gói tin",
          "tin đăng hoặc gói tin",
        ),
      });
    } finally {
      setBuying(null);
    }
  };

  if (status !== "authenticated") {
    return (
      <div className="mx-auto flex min-h-[60vh] w-full max-w-4xl items-center justify-center px-4 py-10 sm:px-6">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {status === "guest"
            ? "Đang chuyển đến trang đăng nhập…"
            : "Đang kiểm tra đăng nhập…"}
        </p>
      </div>
    );
  }

  if (loadingDraft) {
    return (
      <div className="mx-auto flex min-h-[60vh] w-full max-w-4xl items-center justify-center px-4 py-10 sm:px-6">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Đang tải tin nháp…
        </p>
      </div>
    );
  }

  if (step === 2 && created !== null) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
        <div className="mb-6 flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-status-green-bg text-status-green-fg">
            <Check className="size-4" aria-hidden />
          </span>
          Đã lưu tin
          <span aria-hidden>→</span>
          <span className="text-foreground">Chọn gói đăng tin</span>
        </div>

        <h1 className="text-2xl font-extrabold text-foreground sm:text-3xl">
          Chọn gói để đăng tin
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Tin chỉ hiển thị sau khi thanh toán thành công. Tin VIP được tự động
          duyệt; tin thường chờ kiểm duyệt.
        </p>

        {errors.form !== undefined && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {errors.form}
          </div>
        )}

        {loadingPackages && (
          <div className="mt-8 flex items-center justify-center gap-2 rounded-xl border border-border bg-surface-raised p-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Đang tải bảng giá…
          </div>
        )}

        {!loadingPackages && catalog === null && (
          <div className="mt-8 flex flex-col items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">
            <p className="flex items-center gap-2 font-semibold">
              <AlertCircle className="size-4 shrink-0" aria-hidden />
              Không tải được bảng giá gói tin
            </p>
            <p className="text-muted-foreground">
              {packagesError ??
                "Không tải được bảng giá gói tin. Vui lòng thử lại."}
            </p>
            <button
              type="button"
              onClick={() => {
                setPackagesError(null);
                setPackagesReloadKey((key) => key + 1);
              }}
              className="rounded-lg border border-border px-4 py-2 font-medium text-foreground hover:border-primary/40"
            >
              Thử lại
            </button>
          </div>
        )}

        {!loadingPackages && catalog !== null && (
          <>
            <p className="mt-4 text-xs text-muted-foreground">
              Giá chưa gồm VAT {catalog.vatPercent}%.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {catalog.packages.map((pkg) => (
                <article
                  key={pkg.id}
                  className={cn(
                    "flex flex-col rounded-2xl border bg-surface-raised p-5",
                    pkg.isVip
                      ? "border-2 border-amber-300 shadow-pop"
                      : "border-border shadow-card",
                  )}
                >
                  <div className="flex items-center gap-2">
                    {pkg.isVip ? (
                      <Crown className="size-5 text-amber-600" aria-hidden />
                    ) : (
                      <Sparkles className="size-5 text-primary" aria-hidden />
                    )}
                    <h2 className="text-base font-bold text-foreground">
                      {pkg.name}
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {pkg.durationDays} ngày ·{" "}
                    {pkg.isVip ? "Tự động duyệt" : "Chờ kiểm duyệt"}
                  </p>
                  <p className="mt-4 text-2xl font-extrabold text-foreground">
                    {formatVnd(pkg.price)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    + {catalog.vatPercent}% VAT
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleBuy(pkg)}
                    disabled={buying !== null}
                    className={cn(
                      "mt-5 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60",
                      pkg.isVip
                        ? "bg-amber-400 text-amber-950 hover:bg-amber-300"
                        : "bg-primary text-primary-foreground hover:bg-primary-hover",
                    )}
                  >
                    {buying === pkg.id ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                    ) : null}
                    Thanh toán qua VNPay
                  </button>
                </article>
              ))}
            </div>
          </>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-sm">
          <p className="text-muted-foreground">
            Tin nháp được lưu tại{" "}
            <Link href="/tai-khoan/tin-dang" className="font-medium text-primary hover:underline">
              Tin của tôi
            </Link>
            .
          </p>
          <Link
            href="/tai-khoan/tin-dang"
            className="rounded-lg border border-border px-4 py-2 font-medium text-foreground hover:border-primary/40"
          >
            Để sau
          </Link>
        </div>
      </div>
    );
  }

  if (editingId !== null && draftError !== null) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
        <div className="flex flex-col items-start gap-4 rounded-2xl border border-destructive/30 bg-destructive/5 p-6">
          <p className="flex items-center gap-2 font-semibold text-destructive">
            <AlertCircle className="size-5" aria-hidden />
            Không tải được tin cần chỉnh sửa
          </p>
          <p className="text-sm text-muted-foreground">{draftError}</p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setDraftError(null);
                setDraftReloadKey((key) => key + 1);
              }}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Thử lại
            </button>
            <Link
              href="/tai-khoan/tin-dang"
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:border-primary/40"
            >
              Về Tin của tôi
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          {editingId === null ? "Đăng tin cho thuê" : "Chỉnh sửa tin đăng"}
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground">
          {editingId === null ? "Điền thông tin phòng" : "Cập nhật thông tin tin"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Thông tin càng rõ ràng, người thuê càng dễ liên hệ. Bạn có thể lưu nháp
          trước khi thanh toán.
        </p>
      </header>

      {errors.form !== undefined && (
        <div className="mt-5 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {errors.form}
        </div>
      )}

      <form onSubmit={handleCreate} className="mt-6 space-y-5">
        <section className="rounded-2xl border border-border bg-surface-raised p-5 shadow-card">
          <h2 className="text-sm font-bold text-foreground">Loại hình</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {LISTING_CATEGORY_META.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setCategory(item.value)}
                className={cn(
                  "rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors",
                  category === item.value
                    ? "border-primary bg-secondary text-secondary-foreground"
                    : "border-border bg-background text-foreground hover:border-primary/40",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </section>

        {editingId === null && sourcesError !== null && (
          <section className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm shadow-card">
            <p className="flex items-start gap-2 font-semibold text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              Không tải được danh sách phòng của bạn
            </p>
            <p className="mt-2 text-muted-foreground">
              {sourcesError} Phần gắn phòng là tuỳ chọn; bạn vẫn có thể đăng tin
              tự do.
            </p>
            <button
              type="button"
              onClick={() => setSourcesReloadKey((key) => key + 1)}
              className="mt-3 rounded-lg border border-border px-4 py-2 font-medium text-foreground hover:border-primary/40"
            >
              Thử lại
            </button>
          </section>
        )}

        {editingId === null && sources.length > 0 && (
          <section className="rounded-2xl border border-border bg-surface-raised p-5 shadow-card">
            <h2 className="text-sm font-bold text-foreground">Gắn với phòng</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Chọn phòng trong nhà của bạn để khách đặt lịch xem và đặt cọc trực
              tiếp. Bỏ trống nếu đây là tin đăng tự do.
            </p>
            <div className="mt-3">
              <Field label="Phòng cho thuê">
                <select
                  value={selectedRoomId}
                  onChange={(event) => handleSelectRoom(event.target.value)}
                  className="input-base"
                >
                  <option value="">Không gắn phòng (tin tự do)</option>
                  {sources.map((house) => (
                    <optgroup key={house.id} label={house.name}>
                      {house.rooms.map((room) => (
                        <option key={room.id} value={room.id}>
                          Phòng {room.roomNumber}
                          {room.floor === null ? "" : ` · Tầng ${room.floor}`} ·{" "}
                          {formatVnd(room.priceRoom)}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </Field>
            </div>
            {selectedRoom !== undefined && (
              <p className="mt-2 text-xs text-muted-foreground">
                Đã điền sẵn giá, cọc, diện tích và địa chỉ từ phòng. Bạn có thể
                chỉnh lại bên dưới.
              </p>
            )}
          </section>
        )}

        <section className="rounded-2xl border border-border bg-surface-raised p-5 shadow-card">
          <h2 className="text-sm font-bold text-foreground">Thông tin cơ bản</h2>
          <div className="mt-3 space-y-4">
            <Field label="Tiêu đề" error={errors.title}>
              <input
                value={title}
                onChange={(event) =>
                  handleFieldChange("title", event.target.value, setTitle)
                }
                onBlur={() => handleFieldBlur("title", title)}
                maxLength={255}
                placeholder="VD: Phòng trọ mới, gần ĐH Bách Khoa, có ban công"
                className="input-base"
              />
            </Field>
            <Field label="Mô tả" error={errors.description}>
              <textarea
                value={description}
                onChange={(event) =>
                  handleFieldChange(
                    "description",
                    event.target.value,
                    setDescription,
                  )
                }
                onBlur={() => handleFieldBlur("description", description)}
                rows={6}
                maxLength={20000}
                placeholder="Mô tả diện tích, nội thất, giờ giấc, chi phí điện nước…"
                className="input-base resize-y"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Giá thuê (đ/tháng)" error={errors.price}>
                <input
                  inputMode="numeric"
                  value={price}
                  onChange={(event) =>
                    handleFieldChange(
                      "price",
                      event.target.value.replace(/[^\d.]/g, ""),
                      setPrice,
                    )
                  }
                  onBlur={() => handleFieldBlur("price", price)}
                  placeholder="VD: 3000000"
                  className="input-base"
                />
              </Field>
              <Field label="Tiền cọc (đ)" error={errors.depositAmount}>
                <input
                  inputMode="numeric"
                  value={depositAmount}
                  onChange={(event) =>
                    handleFieldChange(
                      "depositAmount",
                      event.target.value.replace(/[^\d.]/g, ""),
                      setDepositAmount,
                    )
                  }
                  onBlur={() => handleFieldBlur("depositAmount", depositAmount)}
                  placeholder="Không bắt buộc"
                  className="input-base"
                />
              </Field>
              <Field label="Diện tích (m²)" error={errors.area}>
                <input
                  inputMode="decimal"
                  value={area}
                  onChange={(event) =>
                    handleFieldChange(
                      "area",
                      event.target.value.replace(/[^\d.]/g, ""),
                      setArea,
                    )
                  }
                  onBlur={() => handleFieldBlur("area", area)}
                  placeholder="VD: 25"
                  className="input-base"
                />
              </Field>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-surface-raised p-5 shadow-card">
          <h2 className="text-sm font-bold text-foreground">Địa chỉ</h2>
          <div className="mt-3 space-y-4">
            <Field label="Địa chỉ cụ thể" error={errors.address}>
              <input
                value={address}
                onChange={(event) =>
                  handleFieldChange("address", event.target.value, setAddress)
                }
                onBlur={() => handleFieldBlur("address", address)}
                placeholder="Số nhà, tên đường, hẻm…"
                className="input-base"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label
                  htmlFor="listing-province"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Tỉnh / thành phố
                </label>
                <div className="mt-1">
                  <Select
                    id="listing-province"
                    value={provinceName}
                    onValueChange={handleSelectProvince}
                    disabled={regions.provinces.length === 0}
                    placeholder={
                      regionsError !== null
                        ? "Không tải được danh mục địa bàn"
                        : regions.provinces.length === 0
                          ? "Đang tải danh mục địa bàn…"
                          : "Chọn tỉnh / thành phố"
                    }
                    options={provinceOptions}
                    size="lg"
                    aria-invalid={errors.provinceName !== undefined}
                    className="rounded-xl bg-background"
                  />
                </div>
                {regionsError !== null && (
                  <div className="mt-2 flex items-start justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive">
                    <span>{regionsError}</span>
                    <button
                      type="button"
                      onClick={() => setRegionsReloadKey((key) => key + 1)}
                      className="shrink-0 font-semibold underline underline-offset-2"
                    >
                      Thử lại
                    </button>
                  </div>
                )}
                {errors.provinceName !== undefined && (
                  <p className="mt-1 text-xs text-destructive">
                    {errors.provinceName}
                  </p>
                )}
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="listing-ward"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Phường / xã
                </label>
                <div className="mt-1">
                  <Select
                    id="listing-ward"
                    value={wardName}
                    onValueChange={(value) => {
                      setWardName(value);
                      handleFieldBlur("wardName", value);
                    }}
                    disabled={selectedProvince === null}
                    placeholder={
                      selectedProvince === null
                        ? "Chọn tỉnh / thành phố trước"
                        : "Chọn phường / xã"
                    }
                    options={wardOptions}
                    size="lg"
                    aria-invalid={errors.wardName !== undefined}
                    className="rounded-xl bg-background"
                  />
                </div>
                {errors.wardName !== undefined && (
                  <p className="mt-1 text-xs text-destructive">
                    {errors.wardName}
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-surface-raised p-5 shadow-card">
          <h2 className="text-sm font-bold text-foreground">Liên hệ</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label="Tên người liên hệ" error={errors.contactName}>
              <input
                value={contactName}
                onChange={(event) =>
                  handleFieldChange(
                    "contactName",
                    event.target.value,
                    setContactName,
                  )
                }
                onBlur={() => handleFieldBlur("contactName", contactName)}
                className="input-base"
              />
            </Field>
            <Field label="Số điện thoại" error={errors.contactPhone}>
              <input
                inputMode="tel"
                value={contactPhone}
                onChange={(event) =>
                  handleFieldChange(
                    "contactPhone",
                    event.target.value.replace(/[^\d+]/g, ""),
                    setContactPhone,
                  )
                }
                onBlur={() => handleFieldBlur("contactPhone", contactPhone)}
                placeholder="0901234567"
                className="input-base"
              />
            </Field>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-surface-raised p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-foreground">
              Ảnh ({images.length}/{MAX_IMAGES})
            </h2>
            <span className="text-xs text-muted-foreground">Tối đa 5MB/ảnh</span>
          </div>

          <label className="mt-3 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-background px-4 py-8 text-center transition-colors hover:border-primary/50">
            <UploadCloud className="size-6 text-muted-foreground" aria-hidden />
            <span className="text-sm font-medium text-foreground">
              Chọn ảnh để tải lên
            </span>
            <span className="text-xs text-muted-foreground">
              Ảnh đầu tiên sẽ là ảnh đại diện
            </span>
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(event) => {
                void handleFiles(event.target.files);
                event.target.value = "";
              }}
            />
          </label>

          {images.length > 0 && (
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {images.map((image) => (
                <div
                  key={image.id}
                  className="relative aspect-square overflow-hidden rounded-lg border border-border bg-muted"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={image.previewUrl}
                    alt="Ảnh tải lên"
                    className="size-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeImage(image.id)}
                    className="absolute right-1 top-1 inline-flex size-6 items-center justify-center rounded-full bg-black/60 text-white"
                    aria-label="Xóa ảnh"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                  {image.status === "uploading" && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white">
                      <Loader2 className="size-5 animate-spin" aria-hidden />
                    </span>
                  )}
                  {image.status === "error" && (
                    <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-destructive/80 p-1 text-center text-[10px] text-white">
                      <AlertCircle className="size-4" aria-hidden />
                      Lỗi tải
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {errors.media !== undefined && (
            <p className="mt-2 text-xs text-destructive">{errors.media}</p>
          )}
          {uploadFailed && (
            <p className="mt-2 text-xs text-destructive">
              Có ảnh tải lên thất bại. Hãy xóa ảnh lỗi và thử lại.
            </p>
          )}
        </section>

        <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href="/tai-khoan/tin-dang"
            className="text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            Hủy
          </Link>
          <button
            type="submit"
            disabled={submitting || uploading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <ImagePlus className="size-4" aria-hidden />
            )}
            {editingId === null
              ? "Lưu nháp và chọn gói"
              : resubmitWithPaidOrder
                ? "Lưu và gửi duyệt lại"
                : "Lưu thay đổi và chọn gói"}
            <ArrowRight className="size-4" aria-hidden />
          </button>
        </div>
      </form>
      {cropDialog}
    </div>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="mt-1">{children}</div>
      {error !== undefined && (
        <span className="mt-1 block text-xs text-destructive">{error}</span>
      )}
    </label>
  );
}
