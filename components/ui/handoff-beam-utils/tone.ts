"use client";

import { useEffect, useState } from "react";
import type { BjorkTone } from "./palette";

/** Resolves explicit tone or follows the user's system dark/light preference. */
export function useBjorkTone(explicitTone?: BjorkTone): BjorkTone {
  const [systemTone, setSystemTone] = useState<BjorkTone>("dark");

  useEffect(() => {
    if (explicitTone || typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemTone(mq.matches ? "dark" : "light");
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [explicitTone]);

  return explicitTone ?? systemTone;
}
