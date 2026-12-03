"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpenCheck, Eye, EyeOff, Gift, GraduationCap, Lock, Mail, Sparkles, Trophy, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import { SiteFooterLinks } from "@/components/site-footer-links";
import type { PublicSystemSettings } from "@/lib/system-settings";
import { trialSelectionHref, type TrialCourseSelection } from "@/lib/trial-course-selection";
import { cn } from "@/lib/utils";

const marketingIconMap = {
  book: BookOpenCheck,
  gift: Gift,
  graduation: GraduationCap,
  sparkles: Sparkles,
  trophy: Trophy
};

function VibeTitle({ text, className }: { text: string; className?: string }) {
  const lowerText = text.toLowerCase();
  const target = "vibelearning";
  const index = lowerText.indexOf(target);

  if (index < 0) {
    return <span className={className}>{text}</span>;
  }

  const before = text.slice(0, index);
  const vibe = text.slice(index, index + target.length);
  const after = text.slice(index + target.length);

  return (
    <span className={className}>
      {before}
      <span className="text-[#6d35ff]">{vibe}</span>
      {after}
    </span>
  );
}

function TabButton({
  active,
  children,
  onClick
}: {
  active: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      className={cn(
        "relative h-11 min-w-28 px-4 text-base font-black transition",
        active ? "text-[#2f315f]" : "text-slate-500 hover:text-[#2f315f]"
      )}
      onClick={onClick}
    >
      {children}
      <span
        className={cn(
          "absolute inset-x-4 -bottom-px h-0.5 rounded-full bg-[#6d35ff] transition-opacity",
          active ? "opacity-100" : "opacity-0"
        )}
      />
    </button>
  );
}

function FormField({
  icon,
  id,
  label,
  name,
  placeholder,
  type = "text",
  autoComplete,
  trailing,
  value,
  onChange
}: {
  icon: ReactNode;
  id: string;
  label: string;
  name: string;
  placeholder: string;
  type?: string;
  autoComplete?: string;
  trailing?: ReactNode;
  value?: string;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <label
      htmlFor={id}
      className="grid min-h-[58px] grid-cols-[24px_1fr_auto] items-center gap-3 border border-[#dfe3eb] bg-white px-4 transition focus-within:border-[#6d35ff] focus-within:ring-2 focus-within:ring-[#6d35ff]/10"
    >
      <span className="text-slate-400">{icon}</span>
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-[#5f6474]">{label}</span>
        <input
          id={id}
          name={name}
          type={type}
          className="mt-0.5 h-6 w-full border-none bg-transparent p-0 text-sm text-[#252a3d] outline-none placeholder:text-[#9aa4b7]"
          placeholder={placeholder}
          required
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
        />
      </span>
      {trailing}
    </label>
  );
}

function AgreementLine({
  checked,
  onCheckedChange,
  showForgot = false
}: {
  checked?: boolean;
  onCheckedChange?: (value: boolean) => void;
  showForgot?: boolean;
}) {
  const controlledProps =
    typeof checked === "boolean"
      ? {
          checked,
          onChange: (event: ChangeEvent<HTMLInputElement>) => onCheckedChange?.(event.target.checked)
        }
      : {
          defaultChecked: true
        };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[#444b60]">
      <label className="flex min-h-9 items-center gap-2">
        <input className="size-4 rounded border-slate-300 accent-[#6d35ff]" name="agreement" type="checkbox" required {...controlledProps} />
        <span>
          阅读并同意
          <Link className="mx-1 font-semibold text-[#5d35ff]" href="/user-agreement" target="_blank" rel="noopener noreferrer">
            用户协议
          </Link>
          与
          <Link className="ml-1 font-semibold text-[#5d35ff]" href="/privacy-policy" target="_blank" rel="noopener noreferrer">
            隐私政策
          </Link>
        </span>
      </label>
      {showForgot ? (
        <Link className="min-h-9 font-semibold text-[#5d35ff]" href="/forgot-password">
          忘记密码
        </Link>
      ) : null}
    </div>
  );
}

export function LoginPanel({
  settings,
  error,
  returnTo,
  trialSelection = null
}: {
  settings: Pick<
    PublicSystemSettings,
    "loginMarketingIcon" | "loginMarketingTitle" | "loginMarketingDescription" | "loginWelcomeTitle"
  >;
  error?: string;
  returnTo?: string | null;
  trialSelection?: TrialCourseSelection | null;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"password" | "email">("password");
  const [showPassword, setShowPassword] = useState(false);
  const [emailLoginEmail, setEmailLoginEmail] = useState("");
  const [emailLoginCode, setEmailLoginCode] = useState("");
  const [emailLoginAgreement, setEmailLoginAgreement] = useState(true);
  const [emailLoginStatusText, setEmailLoginStatusText] = useState("");
  const [emailLoginStatusType, setEmailLoginStatusType] = useState<"error" | "success">("success");
  const [emailLoginCooldown, setEmailLoginCooldown] = useState(0);
  const [sendingEmailCode, setSendingEmailCode] = useState(false);
  const [submittingEmailLogin, setSubmittingEmailLogin] = useState(false);
  const MarketingIcon = marketingIconMap[settings.loginMarketingIcon as keyof typeof marketingIconMap] || Gift;

  useEffect(() => {
    if (emailLoginCooldown <= 0) {
      return;
    }
    const timer = window.setTimeout(() => setEmailLoginCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [emailLoginCooldown]);

  function showEmailLoginError(message: string) {
    setEmailLoginStatusType("error");
    setEmailLoginStatusText(message);
  }

  function showEmailLoginSuccess(message: string) {
    setEmailLoginStatusType("success");
    setEmailLoginStatusText(message);
  }

  async function sendEmailLoginCode() {
    if (!emailLoginEmail.trim()) {
      showEmailLoginError("请先填写账号邮箱。");
      return;
    }

    setSendingEmailCode(true);
    try {
      const response = await fetch("/api/auth/email-code/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailLoginEmail, purpose: "login" })
      });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        data?: { message?: string; cooldownSeconds?: number };
        error?: { message?: string; waitSeconds?: number };
      } | null;

      if (!response.ok || !payload?.ok) {
        if (typeof payload?.error?.waitSeconds === "number") {
          setEmailLoginCooldown(payload.error.waitSeconds);
        }
        showEmailLoginError(payload?.error?.message || "验证码发送失败，请稍后再试。");
        return;
      }

      setEmailLoginCooldown(payload.data?.cooldownSeconds || 60);
      showEmailLoginSuccess(payload.data?.message || "验证码已发送，请查收邮箱。");
    } catch {
      showEmailLoginError("验证码发送失败，请检查网络后重试。");
    } finally {
      setSendingEmailCode(false);
    }
  }

  async function submitEmailLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!emailLoginAgreement) {
      showEmailLoginError("请先同意用户协议和隐私政策。");
      return;
    }

    setSubmittingEmailLogin(true);
    try {
      const response = await fetch("/api/auth/email-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: emailLoginEmail,
          emailCode: emailLoginCode,
          agreement: emailLoginAgreement,
          trialSelection,
          returnTo
        })
      });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        data?: { message?: string; redirectTo?: string };
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.ok) {
        showEmailLoginError(payload?.error?.message || "登录失败，请稍后再试。");
        return;
      }

      showEmailLoginSuccess("登录成功，正在进入系统。");
      router.push(payload.data?.redirectTo || "/learn");
    } catch {
      showEmailLoginError("登录失败，请检查网络后重试。");
    } finally {
      setSubmittingEmailLogin(false);
    }
  }

  return (
    <div className="flex min-h-full flex-col bg-white">
      <div className="flex min-h-[88px] items-center gap-5 bg-[#f4f6fa] px-8 py-4">
        <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white text-[#6d35ff] shadow-sm">
          <MarketingIcon size={32} strokeWidth={1.8} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-black text-[#181b2f]">{settings.loginMarketingTitle}</p>
          <p className="mt-1 line-clamp-2 text-sm font-medium text-[#202438]">{settings.loginMarketingDescription}</p>
        </div>
        <Link className="shrink-0 text-sm font-bold text-[#5d35ff] transition hover:text-[#3f22c8]" href={trialSelectionHref("/register", trialSelection, undefined, returnTo)}>
          注册
        </Link>
      </div>

      <div className="mx-auto flex w-full max-w-[520px] flex-1 flex-col px-6 py-6 sm:px-10">
        <h1 className="text-center text-[clamp(28px,3vw,42px)] font-black leading-tight text-[#292b52]">
          <VibeTitle className="whitespace-nowrap" text={settings.loginWelcomeTitle} />
        </h1>

        <div className="mt-5 flex justify-center gap-8 border-b border-transparent" role="tablist" aria-label="登录方式">
          <TabButton active={tab === "password"} onClick={() => setTab("password")}>
            密码登录
          </TabButton>
          <TabButton active={tab === "email"} onClick={() => setTab("email")}>
            邮箱登录
          </TabButton>
        </div>

        {error ? <p className="mt-5 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</p> : null}

        {tab === "password" ? (
          <form action="/api/auth/login" method="post" className="mt-10 grid gap-9">
            {returnTo && <input name="returnTo" type="hidden" value={returnTo} />}
            {trialSelection && <>
              <input name="trialRegion" type="hidden" value={trialSelection.regionId} />
              <input name="trialMajor" type="hidden" value={trialSelection.majorId} />
              {trialSelection.publicSubjectId && <input name="trialSubject" type="hidden" value={trialSelection.publicSubjectId} />}
            </>}
            <div className="grid gap-9">
              <FormField
                autoComplete="username"
                icon={<UserRound size={19} />}
                id="username"
                label="账号名/邮箱"
                name="username"
                placeholder="账号名或邮箱地址"
              />
              <FormField
                autoComplete="current-password"
                icon={<Lock size={19} />}
                id="password"
                label="密码"
                name="password"
                placeholder="请输入登录密码"
                type={showPassword ? "text" : "password"}
                trailing={
                  <button
                    aria-label={showPassword ? "隐藏密码" : "显示密码"}
                    className="grid size-10 place-items-center text-slate-500 transition hover:text-[#5d35ff]"
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                }
              />
            </div>

            <AgreementLine showForgot />

            <button
              className="flex min-h-[54px] w-full items-center justify-center bg-[#8d7cf5] text-xl font-black text-white transition hover:bg-[#745df0]"
              type="submit"
            >
              登录
            </button>
          </form>
        ) : (
          <form className="mt-10 grid gap-5" onSubmit={submitEmailLogin}>
            <FormField
              autoComplete="email"
              icon={<Mail size={19} />}
              id="email-login"
              label="账号邮箱"
              name="email"
              placeholder="账号邮箱"
              type="email"
              value={emailLoginEmail}
              onChange={(event) => setEmailLoginEmail(event.target.value)}
            />
            <div className="grid min-h-[50px] grid-cols-[1fr_118px] overflow-hidden border border-[#d1d8e6] bg-white">
              <input
                className="min-w-0 border-none px-4 text-sm outline-none placeholder:text-[#9aa4b7]"
                autoComplete="one-time-code"
                inputMode="numeric"
                maxLength={4}
                name="emailCode"
                pattern="[0-9]{4}"
                placeholder="验证码"
                required
                value={emailLoginCode}
                onChange={(event) => setEmailLoginCode(event.target.value.replace(/\D/g, "").slice(0, 4))}
              />
              <button
                className="border-l border-[#d1d8e6] text-sm font-black text-[#6d35ff] transition hover:bg-[#f7f4ff] disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
                disabled={sendingEmailCode || emailLoginCooldown > 0}
                type="button"
                onClick={sendEmailLoginCode}
              >
                {emailLoginCooldown > 0 ? `${emailLoginCooldown}s` : sendingEmailCode ? "发送中" : "获取验证码"}
              </button>
            </div>

            {emailLoginStatusText ? (
              <p
                className={cn(
                  "px-4 py-3 text-sm font-semibold",
                  emailLoginStatusType === "success" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
                )}
              >
                {emailLoginStatusText}
              </p>
            ) : null}

            <AgreementLine checked={emailLoginAgreement} onCheckedChange={setEmailLoginAgreement} />
            <button
              className="flex min-h-[54px] w-full items-center justify-center rounded-lg bg-[#6d28f4] text-xl font-black text-white transition hover:bg-[#5920cf] disabled:cursor-not-allowed disabled:bg-slate-400"
              disabled={submittingEmailLogin}
              type="submit"
            >
              {submittingEmailLogin ? "登录中" : "登录"}
            </button>
          </form>
        )}
      </div>
      <footer className="px-4 pb-3">
        <SiteFooterLinks />
      </footer>
    </div>
  );
}
