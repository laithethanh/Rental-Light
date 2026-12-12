import { Landmark } from "lucide-react";
import { cn } from "@/lib/utils";

interface PaymentChipsProps {
  allowDirectPayment?: boolean;
  className?: string;
}

export function PaymentChips({
  allowDirectPayment,
  className,
}: PaymentChipsProps) {
  if (allowDirectPayment === false) {
    return null;
  }

  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
        <Landmark className="size-3.5" aria-hidden />
        Trả trực tiếp
      </span>
    </div>
  );
}
