"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { cn } from "@/lib/utils";

const SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const SCRIPT_MARKER = "data-turnstile-script";
const MAX_API_WAIT_ATTEMPTS = 200;

interface TurnstileRenderOptions {
  sitekey: string;
  theme?: "auto" | "light" | "dark";
  language?: string;
  size?: "normal" | "compact" | "flexible";
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "error-callback"?: (errorCode?: string) => void;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string | undefined;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

export const isTurnstileEnabled = TURNSTILE_SITE_KEY.trim() !== "";

let scriptPromise: Promise<void> | null = null;

const waitForTurnstileApi = (): Promise<void> =>
  new Promise((resolve, reject) => {
    let attempts = 0;

    const timer = window.setInterval(() => {
      if (window.turnstile !== undefined) {
        window.clearInterval(timer);
        resolve();
        return;
      }

      attempts += 1;

      if (attempts >= MAX_API_WAIT_ATTEMPTS) {
        window.clearInterval(timer);
        reject(new Error("Không tải được Turnstile."));
      }
    }, 50);
  });

const loadTurnstileScript = (): Promise<void> => {
  if (typeof window === "undefined" || window.turnstile !== undefined) {
    return Promise.resolve();
  }

  if (scriptPromise !== null) {
    return scriptPromise;
  }

  const promise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>("script[data-turnstile-script]");

    if (existing !== null) {
      waitForTurnstileApi().then(resolve).catch(reject);
      return;
    }

    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.setAttribute(SCRIPT_MARKER, "true");
    script.addEventListener("load", () => {
      waitForTurnstileApi().then(resolve).catch(reject);
    });
    script.addEventListener("error", () => {
      reject(new Error("Không tải được Turnstile."));
    });
    document.head.appendChild(script);
  });

  scriptPromise = promise;
  promise.catch(() => {
    if (scriptPromise === promise) {
      scriptPromise = null;
    }
  });

  return promise;
};

export interface TurnstileWidgetHandle {
  reset: () => void;
}

interface TurnstileWidgetProps {
  onToken: (token: string | null) => void;
  onError?: () => void;
  className?: string;
}

export const TurnstileWidget = forwardRef<TurnstileWidgetHandle, TurnstileWidgetProps>(
  function TurnstileWidget({ onToken, onError, className }, ref) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const widgetIdRef = useRef<string | null>(null);
    const onTokenRef = useRef(onToken);
    const onErrorRef = useRef(onError);

    onTokenRef.current = onToken;
    onErrorRef.current = onError;

    useImperativeHandle(
      ref,
      () => ({
        reset: () => {
          if (widgetIdRef.current !== null) {
            window.turnstile?.reset(widgetIdRef.current);
          }
          onTokenRef.current(null);
        },
      }),
      [],
    );

    useEffect(() => {
      if (!isTurnstileEnabled) {
        return;
      }

      let cancelled = false;
      const container = containerRef.current;

      if (container === null) {
        return;
      }

      loadTurnstileScript()
        .then(() => {
          if (cancelled || !window.turnstile || containerRef.current === null) {
            return;
          }

          containerRef.current.innerHTML = "";
          widgetIdRef.current =
            window.turnstile.render(containerRef.current, {
              sitekey: TURNSTILE_SITE_KEY,
              theme: "auto",
              language: "vi",
              callback: (token) => onTokenRef.current(token),
              "expired-callback": () => onTokenRef.current(null),
              "error-callback": () => {
                onTokenRef.current(null);
                onErrorRef.current?.();
              },
            }) ?? null;
        })
        .catch(() => {
          if (!cancelled) {
            onErrorRef.current?.();
          }
        });

      return () => {
        cancelled = true;
        const widgetId = widgetIdRef.current;
        widgetIdRef.current = null;

        if (widgetId !== null) {
          try {
            window.turnstile?.remove(widgetId);
          } catch {
            // Bỏ qua lỗi dọn dẹp widget.
          }
        }
      };
    }, []);

    if (!isTurnstileEnabled) {
      return null;
    }

    return <div ref={containerRef} className={cn("min-h-[65px]", className)} />;
  },
);
