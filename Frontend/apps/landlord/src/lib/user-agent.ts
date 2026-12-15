export interface ParsedUserAgent {
  label: string;
  browser: string | null;
  os: string | null;
  kind: "desktop" | "mobile" | "tablet" | "unknown";
}

const BROWSERS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Edg\//i, "Microsoft Edge"],
  [/OPR\/|Opera/i, "Opera"],
  [/Chrome\//i, "Chrome"],
  [/Firefox\//i, "Firefox"],
  [/Safari\//i, "Safari"],
];

const OPERATING_SYSTEMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Windows NT 10/i, "Windows"],
  [/Windows/i, "Windows"],
  [/Android/i, "Android"],
  [/iPhone|iPad|iPod/i, "iOS"],
  [/Mac OS X/i, "macOS"],
  [/Linux/i, "Linux"],
];

export function parseUserAgent(userAgent: string | null): ParsedUserAgent {
  const value = userAgent?.trim() ?? "";

  if (value === "") {
    return {
      label: "Thiết bị không xác định",
      browser: null,
      os: null,
      kind: "unknown",
    };
  }

  const browser =
    BROWSERS.find(([pattern]) => pattern.test(value))?.[1] ?? null;
  const os =
    OPERATING_SYSTEMS.find(([pattern]) => pattern.test(value))?.[1] ?? null;

  const kind = /iPad|Tablet/i.test(value)
    ? "tablet"
    : /Mobile|Android|iPhone|iPod/i.test(value)
      ? "mobile"
      : "desktop";

  const parts = [browser, os].filter(
    (part): part is string => part !== null && part !== "",
  );
  const label = parts.length > 0 ? parts.join(" · ") : "Trình duyệt không xác định";

  return { label, browser, os, kind };
}
