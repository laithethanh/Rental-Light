import {
  ClipboardCheck,
  Flag,
  LockKeyhole,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import { AdminBrand } from "./admin-brand";

const PILLARS = [
  {
    icon: ClipboardCheck,
    title: "Duyệt nhà & tin đăng",
    description: "Kiểm duyệt nhà ở và tin đăng trước khi hiển thị công khai.",
  },
  {
    icon: Receipt,
    title: "Phí quản lý & hoá đơn",
    description: "Theo dõi gói đăng tin, hoá đơn và dòng tiền của chủ trọ.",
  },
  {
    icon: Flag,
    title: "Kiểm duyệt cộng đồng",
    description: "Xử lý báo cáo và đánh giá để giữ chất lượng nền tảng.",
  },
] as const;

export function AdminBrandPanel() {
  return (
    <aside className="auth-panel-wash relative hidden w-full shrink-0 overflow-hidden text-white lg:sticky lg:top-0 lg:flex lg:h-[100dvh] lg:flex-col">
      <div className="auth-grid absolute inset-0 opacity-90" aria-hidden />
      <div
        className="auth-grain absolute inset-0 opacity-[0.14] mix-blend-overlay"
        aria-hidden
      />

      <div
        className="animate-auth-float absolute -top-24 -left-24 size-80 rounded-full bg-primary/35 blur-3xl"
        aria-hidden
      />
      <div
        className="animate-auth-float-alt absolute top-1/3 right-[-10%] size-96 rounded-full bg-sky-500/20 blur-3xl"
        aria-hidden
      />
      <div
        className="animate-auth-float absolute bottom-[-12%] left-1/3 size-72 rounded-full bg-emerald-500/10 blur-3xl"
        aria-hidden
      />

      <div
        className="animate-auth-orbit absolute top-1/2 left-1/2 size-[46rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.06]"
        aria-hidden
      >
        <span className="absolute top-0 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-300/80 shadow-[0_0_18px_4px_rgba(110,231,183,0.35)]" />
      </div>

      <ShieldCheck
        className="pointer-events-none absolute -right-20 -bottom-24 size-[28rem] rotate-6 text-white/[0.04]"
        strokeWidth={0.7}
        aria-hidden
      />

      <div className="relative z-10 flex h-full flex-col justify-between gap-8 p-9 xl:p-12">
        <div className="animate-auth-fade">
          <AdminBrand tone="light" />
        </div>

        <div>
          <span className="animate-auth-rise auth-delay-1 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/80 backdrop-blur">
            <ShieldCheck
              className="size-3.5 text-sky-300"
              strokeWidth={1.9}
              aria-hidden
            />
            Cổng quản trị nền tảng
          </span>

          <h1 className="animate-auth-rise auth-delay-2 mt-6 text-4xl leading-[1.08] font-extrabold tracking-tight xl:text-[3rem]">
            Trung tâm điều hành,
            <br />
            <span className="bg-gradient-to-r from-sky-300 via-white to-emerald-200 bg-clip-text text-transparent">
              minh bạch từng bước.
            </span>
          </h1>

          <p className="animate-auth-rise auth-delay-2 mt-4 max-w-sm text-[15px] leading-relaxed text-white/60">
            Duyệt nhà và tin đăng, quản lý phí, hoá đơn cùng kiểm duyệt cộng
            đồng trong một nơi.
          </p>

          <ul className="animate-auth-rise auth-delay-3 mt-8 space-y-3.5">
            {PILLARS.map((pillar) => (
              <li key={pillar.title} className="flex items-start gap-3.5">
                <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.07] text-sky-300 backdrop-blur">
                  <pillar.icon
                    className="size-[18px]"
                    strokeWidth={1.9}
                    aria-hidden
                  />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">
                    {pillar.title}
                  </p>
                  <p className="mt-0.5 max-w-xs text-[13px] leading-relaxed text-white/50">
                    {pillar.description}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="animate-auth-rise auth-delay-4 max-w-md rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur-md">
          <div className="flex items-center gap-2 text-sky-200">
            <LockKeyhole
              className="size-4 text-emerald-400"
              strokeWidth={1.9}
              aria-hidden
            />
            <p className="text-xs font-semibold tracking-wide text-white/80">
              Khu vực bảo mật
            </p>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-white/65">
            Chỉ tài khoản quản trị viên được cấp quyền mới truy cập được. Thao
            tác quản trị được ghi nhật ký.
          </p>
        </div>
      </div>
    </aside>
  );
}
