import {
  ArrowRight,
  FileCheck2,
  HandHeart,
  ReceiptText,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FinalCta } from "@/components/home/final-cta";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Về chúng tôi · Rental Light",
  description:
    "Rental Light xây dựng trải nghiệm thuê nhà minh bạch: tìm phòng, ký hợp đồng số và quản lý hóa đơn ngay trên điện thoại.",
};

const COMMITMENTS: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: FileCheck2,
    title: "Giấy tờ rõ ràng",
    description:
      "Hợp đồng và biên bản bàn giao lưu trữ dạng số, tra cứu lại bất cứ lúc nào.",
  },
  {
    icon: ReceiptText,
    title: "Hóa đơn minh bạch",
    description:
      "Điện, nước và dịch vụ tách riêng từng dòng để bạn luôn biết mình trả cho điều gì.",
  },
  {
    icon: ShieldCheck,
    title: "Đặt cọc an toàn",
    description:
      "Mỗi giao dịch đặt cọc đều có xác nhận hai chiều giữa người thuê và chủ trọ.",
  },
];

const PRINCIPLES = [
  {
    icon: HandHeart,
    title: "Đặt người thuê làm trung tâm",
    description:
      "Mọi tính năng đều bắt đầu từ câu hỏi: điều này có giúp việc thuê nhà bớt căng thẳng hơn không?",
  },
  {
    icon: Sparkles,
    title: "Đơn giản nhưng đầy đủ",
    description:
      "Giao diện gọn gàng, thao tác nhanh, nhưng vẫn đủ công cụ để quản lý cả quá trình thuê.",
  },
];

export default function AboutPage() {
  return (
    <>
      <section className="border-b border-border bg-surface">
        <Container className="max-w-3xl py-14 lg:py-20">
          <p className="text-sm font-semibold text-primary">Về Rental Light</p>
          <h1 className="mt-2 text-display font-extrabold tracking-tight text-foreground">
            Thuê nhà nhẹ nhàng, minh bạch từ đầu đến cuối.
          </h1>
          <p className="mt-4 max-w-[62ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
            Rental Light ra đời để việc tìm phòng, ký hợp đồng và thanh toán trở nên dễ
            hiểu với người thuê. Chúng tôi gom những việc thường rải rác qua
            nhiều kênh về một nơi duy nhất.
          </p>
        </Container>
      </section>

      <section aria-labelledby="about-story-title" className="py-[var(--section-y)]">
        <Container>
          <div className="grid gap-10 lg:grid-cols-2 lg:items-start lg:gap-16">
            <div className="max-w-xl">
              <h2
                id="about-story-title"
                className="text-h1 font-extrabold text-foreground"
              >
                Chúng tôi tin việc thuê nhà nên đơn giản.
              </h2>
              <p className="mt-4 text-body leading-relaxed text-muted-foreground">
                Người thuê thường phải đối mặt với thông tin phân tán, hợp đồng
                giấy dễ thất lạc và hóa đơn khó đối chiếu. Rental Light thay thế bằng
                một trải nghiệm liền mạch: tìm phòng theo nhu cầu, đặt lịch xem,
                đặt cọc có xác nhận, rồi quản lý hợp đồng và hóa đơn trên cùng
                một ứng dụng.
              </p>
              <p className="mt-4 text-body leading-relaxed text-muted-foreground">
                Mỗi bước đều được ghi nhận để bạn luôn biết mình đang ở đâu, và
                để chủ trọ phối hợp rõ ràng với bạn.
              </p>
              <Button
                variant="outline"
                nativeButton={false}
                render={<Link href="/tin-dang" />}
                className="mt-8 gap-1.5"
              >
                Khám phá phòng đang cho thuê
                <ArrowRight className="size-4" aria-hidden />
              </Button>
            </div>

            <div className="rounded-3xl border border-border bg-card p-8 lg:p-10">
              <h2 className="text-h2 font-extrabold text-foreground">
                Cam kết của chúng tôi
              </h2>
              <dl className="mt-6 divide-y divide-border">
                {COMMITMENTS.map(({ icon: Icon, title, description }) => (
                  <div key={title} className="flex gap-4 py-5 first:pt-0 last:pb-0">
                    <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div>
                      <dt className="text-h3 font-bold text-foreground">{title}</dt>
                      <dd className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        {description}
                      </dd>
                    </div>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </Container>
      </section>

      <section
        aria-labelledby="about-principles-title"
        className="border-y border-border bg-surface-sunken/60 py-[var(--section-y)]"
      >
        <Container>
          <div className="max-w-2xl">
            <h2
              id="about-principles-title"
              className="text-h1 font-extrabold text-foreground"
            >
              Nguyên tắc làm việc
            </h2>
            <p className="mt-3 text-body text-muted-foreground">
              Những điều định hướng cách chúng tôi xây dựng sản phẩm.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {PRINCIPLES.map(({ icon: Icon, title, description }) => (
              <div key={title} className="flex gap-4 border-t border-border pt-6">
                <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                  <Icon className="size-6" aria-hidden />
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
        </Container>
      </section>

      <FinalCta />
    </>
  );
}
