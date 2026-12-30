"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BuddyPostImageDto } from "@/lib/buddy-post-rich-content";
import { cn } from "@/lib/utils";

export function BuddyPostImages({ images = [] }: { images?: BuddyPostImageDto[] }) {
  const [selected, setSelected] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const current = selected === null ? null : images[selected];
  useEffect(() => {
    if (!current) return;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, [Boolean(current)]);
  if (!images.length) return null;
  return <>
    <div className={cn("grid max-w-[500px] gap-2", images.length === 1 ? "grid-cols-1" : images.length === 2 || images.length === 4 ? "grid-cols-2" : "grid-cols-3")}>
      {images.map((image, index) => <button key={image.id} type="button" aria-label={`查看图片 ${index + 1}`} className={cn("min-w-0 overflow-hidden rounded-xl bg-slate-100 transition hover:opacity-90", images.length > 1 && "aspect-square")} onClick={() => setSelected(index)}><img loading="lazy" src={image.url} alt={`帖子图片 ${index + 1}`} width={image.width} height={image.height} className={cn("w-full object-cover", images.length === 1 ? "max-h-[420px] w-auto object-contain" : "h-full")} /></button>)}
    </div>
    {current && <dialog ref={dialogRef} aria-label="帖子图片预览" className="fixed inset-0 m-auto max-h-none max-w-none overflow-hidden border-0 bg-transparent p-0 backdrop:bg-slate-950/85" onCancel={(event) => { event.preventDefault(); setSelected(null); }} onClick={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
      <div className="relative flex max-h-[92dvh] w-[min(94vw,1100px)] items-center justify-center px-10 py-8">
        <button aria-label="关闭图片预览" type="button" onClick={() => setSelected(null)} className="absolute right-1 top-1 grid size-10 place-items-center rounded-full bg-slate-900/70 text-white"><X size={24} /></button>
        <img src={current.url} alt={`帖子图片 ${(selected ?? 0) + 1}`} className="max-h-[78dvh] max-w-full rounded-lg object-contain" />
        {images.length > 1 && <><button aria-label="上一张" type="button" onClick={() => setSelected(((selected ?? 0) + images.length - 1) % images.length)} className="absolute left-0 grid size-10 place-items-center rounded-full bg-slate-900/70 text-white"><ChevronLeft size={24} /></button><button aria-label="下一张" type="button" onClick={() => setSelected(((selected ?? 0) + 1) % images.length)} className="absolute right-0 grid size-10 place-items-center rounded-full bg-slate-900/70 text-white"><ChevronRight size={24} /></button><span className="absolute bottom-1 text-sm text-white">{(selected ?? 0) + 1} / {images.length}</span></>}
      </div>
    </dialog>}
  </>;
}
