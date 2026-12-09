import { Quote, ReceiptText, Search, Wrench } from "lucide-react";
import { BrandLogoLight } from "./brand-logo";

const FEATURES = [
  {
    icon: Search,
    title: "Tìm phòng theo ý bạn",
    description: "Lọc theo khu vực, giá thuê và tiện ích mong muốn.",
  },
  {
    icon: ReceiptText,
    title: "Hợp đồng & hóa đơn rõ ràng",
    description: "Mọi khoản phí minh bạch và dễ theo dõi mỗi tháng.",
  },
  {
    icon: Wrench,
    title: "Báo sự cố nhanh chóng",
    description: "Gửi yêu cầu sửa chữa chỉ trong vài giây.",
  },
] as const;

export function BrandPanel() {
  return (
    <aside className="relative hidden w-1/2 shrink-0 overflow-hidden bg-[#0b1220] text-white lg:flex xl:w-[55%]">
      <div
        className="animate-auth-pan absolute inset-0 bg-cover bg-center opacity-40"
        style={{
          backgroundImage:
            "url('https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1600&q=80')",
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-br from-[#0b1220] via-[#0b1220]/85 to-[#172554]" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0b1220] via-transparent to-[#0b1220]/50" />
      <div className="auth-grid absolute inset-0 opacity-80" />
      <div className="auth-grain absolute inset-0 opacity-[0.18] mix-blend-overlay" />

      <div className="animate-auth-float absolute -left-24 top-8 size-72 rounded-full bg-primary/30 blur-3xl" />
      <div className="animate-auth-float-alt absolute right-0 top-1/3 size-80 rounded-full bg-sky-500/20 blur-3xl" />
      <div className="animate-auth-float absolute -bottom-16 left-1/3 size-72 rounded-full bg-indigo-500/20 blur-3xl" />

      <div className="relative z-10 flex w-full flex-col justify-between p-10 xl:p-14">
        <BrandLogoLight />

        <div className="max-w-md">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/80 backdrop-blur">
            <span className="relative flex size-1.5">
              <span className="animate-auth-ping absolute inline-flex size-full rounded-full bg-emerald-400" />
              <span className="relative inline-flex size-1.5 rounded-full bg-emerald-400" />
            </span>
            Dành cho người thuê
          </span>

          <h2 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight xl:text-5xl">
            Thuê trọ nhẹ nhàng,
            <br />
            <span className="bg-gradient-to-r from-sky-300 via-white to-sky-200 bg-clip-text text-transparent">
              sống an tâm.
            </span>
          </h2>

          <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-white/65">
            Tìm phòng phù hợp, ký hợp đồng và thanh toán minh bạch — mọi thứ trong một ứng dụng.
          </p>

          <ul className="mt-9 space-y-4">
            {FEATURES.map((feature) => (
              <li key={feature.title} className="flex items-start gap-3.5">
                <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.07] text-sky-300 backdrop-blur">
                  <feature.icon className="size-[18px]" strokeWidth={1.9} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">{feature.title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-white/55">
                    {feature.description}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <figure className="max-w-md rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur-md">
          <Quote className="size-6 text-sky-300/80" />
          <blockquote className="mt-2 text-sm leading-relaxed text-white/80">
            “Lần đầu đi thuê trọ mà hợp đồng và tiền điện nước đều rõ ràng. Mình thấy rất yên tâm.”
          </blockquote>
          <figcaption className="mt-4 flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-sky-400 to-primary text-xs font-bold text-white">
              TV
            </span>
            <div className="leading-tight">
              <p className="text-sm font-semibold text-white">Nguyễn Thảo Vy</p>
              <p className="text-xs text-white/55">Người thuê tại TP.HCM</p>
            </div>
          </figcaption>
        </figure>
      </div>
    </aside>
  );
}
