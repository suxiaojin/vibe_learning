"use client";

import Image from "next/image";
import { X } from "lucide-react";
import { useRef } from "react";
import styles from "./homepage.module.css";

export function HomepageWechatQr({ phone, src }: { phone: string; src: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const phoneRef = useRef<HTMLSpanElement>(null);

  function closePreview() {
    dialogRef.current?.close();
  }

  return (
    <>
      <span ref={phoneRef} className={styles.wechatPhone} tabIndex={0} role="group" aria-label={`微信和电话 ${phone}，悬停或聚焦后查看二维码`}>
        {phone}
        <span className={styles.wechatPopup}>
          <button type="button" aria-haspopup="dialog" aria-label="放大微信客服二维码" onClick={() => dialogRef.current?.showModal()}>
            <Image src={src} alt="微信客服二维码" width={128} height={128} unoptimized />
          </button>
        </span>
      </span>
      <dialog
        ref={dialogRef}
        aria-labelledby="homepage-wechat-qr-title"
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(92vw,560px)] overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-ink shadow-2xl backdrop:bg-slate-950/60 backdrop:backdrop-blur-[2px]"
        onClose={() => phoneRef.current?.focus({ preventScroll: true })}
        onClick={(event) => { if (event.target === event.currentTarget) closePreview(); }}
      >
        <section className="flex max-h-[calc(100dvh-2rem)] min-h-0 flex-col">
          <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-6">
            <h2 className="text-xl font-semibold text-ink" id="homepage-wechat-qr-title">微信客服二维码</h2>
            <button
              aria-label="关闭二维码大图"
              className="grid size-11 shrink-0 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/30"
              title="关闭" type="button" onClick={closePreview}
            >
              <X aria-hidden="true" size={22} />
            </button>
          </header>
          <div className="min-h-0 overflow-auto bg-slate-50 p-4 sm:p-6">
            <img src={src} alt="微信客服二维码大图" className="mx-auto h-auto max-h-[calc(100dvh-10rem)] max-w-full rounded-xl border border-slate-200 bg-white object-contain shadow-sm" />
          </div>
        </section>
      </dialog>
    </>
  );
}
