import type { ReactNode } from "react";

export interface SelectMenuOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

export interface MenuPosition {
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
}

const VIEWPORT_PADDING = 8;
const TRIGGER_GAP = 6;
export const MENU_MIN_WIDTH = 200;
export const MENU_MAX_HEIGHT = 320;

export function computeMenuPosition(rect: DOMRect): MenuPosition {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const width = Math.min(
    Math.max(rect.width, MENU_MIN_WIDTH),
    Math.max(viewportWidth - VIEWPORT_PADDING * 2, MENU_MIN_WIDTH),
  );
  const left = Math.max(
    VIEWPORT_PADDING,
    Math.min(rect.left, viewportWidth - width - VIEWPORT_PADDING),
  );
  const spaceBelow = viewportHeight - rect.bottom - TRIGGER_GAP - VIEWPORT_PADDING;
  const spaceAbove = rect.top - TRIGGER_GAP - VIEWPORT_PADDING;
  const openUp = spaceBelow < MENU_MAX_HEIGHT && spaceAbove > spaceBelow;
  const available = openUp ? spaceAbove : spaceBelow;
  const maxHeight = Math.min(MENU_MAX_HEIGHT, Math.max(available, 92));

  if (openUp) {
    return {
      left,
      width,
      maxHeight,
      bottom: viewportHeight - rect.top + TRIGGER_GAP,
    };
  }

  return { left, width, maxHeight, top: rect.bottom + TRIGGER_GAP };
}

export function firstEnabledIndex(options: readonly SelectMenuOption[]): number {
  return options.findIndex((option) => !option.disabled);
}

export function lastEnabledIndex(options: readonly SelectMenuOption[]): number {
  for (let index = options.length - 1; index >= 0; index -= 1) {
    if (!options[index]?.disabled) return index;
  }
  return -1;
}
