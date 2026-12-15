import {
  Building2,
  ReceiptText,
  ShieldCheck,
  Users,
  Workflow,
} from "lucide-react";
import { AuthBrand } from "./brand";

const FEATURES = [
  {
    icon: Building2,
    title: "Nhiều nhà, một bảng điều khiển",
    description: "Tách phòng, dịch vụ và chỉ số điện nước theo từng nhà.",
  },
  {
    icon: ReceiptText,
    title: "Hoá đơn chốt theo kỳ",
    description: "Tiền phòng, điện nước và phụ phí gộp đúng hạn, gửi nhắc tự động.",
  },
  {
    icon: Users,
    title: "Cư dân minh bạch",
    description: "Hợp đồng, tiền cọc và yêu cầu sửa chữa theo từng người thuê.",
  },
] as const;

export function LandlordBrandPanel() {
  return (
    <aside className="auth-panel-wash relative hidden w-full shrink-0 overflow-hidden text-white lg:sticky lg:top-0 lg:flex lg:h-[100dvh] lg:flex-col">
      <div className="auth-grid absolute inset-0 opacity-90" aria-hidden />
      <div className="auth-grain absolute inset-0 opacity-[0.14] mix-blend-overlay" aria-hidden />

      <div className="animate-auth-float absolute -top-24 -left-24 size-80 rounded-full bg-primary/35 blur-3xl" aria-hidden />
      <div className="animate-auth-float-alt absolute top-1/3 right-[-10%] size-96 rounded-full bg-sky-500/20 blur-3xl" aria-hidden />
      <div className="animate-auth-float absolute bottom-[-12%] left-1/3 size-72 rounded-full bg-emerald-500/10 blur-3xl" aria-hidden />

      <div
        className="animate-auth-orbit absolute top-1/2 left-1/2 size-[44rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.06]"
        aria-hidden
      >
        <span className="absolute top-0 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-300/70 shadow-[0_0_18px_4px_rgba(125,211,252,0.35)]" />
      </div>

      <Building2
        className="pointer-events-none absolute -right-16 -bottom-16 size-[26rem] rotate-6 text-white/[0.05]"
        strokeWidth={0.8}
        aria-hidden
      />

      <div className="relative z-10 flex h-full flex-col justify-between gap-8 p-9 xl:p-12">
        <AuthBrand tone="light" subtitle="Quản lý nhà trọ" />

        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/80 backdrop-blur">
            <span className="relative flex size-1.5">
              <span className="animate-auth-ping absolute inline-flex size-full rounded-full bg-emerald-400" />
              <span className="relative inline-flex size-1.5 rounded-full bg-emerald-400" />
            </span>
            Dành cho chủ trọ
          </span>

          <h1 className="mt-6 text-4xl leading-[1.1] font-extrabold tracking-tight xl:text-[2.9rem]">
            Quản nhà trọ gọn gàng,
            <br />
            <span className="bg-gradient-to-r from-sky-300 via-white to-sky-200 bg-clip-text text-transparent">
              thu tiền đúng hẹn.
            </span>
          </h1>

          <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-white/60">
            Theo dõi phòng, hợp đồng và hoá đơn của tất cả nhà trọ trong một
            màn hình — không còn sổ tay hay bảng tính rời rạc.
          </p>

          <ul className="mt-7 space-y-3.5">
            {FEATURES.map((feature) => (
              <li key={feature.title} className="flex items-start gap-3.5">
                <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.07] text-sky-300 backdrop-blur">
                  <feature.icon className="size-[18px]" strokeWidth={1.9} aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">{feature.title}</p>
                  <p className="mt-0.5 max-w-xs text-[13px] leading-relaxed text-white/50">
                    {feature.description}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="max-w-md rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur-md">
          <div className="flex items-center gap-2 text-sky-200">
            <Workflow className="size-4" strokeWidth={1.9} aria-hidden />
            <p className="text-xs font-semibold tracking-wide text-white/80">
              Một quy trình khép kín
            </p>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-white/70">
            Từ lúc nhận cọc, ký hợp đồng, ghi chỉ số điện nước đến khi quyết
            toán trả phòng — mọi bước đều có dấu vết.
          </p>
          <div className="mt-4 flex items-center gap-2 text-xs text-white/55">
            <ShieldCheck className="size-4 text-emerald-400" strokeWidth={1.9} aria-hidden />
            Dữ liệu của bạn được bảo vệ và sao lưu an toàn.
          </div>
        </div>
      </div>
    </aside>
  );
}
