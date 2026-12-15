import { useLayoutEffect, useState } from "react";

/**
 * Tạm tắt mọi CSS transition trong đúng nhịp đổi theme.
 * Nếu không tắt, các input/button có `transition-colors`/`transition-all` sẽ
 * animate màu trong khi nền đổi ngay tức thì → nhìn như bị nháy sáng.
 * Đây chính là hành vi `disableTransitionOnChange` của next-themes (tenant dùng).
 */
function disableTransitions(): () => void {
  if (typeof document === "undefined") return () => {};

  const style = document.createElement("style");
  style.appendChild(
    document.createTextNode(
      "*,*::before,*::after{transition:none!important;-webkit-transition:none!important}",
    ),
  );
  document.head.appendChild(style);

  return () => {
    // Ép style engine áp dụng luật "không transition" trước khi gỡ bỏ.
    void window.getComputedStyle(document.body).opacity;
    window.setTimeout(() => {
      style.remove();
    }, 1);
  };
}

export function useTheme(storageKey = "console-theme") {
  const [dark, setDark] = useState(() => {
    if (typeof window === "undefined") return false;

    const stored = window.localStorage.getItem(storageKey);
    if (stored === "dark") return true;
    if (stored === "light") return false;

    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });

  useLayoutEffect(() => {
    const root = document.documentElement;
    const restoreTransitions = disableTransitions();

    root.classList.toggle("dark", dark);
    root.style.colorScheme = dark ? "dark" : "light";
    window.localStorage.setItem(storageKey, dark ? "dark" : "light");

    restoreTransitions();
  }, [dark, storageKey]);

  return { dark, toggle: () => setDark((value) => !value) };
}
