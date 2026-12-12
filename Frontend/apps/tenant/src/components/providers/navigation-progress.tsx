"use client";

import { TopProgressBar } from "@repo/ui";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

const INITIAL_PROGRESS = 0.08;
const MAX_PROGRESS = 0.94;
const TRICKLE_INTERVAL_MS = 240;
const DONE_HOLD_MS = 220;
const RESET_DELAY_MS = 200;
const SAFETY_TIMEOUT_MS = 10_000;

function isNavigableAnchor(anchor: HTMLAnchorElement): boolean {
  if (anchor.target && anchor.target !== "_self") {
    return false;
  }

  if (anchor.hasAttribute("download")) {
    return false;
  }

  const href = anchor.getAttribute("href");

  if (!href || href.startsWith("#")) {
    return false;
  }

  try {
    const url = new URL(anchor.href, window.location.href);

    if (url.origin !== window.location.origin) {
      return false;
    }

    return (
      url.pathname !== window.location.pathname ||
      url.search !== window.location.search
    );
  } catch {
    return false;
  }
}

function NavigationProgressTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();

  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);

  const progressRef = useRef(0);
  const activeRef = useRef(false);
  const trickleRef = useRef<number | null>(null);
  const safetyRef = useRef<number | null>(null);
  const hideRef = useRef<number | null>(null);
  const resetRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (trickleRef.current !== null) {
      window.clearInterval(trickleRef.current);
      trickleRef.current = null;
    }

    if (safetyRef.current !== null) {
      window.clearTimeout(safetyRef.current);
      safetyRef.current = null;
    }

    if (hideRef.current !== null) {
      window.clearTimeout(hideRef.current);
      hideRef.current = null;
    }

    if (resetRef.current !== null) {
      window.clearTimeout(resetRef.current);
      resetRef.current = null;
    }
  }, []);

  const done = useCallback(() => {
    if (!activeRef.current) {
      return;
    }

    activeRef.current = false;
    clearTimers();
    progressRef.current = 1;
    setProgress(1);

    hideRef.current = window.setTimeout(() => {
      hideRef.current = null;
      setVisible(false);

      resetRef.current = window.setTimeout(() => {
        resetRef.current = null;
        progressRef.current = 0;
        setProgress(0);
      }, RESET_DELAY_MS);
    }, DONE_HOLD_MS);
  }, [clearTimers]);

  const start = useCallback(() => {
    if (activeRef.current) {
      return;
    }

    clearTimers();
    activeRef.current = true;
    progressRef.current = INITIAL_PROGRESS;
    setProgress(INITIAL_PROGRESS);
    setVisible(true);

    trickleRef.current = window.setInterval(() => {
      const remaining = MAX_PROGRESS - progressRef.current;

      if (remaining <= 0) {
        return;
      }

      progressRef.current = Math.min(
        MAX_PROGRESS,
        progressRef.current + Math.max(remaining * 0.15, 0.006),
      );
      setProgress(progressRef.current);
    }, TRICKLE_INTERVAL_MS);

    safetyRef.current = window.setTimeout(() => {
      safetyRef.current = null;
      done();
    }, SAFETY_TIMEOUT_MS);
  }, [clearTimers, done]);

  const routeKey = `${pathname}?${search}`;
  const previousRouteRef = useRef(routeKey);

  useEffect(() => {
    if (previousRouteRef.current === routeKey) {
      return;
    }

    previousRouteRef.current = routeKey;
    done();
  }, [done, routeKey]);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) {
        return;
      }

      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }

      const target = event.target;

      if (!(target instanceof Element)) {
        return;
      }

      const anchor = target.closest("a");

      if (!(anchor instanceof HTMLAnchorElement)) {
        return;
      }

      if (isNavigableAnchor(anchor)) {
        start();
      }
    };

    const handlePopState = () => start();

    document.addEventListener("click", handleClick, true);
    window.addEventListener("popstate", handlePopState);

    return () => {
      document.removeEventListener("click", handleClick, true);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [start]);

  useEffect(() => clearTimers, [clearTimers]);

  return <TopProgressBar progress={progress} visible={visible} />;
}

export function NavigationProgress() {
  return (
    <Suspense fallback={null}>
      <NavigationProgressTracker />
    </Suspense>
  );
}
