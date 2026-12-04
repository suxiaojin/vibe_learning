"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { PastExamEntry, PastExamOffer } from "@/lib/past-exam-purchase";

export function usePastExamPurchase(paper: { id: string; title: string; diamondPrice: number; purchased: boolean }, courseKey: string, entry?: PastExamEntry) {
  const router = useRouter();
  const busy = useRef(false);
  const [offer, setOffer] = useState(paper);
  const [confirmation, setConfirmation] = useState(false);
  const [error, setError] = useState("");
  const [phase, setPhase] = useState<"idle" | "request" | "opening">("idle");
  const [navigationPending, startNavigation] = useTransition();
  const pending = phase !== "idle";

  useEffect(() => {
    if (phase !== "opening" || navigationPending) return;
    // A successful navigation removes this row. If it stays mounted, allow another attempt.
    busy.current = false;
    setConfirmation(false);
    setPhase("idle");
  }, [phase, navigationPending]);

  function open() {
    if (busy.current) return;
    setError("");
    if (offer.diamondPrice > 0 && !offer.purchased) setConfirmation(true);
    else void submit(false);
  }
  function close() {
    if (busy.current) return;
    setConfirmation(false);
    setError("");
  }
  async function submit(confirmed: boolean) {
    if (busy.current) return;
    busy.current = true;
    setPhase("request");
    setError("");
    try {
      const response = await fetch(`/api/mock-tests/past/${encodeURIComponent(paper.id)}/purchase`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseKey,
          entry,
          expectedDiamondPrice: offer.diamondPrice,
          confirmed
        })
      });
      const payload = await response.json().catch(() => null) as { ok?: boolean; data?: { offer?: PastExamOffer }; error?: { code?: string; message?: string } } | null;
      const next = payload?.data?.offer;
      if (response.status === 409 && next) {
        setOffer(next);
        setConfirmation(next.requiresPurchase);
      }
      if (!response.ok || !payload?.ok || !next) throw new Error(payload?.error?.message || "题库打开失败，请稍后重试。");
      setOffer(next);
      setPhase("opening");
      startNavigation(() => {
        router.push(next.href);
        if (next.purchased && !offer.purchased) router.refresh();
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "题库打开失败，请稍后重试。");
      busy.current = false;
      setPhase("idle");
    }
  }
  return { open, offer, pending, dialogProps: {
    error, pending, onClose: close,
    pendingLabel: phase === "opening" ? "正在打开题库…" : "购买中…",
    confirmation: confirmation ? { title: offer.title, diamondPrice: offer.diamondPrice, onConfirm: () => { void submit(true); } } : undefined
  } };
}
