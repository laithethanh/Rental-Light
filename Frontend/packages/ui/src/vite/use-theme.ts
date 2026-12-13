import { useEffect, useState } from "react";

export function useTheme(storageKey = "console-theme") {
  const [dark, setDark] = useState(() => {
    if (typeof window === "undefined") return false;

    const stored = window.localStorage.getItem(storageKey);
    if (stored === "dark") return true;
    if (stored === "light") return false;

    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    window.localStorage.setItem(storageKey, dark ? "dark" : "light");
  }, [dark, storageKey]);

  return { dark, toggle: () => setDark((value) => !value) };
}
