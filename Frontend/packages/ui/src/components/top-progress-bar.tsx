import type { CSSProperties } from "react";

export interface TopProgressBarProps {
  progress: number;
  visible?: boolean;
  height?: number;
  color?: string;
  zIndex?: number;
}

export function TopProgressBar({
  progress,
  visible = true,
  height = 2,
  color,
  zIndex = 9999,
}: TopProgressBarProps) {
  const clamped = Number.isFinite(progress)
    ? Math.min(1, Math.max(0, progress))
    : 0;
  const barColor = color ?? "var(--primary, #2563eb)";

  const containerStyle: CSSProperties = {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    height,
    zIndex,
    pointerEvents: "none",
    opacity: visible ? 1 : 0,
    transition: "opacity 200ms ease",
  };

  const barStyle: CSSProperties = {
    height: "100%",
    width: "100%",
    transformOrigin: "left center",
    transform: `scaleX(${clamped})`,
    background: barColor,
    borderRadius: "0 1px 1px 0",
    transition: "transform 200ms ease",
  };

  return (
    <div aria-hidden style={containerStyle}>
      <div style={barStyle} />
    </div>
  );
}
