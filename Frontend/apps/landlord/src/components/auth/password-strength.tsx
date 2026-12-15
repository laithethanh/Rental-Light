import { Check, X } from "lucide-react";
import { PASSWORD_MIN_LENGTH, passwordScore } from "@repo/contracts";
import { cn } from "../../lib/cn";

const LEVELS = [
  { label: "Rất yếu", bar: "bg-destructive", text: "text-destructive" },
  { label: "Yếu", bar: "bg-orange-500", text: "text-orange-600 dark:text-orange-400" },
  { label: "Trung bình", bar: "bg-amber-500", text: "text-amber-600 dark:text-amber-400" },
  { label: "Mạnh", bar: "bg-sky-500", text: "text-sky-600 dark:text-sky-400" },
  { label: "Rất mạnh", bar: "bg-emerald-500", text: "text-emerald-600 dark:text-emerald-400" },
] as const;

function rulesOf(value: string) {
  return [
    { met: value.length >= PASSWORD_MIN_LENGTH, label: `Tối thiểu ${PASSWORD_MIN_LENGTH} ký tự` },
    { met: /[a-z]/.test(value) && /[A-Z]/.test(value), label: "Có chữ hoa và chữ thường" },
    { met: /\d/.test(value), label: "Có ít nhất một chữ số" },
    { met: /[^A-Za-z0-9]/.test(value), label: "Có ký tự đặc biệt" },
  ];
}

export function PasswordStrength({ value }: { value: string }) {
  if (value.length === 0) return null;

  const score = passwordScore(value);
  const level = LEVELS[score] ?? LEVELS[0];
  const rules = rulesOf(value);

  return (
    <div className="animate-auth-fade space-y-2.5 rounded-xl border border-border/70 bg-muted/50 p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-muted-foreground">Độ mạnh mật khẩu</span>
        <span className={cn("text-xs font-bold", level.text)}>{level.label}</span>
      </div>
      <div className="flex gap-1.5" aria-hidden>
        {[0, 1, 2, 3].map((index) => (
          <span
            key={index}
            className={cn(
              "h-1.5 flex-1 rounded-full transition-all duration-300",
              index < Math.max(score, 1) ? level.bar : "bg-border",
            )}
          />
        ))}
      </div>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {rules.map((rule) => (
          <li
            key={rule.label}
            className={cn(
              "flex items-center gap-1.5 text-xs transition-colors duration-200",
              rule.met ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground",
            )}
          >
            {rule.met ? (
              <Check className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden />
            ) : (
              <X className="size-3.5 shrink-0 opacity-60" strokeWidth={2.2} aria-hidden />
            )}
            {rule.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
