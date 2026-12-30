"use client";

import Link from "next/link";
import { Bell, HelpCircle, Home, Settings } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function StudentMoreMenu({ active, guest, icon, unreadChangelog }: {
  active: boolean;
  guest: boolean;
  icon: ReactNode;
  unreadChangelog: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  function close() {
    setOpen(false);
    setPinned(false);
  }

  useEffect(() => {
    if (!open) return;
    function dismissOutside(event: Event) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
        setPinned(false);
      }
    }
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("focusin", dismissOutside);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("focusin", dismissOutside);
    };
  }, [open]);

  const itemClassName = "flex w-full items-center gap-3 px-5 py-3 text-left text-sm font-semibold text-slate-600 hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none";

  return (
    <div
      className="relative"
      ref={rootRef}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setOpen(true);
      }}
      onPointerLeave={() => {
        if (!pinned && !rootRef.current?.contains(document.activeElement)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          close();
          buttonRef.current?.focus();
        }
      }}
    >
      <button
        ref={buttonRef}
        aria-label={unreadChangelog ? "更多，有未读更新日志" : "更多"}
        aria-expanded={open}
        aria-controls={menuId}
        className={cn(
          "flex min-h-[52px] w-full items-center gap-3 rounded-2xl border px-4 text-left text-base font-semibold transition",
          active ? "border-teal/30 bg-teal/10 text-teal shadow-[0_10px_26px_rgba(31,157,138,0.10)]" : "border-transparent text-slate-600 hover:bg-slate-100 hover:text-ink",
          open && !active && "bg-slate-100 text-ink"
        )}
        type="button"
        onClick={() => {
          if (pinned) close();
          else {
            setOpen(true);
            setPinned(true);
          }
        }}
      >
        <span className="relative grid size-7 place-items-center">
          {icon}
          {unreadChangelog ? <span aria-hidden="true" className="absolute right-0 top-0 size-2 rounded-full bg-coral ring-2 ring-white" /> : null}
        </span>
        更多
      </button>

      <div id={menuId} hidden={!open} className="absolute bottom-0 left-full z-50 w-56 pl-2">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white py-2 shadow-[0_8px_28px_rgba(15,23,42,0.16)]">
          {!guest ? <>
            <div className="border-b border-slate-200 px-5 py-3">
              <p className="text-sm font-semibold text-slate-700">更多功能</p>
              <p className="mt-1 text-xs font-medium text-slate-400">通知、设置和帮助中心</p>
            </div>
            <Link className={itemClassName} href="/notifications" onClick={close}><Bell size={18} />通知</Link>
            <Link className={itemClassName} href="/settings?tab=blocked-users" onClick={close}><Settings size={18} />设置</Link>
          </> : null}
          <Link className={cn(itemClassName, "justify-between")} href="/help" onClick={close}>
            <span className="flex items-center gap-3"><HelpCircle size={18} />帮助中心</span>
            {unreadChangelog ? <span aria-label="有未读更新日志" className="size-2 shrink-0 rounded-full bg-coral" /> : null}
          </Link>
          {!guest ? <Link className={itemClassName} href="/index" prefetch={false} onClick={close}><Home size={18} />网站首页</Link> : null}
        </div>
      </div>
    </div>
  );
}
