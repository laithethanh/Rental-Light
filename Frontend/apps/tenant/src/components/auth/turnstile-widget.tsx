"use client";

import { forwardRef } from "react";
import {
  TurnstileWidget as SharedTurnstileWidget,
  type TurnstileWidgetHandle,
} from "@repo/ui";

export const TURNSTILE_SITE_KEY =
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

export const isTurnstileEnabled = TURNSTILE_SITE_KEY.trim() !== "";

export type { TurnstileWidgetHandle };

interface TurnstileWidgetProps {
  onToken: (token: string | null) => void;
  onError?: () => void;
  className?: string;
}

export const TurnstileWidget = forwardRef<
  TurnstileWidgetHandle,
  TurnstileWidgetProps
>(function TurnstileWidget({ onToken, onError, className }, ref) {
  return (
    <SharedTurnstileWidget
      ref={ref}
      siteKey={TURNSTILE_SITE_KEY}
      onToken={onToken}
      onError={onError}
      className={className}
    />
  );
});
