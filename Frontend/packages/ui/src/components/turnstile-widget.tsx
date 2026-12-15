import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { cn } from "../lib/cn";

const SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const SCRIPT_MARKER = "data-turnstile-script";
const MAX_API_WAIT_ATTEMPTS = 200;

export type TurnstileTheme = "auto" | "light" | "dark";

interface TurnstileRenderOptions {
  sitekey: string;
  theme?: TurnstileTheme;
  language?: string;
  size?: "normal" | "compact" | "flexible";
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "error-callback"?: (errorCode?: string) => void;
}

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: TurnstileRenderOptions,
  ) => string | undefined;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

interface TurnstileApiWindow {
  turnstile?: TurnstileApi;
}

const getTurnstileApi = (): TurnstileApi | undefined =>
  (globalThis as unknown as TurnstileApiWindow).turnstile;

let scriptPromise: Promise<void> | null = null;

const waitForTurnstileApi = (): Promise<void> =>
  new Promise((resolve, reject) => {
    let attempts = 0;

    const timer = window.setInterval(() => {
      if (getTurnstileApi() !== undefined) {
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
  if (typeof window === "undefined" || getTurnstileApi() !== undefined) {
    return Promise.resolve();
  }

  if (scriptPromise !== null) {
    return scriptPromise;
  }

  const promise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[${SCRIPT_MARKER}]`,
    );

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

export type TurnstileSize = "normal" | "compact" | "flexible";

export interface TurnstileWidgetProps {
  /** Cloudflare Turnstile site key. Widget không hiển thị khi rỗng. */
  siteKey: string;
  onToken: (token: string | null) => void;
  onError?: () => void;
  theme?: TurnstileTheme;
  language?: string;
  /**
   * Kích thước widget. Mặc định "flexible" để widget giãn theo bề rộng khung
   * chứa, tránh bị cắt chữ trên màn hình hẹp.
   */
  size?: TurnstileSize;
  className?: string;
}

export const TurnstileWidget = forwardRef<
  TurnstileWidgetHandle,
  TurnstileWidgetProps
>(function TurnstileWidget(
  {
    siteKey,
    onToken,
    onError,
    theme = "auto",
    language = "vi",
    size = "flexible",
    className,
  },
  ref,
) {
  const normalizedSiteKey = siteKey.trim();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const onErrorRef = useRef(onError);
  const [renderSize, setRenderSize] = useState<TurnstileSize>(size);

  onTokenRef.current = onToken;
  onErrorRef.current = onError;

  useEffect(() => {
    setRenderSize(size);
  }, [size]);

  useEffect(() => {
    const container = containerRef.current;

    if (container === null || size !== "flexible" || typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver(([entry]) => {
      if (entry === undefined) return;
      // Keep the responsive Turnstile layout on narrow screens. Switching to
      // compact makes the widget square and causes it to look different from
      // the input fields on mobile.
      setRenderSize("flexible");
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [size]);

  useImperativeHandle(
    ref,
    () => ({
      reset: () => {
        const widgetId = widgetIdRef.current;

        if (widgetId !== null) {
          try {
            getTurnstileApi()?.reset(widgetId);
          } catch {
            // Bỏ qua lỗi khi widget đã bị gỡ.
          }
        }

        onTokenRef.current(null);
      },
    }),
    [],
  );

  useEffect(() => {
    if (normalizedSiteKey === "") {
      return;
    }

    let cancelled = false;
    const container = containerRef.current;

    if (container === null) {
      return;
    }

    loadTurnstileScript()
      .then(() => {
        const api = getTurnstileApi();

        if (cancelled || api === undefined || containerRef.current === null) {
          return;
        }

        containerRef.current.innerHTML = "";
        widgetIdRef.current =
          api.render(containerRef.current, {
            sitekey: normalizedSiteKey,
            theme,
            language,
            size: renderSize,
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
          getTurnstileApi()?.remove(widgetId);
        } catch {
          // Bỏ qua lỗi dọn dẹp widget.
        }
      }
    };
  }, [normalizedSiteKey, theme, language, renderSize]);

  if (normalizedSiteKey === "") {
    return null;
  }

  return (
    <div
      ref={containerRef}
      className={cn(
        "turnstile-widget",
        renderSize === "flexible" && "turnstile-widget--flexible",
        className,
      )}
    />
  );
});
