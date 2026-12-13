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
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { getApiErrorMessage } from "@repo/api-client";
import type {
  ListingCategory,
  ListingPackage,
  ListingPackageCatalog,
  ListingSourceHouse,
  ListingSourceRoom,
} from "@repo/types";
import { listingApi, uploadApi } from "@/lib/api-domains";
import { LISTING_CATEGORY_META } from "@/lib/listing-categories";
import { cn } from "@/lib/utils";

const MAX_IMAGES = 12;
const MAX_BYTES = 5 * 1024 * 1024;

type ImageItem = {
  id: string;
  file: File;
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

interface FieldErrors {
  category?: string;
  title?: string;
  description?: string;
  price?: string;
  address?: string;
  provinceName?: string;
  contactName?: string;
  contactPhone?: string;
  media?: string;
  form?: string;
}

export function CreateListingScreen() {
  const [step, setStep] = useState<1 | 2>(1);
  const [category, setCategory] = useState<ListingCategory>("phong_tro");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [depositAmount, setDepositAmount] = useState("");
  const [area, setArea] = useState("");
  const [address, setAddress] = useState("");
  const [provinceName, setProvinceName] = useState("");
  const [districtName, setDistrictName] = useState("");
  const [wardName, setWardName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [sources, setSources] = useState<ListingSourceHouse[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<number | "">("");
  const [selectedHouseId, setSelectedHouseId] = useState<number | undefined>();
  const [images, setImages] = useState<ImageItem[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<{ id: number; slug: string } | null>(null);
  const [catalog, setCatalog] = useState<ListingPackageCatalog | null>(null);
  const [loadingPackages, setLoadingPackages] = useState(false);
  const [buying, setBuying] = useState<number | null>(null);

  const uploading = images.some((image) => image.status === "uploading");
  const uploadFailed = images.some((image) => image.status === "error");

  const mediaIds = useMemo(
    () =>
      images
        .filter((image) => image.status === "done" && image.mediaId !== undefined)
        .map((image) => image.mediaId as number),
    [images],
  );

  useEffect(() => {
    let cancelled = false;

    listingApi
      .listSources()
      .then((result) => {
        if (!cancelled) setSources(result.houses);
      })
      .catch(() => {
        if (!cancelled) setSources([]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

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
    setDistrictName(house.districtName ?? "");
    setWardName(house.wardName ?? "");
    if (house.contactName !== null) setContactName(house.contactName);
    if (house.contactPhone !== null) setContactPhone(house.contactPhone);
  };

  const selectedRoom = useMemo((): ListingSourceRoom | undefined => {
    for (const house of sources) {
      const room = house.rooms.find((item) => item.id === selectedRoomId);
      if (room !== undefined) return room;
    }
    return undefined;
  }, [selectedRoomId, sources]);

  const uploadOne = useCallback(async (item: ImageItem) => {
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
                error: getApiErrorMessage(error),
              }
            : current,
        ),
      );
    }
  }, []);

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (files === null) return;

      const accepted: ImageItem[] = [];
      let skipped = 0;

      for (const file of Array.from(files)) {
        if (images.length + accepted.length >= MAX_IMAGES) break;
        if (!file.type.startsWith("image/")) {
          skipped += 1;
          continue;
        }
        if (file.size > MAX_BYTES) {
          skipped += 1;
          continue;
        }

        accepted.push({
          id: createId(),
          file,
          previewUrl: URL.createObjectURL(file),
          status: "uploading",
        });
      }

      if (skipped > 0) {
        setErrors((previous) => ({
          ...previous,
          media: `${skipped} tệp bị bỏ qua (chỉ nhận ảnh dưới 5MB).`,
        }));
      }

      setImages((previous) => [...previous, ...accepted]);
      for (const item of accepted) {
        void uploadOne(item);
      }
    },
    [images.length, uploadOne],
  );

  const removeImage = (id: string) => {
    setImages((previous) => {
      const target = previous.find((item) => item.id === id);
      if (target !== undefined) URL.revokeObjectURL(target.previewUrl);
      return previous.filter((item) => item.id !== id);
    });
  };

  const validate = (): boolean => {
    const next: FieldErrors = {};

    if (title.trim().length < 10) {
      next.title = "Tiêu đề cần ít nhất 10 ký tự.";
    }
    if (description.trim().length < 20) {
      next.description = "Mô tả cần ít nhất 20 ký tự.";
    }
    if (!/^\d+(\.\d{1,2})?$/.test(price) || Number(price) <= 0) {
      next.price = "Nhập giá thuê hợp lệ.";
    }
    if (depositAmount !== "" && !/^\d+(\.\d{1,2})?$/.test(depositAmount)) {
      next.price = "Tiền cọc không hợp lệ.";
    }
    if (area !== "" && !/^\d+(\.\d{1,2})?$/.test(area)) {
      next.form = "Diện tích không hợp lệ.";
    }
    if (address.trim().length < 3) {
      next.address = "Nhập địa chỉ cụ thể.";
    }
    if (provinceName.trim() === "") {
      next.provinceName = "Nhập tỉnh/thành phố.";
    }
    if (contactName.trim().length < 2) {
      next.contactName = "Nhập tên người liên hệ.";
    }
    if (!/^\+?\d{9,15}$/.test(contactPhone.trim())) {
      next.contactPhone = "Số điện thoại không hợp lệ.";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (uploading || uploadFailed || !validate()) return;

    setSubmitting(true);
    setErrors({});

    try {
      const listing = await listingApi.create({
        category,
        title: title.trim(),
        description: description.trim(),
        price,
        depositAmount: depositAmount === "" ? undefined : depositAmount,
        area: area === "" ? undefined : area,
        address: address.trim(),
        provinceName: provinceName.trim(),
        districtName: districtName.trim() === "" ? undefined : districtName.trim(),
        wardName: wardName.trim() === "" ? undefined : wardName.trim(),
        contactName: contactName.trim(),
        contactPhone: contactPhone.trim(),
        houseId: selectedHouseId,
        roomId: selectedRoomId === "" ? undefined : selectedRoomId,
        mediaIds: mediaIds.length > 0 ? mediaIds : undefined,
      });

      setCreated({ id: listing.id, slug: listing.slug });
      setStep(2);
      setLoadingPackages(true);
      const packageCatalog = await listingApi.packages(category);
      setCatalog(packageCatalog);
    } catch (error) {
      setErrors({ form: getApiErrorMessage(error) });
    } finally {
      setSubmitting(false);
      setLoadingPackages(false);
    }
  };

  const handleBuy = async (pkg: ListingPackage) => {
    if (created === null) return;

    setBuying(pkg.id);
    setErrors({});

    try {
      const result = await listingApi.purchase(
        created.id,
        pkg.id,
        createIdempotencyKey(),
      );

      if (result.paymentUrl !== null) {
        window.location.assign(result.paymentUrl);
        return;
      }

      setErrors({
        form: "Đơn đã tạo nhưng chưa có cổng thanh toán. Vui lòng liên hệ hỗ trợ.",
      });
    } catch (error) {
      setErrors({ form: getApiErrorMessage(error) });
    } finally {
      setBuying(null);
    }
  };

  if (step === 2 && created !== null) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
        <div className="mb-6 flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-status-green-bg text-status-green-fg">
            <Check className="size-4" aria-hidden />
          </span>
          Đã lưu tin nháp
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
            href="/tin-dang"
            className="rounded-lg border border-border px-4 py-2 font-medium text-foreground hover:border-primary/40"
          >
            Để sau
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          Đăng tin cho thuê
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground">
          Điền thông tin phòng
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

        {sources.length > 0 && (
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
                onChange={(event) => setTitle(event.target.value)}
                maxLength={255}
                placeholder="VD: Phòng trọ mới, gần ĐH Bách Khoa, có ban công"
                className="input-base"
              />
            </Field>
            <Field label="Mô tả" error={errors.description}>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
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
                  onChange={(event) => setPrice(event.target.value.replace(/[^\d.]/g, ""))}
                  placeholder="3000000"
                  className="input-base"
                />
              </Field>
              <Field label="Tiền cọc (đ)">
                <input
                  inputMode="numeric"
                  value={depositAmount}
                  onChange={(event) =>
                    setDepositAmount(event.target.value.replace(/[^\d.]/g, ""))
                  }
                  placeholder="Không bắt buộc"
                  className="input-base"
                />
              </Field>
              <Field label="Diện tích (m²)">
                <input
                  inputMode="decimal"
                  value={area}
                  onChange={(event) => setArea(event.target.value.replace(/[^\d.]/g, ""))}
                  placeholder="25"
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
                onChange={(event) => setAddress(event.target.value)}
                placeholder="Số nhà, tên đường, hẻm…"
                className="input-base"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Tỉnh / thành phố" error={errors.provinceName}>
                <input
                  value={provinceName}
                  onChange={(event) => setProvinceName(event.target.value)}
                  placeholder="TP. Hồ Chí Minh"
                  className="input-base"
                />
              </Field>
              <Field label="Quận / huyện">
                <input
                  value={districtName}
                  onChange={(event) => setDistrictName(event.target.value)}
                  placeholder="Quận 10"
                  className="input-base"
                />
              </Field>
              <Field label="Phường / xã">
                <input
                  value={wardName}
                  onChange={(event) => setWardName(event.target.value)}
                  placeholder="Phường 12"
                  className="input-base"
                />
              </Field>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-surface-raised p-5 shadow-card">
          <h2 className="text-sm font-bold text-foreground">Liên hệ</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label="Tên người liên hệ" error={errors.contactName}>
              <input
                value={contactName}
                onChange={(event) => setContactName(event.target.value)}
                className="input-base"
              />
            </Field>
            <Field label="Số điện thoại" error={errors.contactPhone}>
              <input
                inputMode="tel"
                value={contactPhone}
                onChange={(event) =>
                  setContactPhone(event.target.value.replace(/[^\d+]/g, ""))
                }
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
                handleFiles(event.target.files);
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
            href="/tin-dang"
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
            Lưu nháp và chọn gói
            <ArrowRight className="size-4" aria-hidden />
          </button>
        </div>
      </form>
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
