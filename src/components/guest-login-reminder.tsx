"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { readStudentReturnTo } from "@/lib/trial-course-selection";

const reminderEvent = "vibe:guest-login-reminder";

export function useGuestLoginReminder() {
  const [notice, setNotice] = useState(false);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timeout.current) clearTimeout(timeout.current);
  }, []);

  function remind() {
    window.dispatchEvent(new Event(reminderEvent));
    if (timeout.current) clearTimeout(timeout.current);
    setNotice(true);
    timeout.current = setTimeout(() => setNotice(false), 3500);
  }
  return { notice, remind };
}

export function GuestLoginNotice({ visible, message }: { visible: boolean; message: string }) {
  return <span className={cn("pointer-events-none absolute bottom-full left-1/2 z-40 mb-1 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-white shadow", !visible && "sr-only")} role="status">
    {visible ? message : ""}
  </span>;
}

export function GuestLoginButton({ children, className, label, message, wide = false }: {
  children: ReactNode; className?: string; label?: string; message: string; wide?: boolean;
}) {
  const { notice, remind } = useGuestLoginReminder();
  return (
    <span className={cn("relative inline-flex", wide && "w-full")}>
      <button aria-label={label} className={className} type="button" onClick={remind}>
        {children}
      </button>
      <GuestLoginNotice message={message} visible={notice} />
    </span>
  );
}

export function GuestAccountLinks({ loginHref, registerHref }: { loginHref: string; registerHref: string }) {
  const login = useRef<HTMLAnchorElement>(null);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const returnTo = searchParams.has("preview") ? "/course-center?setup=1" : readStudentReturnTo(search ? `${pathname}?${search}` : pathname);
  const accountHref = (href: string) => returnTo ? `${href}${href.includes("?") ? "&" : "?"}returnTo=${encodeURIComponent(returnTo)}` : href;

  useEffect(() => {
    let animation: Animation | undefined;
    function remind() {
      animation?.cancel();
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      animation = login.current?.animate(reducedMotion
        ? [{ opacity: 1 }, { opacity: 0.65 }, { opacity: 1 }]
        : [{ transform: "translateY(0)" }, { transform: "translateY(-8px)" }, { transform: "translateY(0)" }],
      { duration: 360, easing: "ease-in-out" });
    }
    window.addEventListener(reminderEvent, remind);
    return () => {
      window.removeEventListener(reminderEvent, remind);
      animation?.cancel();
    };
  }, []);

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="游客账号">
      <Link ref={login} className="primary-button min-h-9 px-3 text-sm" href={accountHref(loginHref)} prefetch={false}>登录</Link>
      <Link className="secondary-button min-h-9 px-3 text-sm" href={accountHref(registerHref)} prefetch={false}>注册</Link>
      <Link className="secondary-button min-h-9 px-3 text-sm" href="/index" prefetch={false}>回首页</Link>
    </div>
  );
}
