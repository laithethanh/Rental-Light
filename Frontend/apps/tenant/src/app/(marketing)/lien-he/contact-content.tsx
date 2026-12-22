"use client";

import { usePublicSettings } from "@repo/ui/public-settings";
import {
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { Container } from "@/components/layout/container";

interface Channel {
  icon: LucideIcon;
  label: string;
  value: string;
  href: string;
  external?: boolean;
  note: string;
}

export function ContactContent() {
  const { settings } = usePublicSettings();

  const channels: Channel[] = [];

  if (settings.supportEmail !== null) {
    channels.push({
      icon: Mail,
      label: "Email hỗ trợ",
      value: settings.supportEmail,
      href: `mailto:${settings.supportEmail}`,
      note: "Phản hồi trong vòng 24 giờ làm việc.",
    });
  }

  if (settings.supportPhone !== null) {
    channels.push({
      icon: Phone,
      label: "Điện thoại",
      value: settings.supportPhone,
      href: `tel:${settings.supportPhone.replace(/[^\d+]/g, "")}`,
      note: "Hỗ trợ trực tiếp các ngày trong tuần.",
    });
  }

  channels.push({
    icon: MessageCircle,
    label: "Facebook",
    value: "facebook.com/rentallight",
    href: "https://facebook.com",
    external: true,
    note: "Cập nhật tin tức và nhắn tin nhanh.",
  });

  const faq = [
    {
      question: "Tôi cần hỗ trợ khi đang tìm phòng thì liên hệ ở đâu?",
      answer:
        "Bạn có thể gọi hotline hoặc gửi email cho chúng tôi. Đội ngũ hỗ trợ sẽ hướng dẫn bạn lọc phòng, đặt lịch xem và đặt cọc.",
    },
    {
      question: "Tôi là chủ trọ, muốn đăng tin cho thuê?",
      answer: `Hãy liên hệ qua email để được tư vấn quy trình xác minh và đăng tin trên ${settings.appName}.`,
    },
    {
      question: "Có vấn đề về thanh toán hoặc hóa đơn?",
      answer:
        "Vui lòng gửi kèm mã giao dịch trong email để chúng tôi kiểm tra và phản hồi nhanh nhất.",
    },
  ];

  return (
    <>
      <section className="border-b border-border bg-surface">
        <Container className="max-w-3xl py-14 lg:py-20">
          <p className="text-sm font-semibold text-primary">Liên hệ</p>
          <h1 className="mt-2 text-display font-extrabold tracking-tight text-foreground">
            Chúng tôi luôn sẵn lòng hỗ trợ.
          </h1>
          <p className="mt-4 max-w-[62ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
            Có câu hỏi về tìm phòng, hợp đồng hay thanh toán? Hãy liên hệ đội
            ngũ {settings.appName} qua kênh bạn thuận tiện nhất.
          </p>
        </Container>
      </section>

      <section
        aria-labelledby="contact-channels-title"
        className="py-[var(--section-y)]"
      >
        <Container>
          <h2 id="contact-channels-title" className="sr-only">
            Kênh liên hệ
          </h2>

          <div className="grid gap-6 md:grid-cols-3">
            {channels.map(({ icon: Icon, label, value, href, external, note }) => (
              <a
                key={label}
                href={href}
                {...(external
                  ? { target: "_blank", rel: "noreferrer" }
                  : {})}
                className="group flex flex-col rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/40 hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="inline-flex size-11 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                  <Icon className="size-5" aria-hidden />
                </span>
                <p className="mt-4 text-sm font-medium text-muted-foreground">
                  {label}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-base font-semibold text-foreground">
                  {value}
                  {external && (
                    <ExternalLink
                      className="size-4 text-muted-foreground"
                      aria-hidden
                    />
                  )}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {note}
                </p>
              </a>
            ))}
          </div>

          <div className="mt-8 grid gap-6 sm:grid-cols-2">
            <div className="flex gap-4 rounded-2xl border border-border bg-card p-6">
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                <Clock className="size-5" aria-hidden />
              </span>
              <div>
                <h3 className="text-h3 font-bold text-foreground">
                  Giờ làm việc
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Thứ hai – Thứ bảy: 8:00 – 18:00. Chủ nhật và ngày lễ nghỉ.
                </p>
              </div>
            </div>

            <div className="flex gap-4 rounded-2xl border border-border bg-card p-6">
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                <MapPin className="size-5" aria-hidden />
              </span>
              <div>
                <h3 className="text-h3 font-bold text-foreground">Địa chỉ</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  TP. Hồ Chí Minh, Việt Nam.
                </p>
              </div>
            </div>
          </div>
        </Container>
      </section>

      <section
        aria-labelledby="contact-faq-title"
        className="border-y border-border bg-surface-sunken/60 py-[var(--section-y)]"
      >
        <Container className="max-w-3xl">
          <h2
            id="contact-faq-title"
            className="text-h1 font-extrabold text-foreground"
          >
            Câu hỏi thường gặp
          </h2>
          <dl className="mt-8 divide-y divide-border">
            {faq.map(({ question, answer }) => (
              <div key={question} className="py-5 first:pt-0 last:pb-0">
                <dt className="text-h3 font-bold text-foreground">{question}</dt>
                <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {answer}
                </dd>
              </div>
            ))}
          </dl>

          <p className="mt-8 text-sm text-muted-foreground">
            Vẫn cần hỗ trợ?{" "}
            <Link
              href="/tin-dang"
              className="font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Xem các phòng đang cho thuê
            </Link>
            .
          </p>
        </Container>
      </section>
    </>
  );
}
