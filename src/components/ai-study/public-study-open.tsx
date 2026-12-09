"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PublicStudyKind } from "@/lib/public-study-entry";

export function usePublicStudyOpen(kind: PublicStudyKind, id: string) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [notice, setNotice] = useState<"login" | "setup" | "mismatch" | "unavailable" | null>(null);
  const [href, setHref] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (notice && !ref.current?.open) ref.current?.showModal();
    if (!notice && ref.current?.open) ref.current.close();
  }, [notice]);
  async function open() {
    if (pending) return;
    setPending(true);
    try {
      const response = await fetch(`/api/study-buddy/public-access/${kind}/${encodeURIComponent(id)}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !["open", "login", "setup", "mismatch", "unavailable"].includes(data.action) || typeof data.href !== "string") throw new Error();
      setHref(data.href);
      if (data.action === "open") router.push(data.href);
      else setNotice(data.action);
    } catch { setNotice("unavailable"); }
    finally { setPending(false); }
  }
  const target = encodeURIComponent(href);
  const dialog = <dialog ref={ref} onClose={() => setNotice(null)} onClick={(event) => { if (event.target === event.currentTarget) ref.current?.close(); }}
    className="m-auto w-[calc(100%_-_2rem)] max-w-md rounded-xl border border-slate-200 bg-white p-6 text-ink shadow-xl backdrop:bg-black/40" aria-label="资料访问提示">
    <h2 className="text-lg font-bold">{notice === "login" ? "登录后打开资料" : notice === "setup" ? "请先设置学习方案" : notice === "mismatch" ? "资料不在当前学习方案范围内" : "资料暂不可用"}</h2>
    <p className="mt-3 text-sm text-slate-600">{notice === "login" ? "该资料需要先登录或注册，登录后可查看购买信息。" : notice === "setup" ? "请先设置学习方案，再查看这份资料。" : notice === "mismatch" ? "请前往学习搭子查看当前学习方案可用的资料。" : "资料可能已下架，请稍后重试。"}</p>
    <div className="mt-6 flex justify-end gap-3">
      <button className="secondary-button px-4" onClick={() => ref.current?.close()} type="button">取消</button>
      {notice === "login" ? <><Link className="secondary-button px-4" href={`/register?returnTo=${target}`}>注册</Link><Link className="primary-button px-4" href={`/login?returnTo=${target}`}>登录</Link></> : null}
      {notice === "setup" ? <Link className="primary-button px-4" href={`/course-center?setup=1&returnTo=${target}`}>设置学习方案</Link> : null}
    </div>
  </dialog>;
  return { open, pending, dialog };
}

export function PublicStudyOpenButton({ kind, id, children, className, label }: {
  kind: PublicStudyKind; id: string; children: ReactNode; className?: string; label?: string;
}) {
  const { open, pending, dialog } = usePublicStudyOpen(kind, id);
  return <><button type="button" className={className} aria-label={label} disabled={pending} onClick={() => void open()}>{children}</button>{dialog}</>;
}
