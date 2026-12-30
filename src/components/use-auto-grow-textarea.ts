"use client";

import { useEffect, useLayoutEffect, type RefObject } from "react";

function resizeTextarea(textarea: HTMLTextAreaElement) {
  if (!textarea.clientWidth) return;
  textarea.style.height = "0px";
  textarea.style.height = `${textarea.scrollHeight}px`;
}

export function useAutoGrowTextarea(ref: RefObject<HTMLTextAreaElement | null>, value: string, active: boolean) {
  useLayoutEffect(() => {
    if (active && ref.current) resizeTextarea(ref.current);
  }, [ref, value, active]);

  useEffect(() => {
    const textarea = active ? ref.current : null;
    if (!textarea) return;
    const frame = requestAnimationFrame(() => resizeTextarea(textarea));
    let width = textarea.clientWidth;
    const resizeOnWidthChange = () => {
      const nextWidth = textarea.clientWidth;
      if (nextWidth === width) return;
      width = nextWidth;
      resizeTextarea(textarea);
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resizeOnWidthChange);
    observer?.observe(textarea);
    window.addEventListener("resize", resizeOnWidthChange);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", resizeOnWidthChange);
    };
  }, [ref, active]);
}
