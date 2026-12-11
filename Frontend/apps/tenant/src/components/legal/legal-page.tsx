import { Container } from "@/components/layout/container";

export interface LegalSection {
  heading: string;
  paragraphs: string[];
}

interface LegalPageProps {
  title: string;
  description: string;
  updatedAt: string;
  intro: string;
  sections: LegalSection[];
}

export function LegalPage({
  title,
  description,
  updatedAt,
  intro,
  sections,
}: LegalPageProps) {
  return (
    <div className="bg-surface">
      <Container className="max-w-3xl py-14 lg:py-20">
        <p className="text-sm font-semibold text-primary">Pháp lý</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-3 max-w-[65ch] text-base leading-relaxed text-muted-foreground">
          {description}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">Cập nhật lần cuối: {updatedAt}</p>

        <div className="mt-10 space-y-8">
          <p className="text-[15px] leading-relaxed text-foreground">{intro}</p>

          {sections.map((section) => (
            <section key={section.heading} className="border-t border-border pt-6">
              <h2 className="text-lg font-bold tracking-tight text-foreground">
                {section.heading}
              </h2>
              <div className="mt-3 space-y-3">
                {section.paragraphs.map((paragraph, index) => (
                  <p
                    key={index}
                    className="max-w-[68ch] text-[15px] leading-relaxed text-muted-foreground"
                  >
                    {paragraph}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <p className="mt-12 rounded-xl border border-border bg-surface-raised p-4 text-sm leading-relaxed text-muted-foreground">
          Đây là nội dung pháp lý mẫu cho giai đoạn phát triển. Nội dung chính thức sẽ được
          hoàn thiện trước khi phát hành.
        </p>
      </Container>
    </div>
  );
}
