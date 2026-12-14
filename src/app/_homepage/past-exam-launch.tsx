"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ProjectPurchaseFeedback } from "@/components/ai-study/project-purchase-feedback";
import { usePastExamPurchase } from "@/app/mock-tests/special/use-past-exam-purchase";
import type { PastExamEntry, PastExamOffer } from "@/lib/past-exam-purchase";

export function PastExamLaunch({ children }: {
  children: (props: { pendingId: string | null; openPaper: (id: string) => Promise<void> }) => ReactNode;
}) {
  const router = useRouter();
  const noticeRef = useRef<HTMLDialogElement>(null);
  const [notice, setNotice] = useState<"login" | "mismatch" | "account-unavailable" | "error" | null>(null);
  const [errorText, setErrorText] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [accountPaper, setAccountPaper] = useState<{ offer: PastExamOffer; courseKey: "major" | "public_subject"; entry?: PastExamEntry } | null>(null);

  useEffect(() => {
    if (notice && !noticeRef.current?.open) noticeRef.current?.showModal();
    if (!notice && noticeRef.current?.open) noticeRef.current.close();
  }, [notice]);

  async function openPaper(id: string) {
    if (pendingId) return;
    setPendingId(id);
    try {
      const response = await fetch(`/api/homepage/past-exams/${encodeURIComponent(id)}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message || "题库暂不可用，请稍后重试。");
      if (payload.data.action === "guest") router.push(`/past-exams/guest/${encodeURIComponent(id)}`);
      else if (payload.data.action === "login" || payload.data.action === "mismatch" || payload.data.action === "account-unavailable") setNotice(payload.data.action);
      else if (payload.data.action === "account" && payload.data.offer) setAccountPaper(payload.data);
      else throw new Error("题库暂不可用，请稍后重试。");
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "题库暂不可用，请稍后重试。");
      setNotice("error");
    } finally { setPendingId(null); }
  }

  return (
    <>
      {children({ pendingId, openPaper })}
      <dialog ref={noticeRef} onClose={() => setNotice(null)} onClick={(event) => { if (event.target === event.currentTarget) noticeRef.current?.close(); }}
        className="m-auto w-[calc(100%_-_2rem)] max-w-md rounded-xl border border-slate-200 bg-white p-6 text-ink shadow-xl backdrop:bg-black/40" aria-labelledby="homepage-paper-notice-title">
        <h2 id="homepage-paper-notice-title" className="text-lg font-bold">{notice === "login" ? "登录后打开题库" : notice === "mismatch" ? "题库不属于当前学习方案" : "题库暂不可用"}</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">{notice === "login" ? "该题库需要您先登录才能打开" : notice === "mismatch" ? "该题库不属于您的当前学习方案，请前往课程中心查看。" : notice === "account-unavailable" ? "该题库暂未在课程中心开放，请前往课程中心查看。" : errorText}</p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" className="secondary-button px-4" onClick={() => noticeRef.current?.close()}>取消</button>
          {notice === "login" ? <>
            <Link className="secondary-button px-4" href="/register?returnTo=%2Fcourse-center%3Fsetup%3D1">注册</Link>
            <Link className="primary-button px-4" href="/login?returnTo=%2Fcourse-center%3Fsetup%3D1">登录</Link>
          </> : notice === "mismatch" || notice === "account-unavailable" ? <Link className="primary-button px-4" href="/course-center">课程中心</Link> : null}
        </div>
      </dialog>
      {accountPaper ? <AccountPaperLaunch {...accountPaper} onClose={() => setAccountPaper(null)} /> : null}
    </>
  );
}

export function PastExamLaunchButton({ paperId }: { paperId: string }) {
  return (
    <PastExamLaunch>{({ pendingId, openPaper }) => (
      <button type="button" className="primary-button self-start whitespace-nowrap" disabled={Boolean(pendingId)}
        aria-busy={pendingId === paperId} onClick={() => openPaper(paperId)}>
        {pendingId === paperId ? "打开中…" : "在线答题"}
      </button>
    )}</PastExamLaunch>
  );
}

function AccountPaperLaunch({ offer, courseKey, entry, onClose }: {
  offer: PastExamOffer; courseKey: "major" | "public_subject"; entry?: PastExamEntry; onClose: () => void;
}) {
  const started = useRef(false);
  const purchase = usePastExamPurchase(offer, courseKey, entry);
  useEffect(() => {
    if (!started.current) { started.current = true; purchase.open(); }
  }, []);
  return <ProjectPurchaseFeedback {...purchase.dialogProps} onClose={() => { purchase.dialogProps.onClose(); onClose(); }} />;
}
