"use client";

import { useEffect, useRef, type RefObject } from "react";

export interface VisibleLoopOptions {
  fpsCap?: number;
}

/**
 * Runs a requestAnimationFrame loop only while the target element is visible
 * in the viewport and the document is not hidden.
 */
export function useVisibleLoop(
  ref: RefObject<HTMLElement | null>,
  frame: (dtSeconds: number) => void,
  options: VisibleLoopOptions = {},
) {
  const frameRef = useRef(frame);
  useEffect(() => {
    frameRef.current = frame;
  });

  const fpsCap = options.fpsCap ?? 0;

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === "undefined") return;

    let rafId = 0;
    let visible = true;
    let lastTime = performance.now();
    let lastDraw = 0;
    const minInterval = fpsCap > 0 ? 1000 / fpsCap : 0;

    const tick = (now: number) => {
      rafId = 0;
      if (!visible || document.hidden) return;

      if (minInterval > 0 && now - lastDraw < minInterval) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      lastDraw = now;
      frameRef.current(dt);
      rafId = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (rafId !== 0 || !visible || document.hidden) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const stop = () => {
      if (rafId === 0) return;
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    };

    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        if (visible) start();
        else stop();
      },
      { threshold: 0.01 },
    );
    observer.observe(el);

    const onVisibilityChange = () => {
      if (document.hidden) stop();
      else start();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    start();

    return () => {
      stop();
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [ref, fpsCap]);
}
