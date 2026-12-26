"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { isStudyPath, studySecondsSince, STUDY_IDLE_MS, STUDY_PULSE_MS } from "@/lib/study-activity";

// Mount only after the learner has passed the content's access checks. No
// information about keystrokes, answers or browsing history is persisted.
export function StudyActivityTracker({ userId }: { userId: string }) {
  const path = usePathname();
  useEffect(() => {
    if (!path || !isStudyPath(path) || new URLSearchParams(location.search).has("preview")) return;
    let timer: number | undefined;
    let cursor = 0;
    let lastInput = 0;
    let stopped = false;

    function send(seconds: number) {
      if (stopped) return;
      void fetch("/api/learning/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, path, seconds }),
        credentials: "same-origin",
        keepalive: true
      }).then(response => {
        if (response.status === 401 || response.status === 403) {
          stopped = true;
          window.clearInterval(timer);
          timer = undefined;
        }
      }).catch(() => {
        // Never block the learning page or replay stale activity when offline.
      });
    }

    function flush() {
      if (timer === undefined) return;
      const now = performance.now();
      const seconds = studySecondsSince(cursor, lastInput, now);
      if (seconds > 0) send(seconds);
      // Retain subsecond remainders only, never accumulate delayed timer debt.
      cursor = now - (now - cursor) % 1000;
    }

    function pause() {
      flush();
      window.clearInterval(timer);
      timer = undefined;
    }

    function foreground() {
      return document.visibilityState === "visible" && document.hasFocus();
    }

    function tick() {
      if (!foreground() || performance.now() - lastInput >= STUDY_IDLE_MS) pause();
      else flush();
    }

    function interact(event: Event) {
      if (stopped || !event.isTrusted || !foreground()) return;
      const now = performance.now();
      if (now - lastInput >= STUDY_IDLE_MS) pause();
      lastInput = now;
      if (timer !== undefined) return;
      cursor = now;
      send(0);
      timer = window.setInterval(tick, STUDY_PULSE_MS);
    }

    const listeners = new AbortController();
    const options = { signal: listeners.signal, capture: true, passive: true };
    for (const event of ["pointerdown", "keydown", "wheel", "input", "touchmove"]) {
      window.addEventListener(event, interact, options);
    }
    document.addEventListener("visibilitychange", pause, { signal: listeners.signal });
    window.addEventListener("blur", pause, { signal: listeners.signal });
    window.addEventListener("pagehide", pause, { signal: listeners.signal });
    return () => {
      listeners.abort();
      pause();
    };
  }, [path, userId]);
  return null;
}
