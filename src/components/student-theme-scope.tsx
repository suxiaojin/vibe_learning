"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { getStudentAnswerThemeStyle, getStudentThemeStyle, getThemeArea, isStudentThemeAnswerPage, type ActiveStudentTheme, type StudentThemeConfig } from "@/lib/student-theme";

type ThemePreference = "system" | "classic" | "static";
const storageKey = "vibe-student-theme-preference";
const context = createContext<{
  config: StudentThemeConfig | null;
  preference: ThemePreference;
  setPreference: (value: ThemePreference) => void;
}>({ config: null, preference: "system", setPreference: () => {} });

export function StudentThemeScope({ children, initialTheme }: { children: ReactNode; initialTheme: ActiveStudentTheme | null }) {
  const pathname = usePathname() ?? "/";
  const area = getThemeArea(pathname);
  const answerPage = isStudentThemeAnswerPage(pathname);
  const [theme, setTheme] = useState(initialTheme);
  const [preference, setPreference] = useState<ThemePreference>("system");

  useEffect(() => {
    const read = () => {
      try {
        const saved = window.localStorage.getItem(storageKey);
        setPreference(saved === "classic" || saved === "static" ? saved : "system");
      } catch { /* Storage is optional. */ }
    };
    read();
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, []);

  useEffect(() => {
    if (!area) return;
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const response = await fetch("/api/student-theme", { cache: "no-store", signal: controller.signal });
        if (response.ok) {
          const nextTheme = await response.json() as ActiveStudentTheme | null;
          if (!controller.signal.aborted) setTheme(nextTheme);
        }
      } catch { /* Retain the last successfully loaded theme during a network failure. */ }
    };
    const onVisibilityChange = () => { if (!document.hidden) void refresh(); };
    void refresh();
    const timer = window.setInterval(onVisibilityChange, 60_000);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [area, pathname]);

  const config = preference !== "classic" && area && theme?.config.areas.includes(area) ? theme.config : null;
  const visibleConfig = config && preference === "static" ? { ...config, motion: false } : config;
  function updatePreference(value: ThemePreference) {
    setPreference(value);
    try { window.localStorage.setItem(storageKey, value); } catch { /* Preference remains valid for this session. */ }
  }

  return (
    <context.Provider value={{ config: answerPage ? null : visibleConfig, preference, setPreference: updatePreference }}>
      <div
        className="contents"
        data-student-theme={visibleConfig ? (answerPage ? "answer" : "active") : undefined}
        data-theme-decoration={answerPage ? undefined : visibleConfig?.decoration}
        style={visibleConfig ? (answerPage ? getStudentAnswerThemeStyle(visibleConfig) : getStudentThemeStyle(visibleConfig)) : undefined}
      >
        {children}
      </div>
    </context.Provider>
  );
}

export function useStudentTheme() { return useContext(context); }

export function StudentThemeGreeting() {
  const { config } = useStudentTheme();
  return config ? <ThemeGreeting config={config} /> : null;
}

export function ThemeGreeting({ config }: { config: StudentThemeConfig }) {
  if (!config.greetingTitle && !config.greetingSubtitle) return null;
  return (
    <div className="student-theme-greeting">
      {config.greetingTitle ? <h2>{config.greetingTitle}</h2> : null}
      {config.greetingSubtitle ? <p>{config.greetingSubtitle}</p> : null}
    </div>
  );
}

export function StudentThemeDecoration() {
  const { config } = useStudentTheme();
  return config ? <ThemeDecoration config={config} /> : null;
}

export function StudentThemePublicBanner() {
  const { config } = useStudentTheme();
  if (!config || (!config.greetingTitle && !config.greetingSubtitle)) return null;
  return <section className="student-theme-public-banner student-theme-content">
    <ThemeDecoration config={config} />
    <ThemeGreeting config={config} />
  </section>;
}

export function ThemeDecoration({ config }: { config: StudentThemeConfig }) {
  if (config.decoration === "none" && !config.backgroundAssetId && !config.yearMark) return null;
  return (
    <div aria-hidden="true" className="student-theme-decoration" data-decoration={config.decoration} data-motion={config.motion ? "on" : "off"}>
      {config.backgroundAssetId ? <div className="student-theme-uploaded-art" /> : null}
      {config.decoration === "fireworks" ? <>
        <div className="student-theme-firework student-theme-firework-large" />
        <div className="student-theme-firework student-theme-firework-small" />
        <div className="student-theme-ribbon" />
        <span className="student-theme-sparkle student-theme-sparkle-a">✦</span>
        <span className="student-theme-sparkle student-theme-sparkle-b">✧</span>
      </> : null}
      {config.decoration === "spring" ? <>
        <span className="student-theme-lantern student-theme-lantern-a" />
        <span className="student-theme-lantern student-theme-lantern-b" />
        <div className="student-theme-ribbon" />
      </> : null}
      {config.decoration === "snow" ? <>
        <span className="student-theme-snow student-theme-snow-a">❄</span>
        <span className="student-theme-snow student-theme-snow-b">❄</span>
        <span className="student-theme-snow student-theme-snow-c">❄</span>
      </> : null}
      {config.yearMark ? <span className="student-theme-year">{config.yearMark} ✦</span> : null}
    </div>
  );
}

export function StudentThemePreferenceSettings() {
  const { preference, setPreference } = useStudentTheme();
  return <section aria-labelledby="theme-preference-heading">
    <h2 id="theme-preference-heading" className="font-semibold text-ink">页面主题</h2>
    <p className="mt-1 text-sm text-slate-500">设置当前浏览器的节日外观与动画偏好。</p>
    <div className="mt-3 flex flex-wrap gap-3">
      {([["system", "跟随系统主题"], ["classic", "使用经典主题"], ["static", "关闭动态特效"]] as const).map(([key, label]) => (
        <label key={key} className="flex items-center gap-2 rounded-xl border border-border-soft bg-surface px-3 py-2 text-sm font-medium">
          <input type="radio" name="student-theme-preference" checked={preference === key} onChange={() => setPreference(key)} />
          {label}
        </label>
      ))}
    </div>
  </section>;
}
