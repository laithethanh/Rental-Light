import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, Crown, Info, Sparkles } from "lucide-react";
import { getListingPackages } from "@/lib/listing-data";
import { getCategoryIcon } from "@/lib/listing-category-icons";
import { LISTING_CATEGORY_META } from "@/lib/listing-categories";
import { cn } from "@/lib/utils";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  title: "Bảng giá đăng tin cho thuê | NhaTro",
  description:
    "Bảng giá đăng tin phòng trọ, căn hộ, nhà nguyên căn. Mỗi loại tin có màu nhận diện riêng, gói tin thường và tin VIP, thời hạn linh hoạt, đã bao gồm VAT.",
  alternates: { canonical: `${SITE_URL}/bang-gia` },
};

const formatVnd = (value: number): string =>
  `${Math.round(value).toLocaleString("vi-VN")} đ`;

export default async function PricingPage() {
  let catalog: Awaited<ReturnType<typeof getListingPackages>> | null = null;
  let failed = false;

  try {
    catalog = await getListingPackages();
  } catch {
    failed = true;
  }

  const vatPercent = Number(catalog?.vatPercent ?? "8");
  const packages = catalog?.packages ?? [];
  const normalPackages = packages.filter(
    (item) => item.tier === "normal" && item.category === null,
  );
  const vipPackages = packages.filter((item) => item.tier === "vip");

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
      <header className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          Bảng giá minh bạch
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
          Đăng tin chỉ từ vài chục nghìn
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          Chọn loại hình phù hợp, mỗi loại tin có màu nhận diện riêng trên trang
          tìm phòng. Tin VIP được ưu tiên hiển thị và tự động duyệt; tin thường
          được kiểm duyệt trước khi đăng.
        </p>
      </header>

      {failed && (
        <div className="mx-auto mt-8 max-w-xl rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-center text-sm text-destructive">
          Không tải được bảng giá. Vui lòng thử lại sau.
        </div>
      )}

      <section aria-labelledby="category-pricing-title" className="mt-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              6 loại hình đăng tin
            </p>
            <h2
              id="category-pricing-title"
              className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl"
            >
              Mỗi loại tin một màu riêng
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Giá đăng tin áp dụng chung cho cả 6 loại hình. Loại hình chỉ quyết
              định màu nhận diện để tin đăng dễ nhận biết trên trang tìm phòng.
            </p>
          </div>
          <Link
            href="/dang-tin"
            className="inline-flex items-center justify-center rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary"
          >
            Chọn loại tin
          </Link>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {LISTING_CATEGORY_META.map((category) => {
            const Icon = getCategoryIcon(category.value);

            return (
              <article
                key={category.value}
                className={cn(
                  "group relative overflow-hidden rounded-2xl border bg-surface-raised p-5 shadow-card transition-[transform,box-shadow] duration-300 ease-out-expo hover:-translate-y-0.5 hover:shadow-pop",
                  category.theme.border,
                  category.theme.hoverBorder,
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "absolute inset-x-0 top-0 h-1",
                    category.theme.accent,
                  )}
                />

                <div className="flex items-start justify-between gap-3">
                  <span
                    className={cn(
                      "inline-flex size-11 items-center justify-center rounded-xl",
                      category.theme.icon,
                    )}
                  >
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[11px] font-semibold",
                      category.theme.badge,
                    )}
                  >
                    {category.short}
                  </span>
                </div>

                <h3 className="mt-4 text-base font-bold text-foreground">
                  {category.label}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {category.description}
                </p>

                <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/70 pt-4">
                  <div>
                    <p
                      className={cn(
                        "text-xs font-semibold",
                        category.theme.text,
                      )}
                    >
                      Màu nhận diện
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Hiển thị trên trang tìm phòng
                    </p>
                  </div>
                  <span className="flex items-center gap-1.5" aria-hidden>
                    <span
                      className={cn("size-3 rounded-full", category.theme.accent)}
                    />
                    <span
                      className={cn("size-3 rounded-full", category.theme.badge)}
                    />
                    <span
                      className={cn("size-3 rounded-full", category.theme.icon)}
                    />
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="tier-pricing-title" className="mt-12">
        <div className="mx-auto max-w-2xl text-center">
          <h2
            id="tier-pricing-title"
            className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl"
          >
            Chọn thời hạn và hạng tin
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Cùng một loại hình, bạn có thể chọn tin thường hoặc nâng cấp lên tin
            VIP tuỳ nhu cầu.
          </p>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <section className="rounded-2xl border border-border bg-surface-raised p-6 shadow-card">
            <div className="flex items-center gap-2">
              <BadgeCheck className="size-5 text-primary" aria-hidden />
              <h3 className="text-lg font-bold text-foreground">Tin thường</h3>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Phù hợp nhu cầu đăng cơ bản. Tin hiển thị sau khi được duyệt.
            </p>
            <div className="mt-4 space-y-2">
              {normalPackages.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {item.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.durationDays} ngày
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-foreground">
                      {formatVnd(Number(item.price))}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      +{vatPercent}% VAT
                    </p>
                  </div>
                </div>
              ))}
              {!failed && normalPackages.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Chưa có gói tin thường.
                </p>
              )}
            </div>
          </section>

          <section className="relative overflow-hidden rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-surface-raised to-surface-raised p-6 shadow-pop dark:border-amber-700 dark:from-amber-950/40 dark:via-surface-raised dark:to-surface-raised">
            <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-amber-950">
              <Sparkles className="size-3" aria-hidden />
              Nổi bật
            </span>
            <div className="flex items-center gap-2">
              <Crown className="size-5 text-amber-600" aria-hidden />
              <h3 className="text-lg font-bold text-foreground">Tin VIP</h3>
            </div>
            <p className="mt-2 max-w-sm text-sm text-muted-foreground">
              Ưu tiên hiển thị, huy hiệu VIP và tự động duyệt ngay sau thanh toán.
            </p>
            <div className="mt-4 space-y-2">
              {vipPackages.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-surface-raised px-4 py-3 dark:border-amber-800"
                >
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {item.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.durationDays} ngày
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-foreground">
                      {formatVnd(Number(item.price))}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      +{vatPercent}% VAT
                    </p>
                  </div>
                </div>
              ))}
              {!failed && vipPackages.length === 0 && (
                <p className="text-sm text-muted-foreground">Chưa có gói VIP.</p>
              )}
            </div>
          </section>
        </div>
      </section>

      <section className="mt-8 rounded-2xl border border-border bg-surface-raised p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
          <Info className="size-4 text-primary" aria-hidden />
          Lưu ý
        </h2>
        <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
          <li>• Giá trên chưa gồm VAT {vatPercent}%; tổng tiền hiển thị ở bước thanh toán.</li>
          <li>• Mỗi loại hình có màu nhận diện riêng, hiển thị ngay trên card tin đăng.</li>
          <li>• Tin VIP được tự động duyệt; tin thường cần admin kiểm duyệt nội dung.</li>
          <li>• Thanh toán qua VNPay. Tin chỉ được đăng sau khi thanh toán thành công.</li>
          <li>• Tin hết hạn vẫn hiển thị nhưng có cảnh báo rõ ràng cho người xem.</li>
        </ul>
      </section>

      <div className="mt-8 text-center">
        <Link
          href="/dang-tin"
          className="inline-flex items-center justify-center rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          Bắt đầu đăng tin
        </Link>
      </div>
    </div>
  );
}
