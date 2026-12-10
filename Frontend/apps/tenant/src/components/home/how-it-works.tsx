import { Container } from "@/components/layout/container";

const STEPS = [
  {
    title: "Tìm phòng",
    description: "Lọc theo khu vực, khoảng giá và tiện ích bạn cần.",
  },
  {
    title: "Đặt lịch xem",
    description: "Chọn giờ xem phù hợp, chủ nhà xác nhận nhanh chóng.",
  },
  {
    title: "Đặt cọc",
    description: "Giữ phòng minh bạch, có xác nhận từ hai phía.",
  },
  {
    title: "Ký và nhận phòng",
    description: "Hợp đồng số, bàn giao rõ ràng từng mục.",
  },
];

export function HowItWorks() {
  return (
    <section
      aria-labelledby="home-steps-title"
      className="border-y border-border bg-surface-sunken/60 py-[var(--section-y)]"
    >
      <Container>
        <div className="max-w-2xl">
          <h2
            id="home-steps-title"
            className="text-h1 font-extrabold text-foreground"
          >
            Bốn bước thuê nhẹ nhàng
          </h2>
          <p className="mt-3 text-body text-muted-foreground">
            Mỗi bước đều được ghi nhận trong ứng dụng, để bạn luôn biết mình đang
            ở đâu.
          </p>
        </div>

        <div className="relative mt-10">
          <div
            aria-hidden
            className="absolute left-5 top-3 bottom-3 w-px bg-border lg:hidden"
          />
          <div
            aria-hidden
            className="absolute inset-x-0 top-5 hidden h-px bg-border lg:block"
          />

          <ol className="relative grid gap-8 lg:grid-cols-4 lg:gap-6">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="relative flex gap-4 lg:flex-col lg:gap-4"
              >
                <span className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-card text-sm font-bold text-primary shadow-card">
                  {index + 1}
                </span>
                <div className="min-w-0 pt-1 lg:pt-0">
                  <h3 className="text-h3 font-bold text-foreground">
                    {step.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {step.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </section>
  );
}
