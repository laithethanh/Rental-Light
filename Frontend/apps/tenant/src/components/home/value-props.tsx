import { Check, FileSignature, ReceiptText, Wrench } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Container } from "@/components/layout/container";

const SECONDARY: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: ReceiptText,
    title: "Hóa đơn minh bạch",
    description:
      "Điện, nước và dịch vụ tách riêng từng dòng, xem lại được mọi kỳ.",
  },
  {
    icon: Wrench,
    title: "Báo sự cố một chạm",
    description:
      "Gửi ảnh, theo dõi tiến độ xử lý của chủ nhà ngay trong ứng dụng.",
  },
];

const HIGHLIGHTS = ["Ký số", "Lưu trữ tập trung", "Tra cứu mọi lúc"];

export function ValueProps() {
  return (
    <section
      aria-labelledby="home-why-title"
      className="py-[var(--section-y)]"
    >
      <Container>
        <div className="max-w-2xl">
          <h2
            id="home-why-title"
            className="text-h1 font-extrabold text-foreground"
          >
            Vì sao chọn Rental Light
          </h2>
          <p className="mt-3 text-body text-muted-foreground">
            Ba điều giúp việc thuê nhà bớt căng thẳng, bắt đầu từ giấy tờ cho
            tới hóa đơn hằng tháng.
          </p>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-3 lg:items-stretch lg:gap-8">
          <div className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-secondary via-card to-card p-8 lg:col-span-2 lg:p-10">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-10 -top-10 size-44 rounded-full bg-primary/10 blur-2xl"
            />
            <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-card">
              <FileSignature className="size-6" aria-hidden />
            </span>
            <h3 className="mt-6 text-h2 font-extrabold text-foreground">
              Hợp đồng và biên bản đều là số
            </h3>
            <p className="mt-3 max-w-lg text-body text-muted-foreground">
              Ký, lưu trữ và tra cứu hợp đồng thuê, biên bản bàn giao ngay trên
              điện thoại. Không thất lạc giấy tờ, không tranh cãi về điều khoản.
            </p>
            <ul className="mt-6 flex flex-wrap gap-2">
              {HIGHLIGHTS.map((label) => (
                <li
                  key={label}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground"
                >
                  <Check className="size-3.5 text-status-green-fg" aria-hidden />
                  {label}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col justify-center divide-y divide-border rounded-3xl border border-border bg-card">
            {SECONDARY.map(({ icon: Icon, title, description }) => (
              <div key={title} className="flex gap-4 p-6">
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div>
                  <h3 className="text-h3 font-bold text-foreground">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}
