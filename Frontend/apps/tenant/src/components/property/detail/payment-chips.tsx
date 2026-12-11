import { CreditCard, Landmark } from "lucide-react";
import { cn } from "@/lib/utils";

interface PaymentChipsProps {
  allowDirectPayment?: boolean;
  allowPlatformPayment?: boolean;
  className?: string;
}

export function PaymentChips({
  allowDirectPayment,
  allowPlatformPayment,
  className,
}: PaymentChipsProps) {
  const direct = allowDirectPayment !== false;
  const platform = allowPlatformPayment === true;

  if (!direct && !platform) {
    return null;
  }

  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {platform && (
        <PaymentChip icon={CreditCard} label="Thanh toán qua sàn" />
      )}
      {direct && <PaymentChip icon={Landmark} label="Trả trực tiếp" />}
    </div>
  );
}

function PaymentChip({
  icon: Icon,
  label,
}: {
  icon: typeof CreditCard;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
      <Icon className="size-3.5" aria-hidden />
      {label}
    </span>
  );
}
