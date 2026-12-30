"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpenText, Check, ChevronDown, Lock, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { getLearningPathTheme, getLearningPathThemeStyle } from "@/lib/learning-path-theme";
import { withCoursePreview } from "@/lib/course-preview";
import { StudentThemeGreeting, useStudentTheme } from "@/components/student-theme-scope";

type PathPoint = {
  id: string;
  title: string;
  questionCount: number;
  status: "locked" | "unlocked" | "passed";
};

export type PathCourse = {
  id: string;
  name: string;
  courseType: "public_subject" | "major";
};

type CourseSwitcherProps = {
  activeCourseId: string;
  courses: PathCourse[];
};

type LearningPathProps = {
  course: {
    id: string;
    title: string;
    courseType: "public_subject" | "major";
  };
  initialPointId?: string;
  guestMode?: boolean;
  preview?: string;
  themeKey?: string;
  path: {
    passedCount: number;
    points: PathPoint[];
  };
};

const text = {
  back: "\u8fd4\u56de",
  guide: "\u6307\u5357",
  myCourses: "\u6211\u7684\u8bfe\u7a0b",
  passed: "\u5df2\u901a\u8fc7",
  start: "\u5f00\u59cb",
  questions: "\u9898"
} as const;

export function LearningPath({ course, initialPointId, guestMode = false, preview, path, themeKey }: LearningPathProps) {
  const theme = getLearningPathTheme(themeKey);
  const themed = Boolean(useStudentTheme().config);
  const firstActivePoint = useMemo(
    () =>
      path.points.find((point) => point.id === initialPointId && point.status !== "locked") ||
      path.points.find((point) => point.status === "unlocked") ||
      path.points.find((point) => point.status !== "locked") ||
      path.points[0],
    [initialPointId, path.points]
  );
  const [activePointId, setActivePointId] = useState(firstActivePoint?.id || "");

  const activePoint = path.points.find((point) => point.id === activePointId) || firstActivePoint;

  useEffect(() => {
    setActivePointId(firstActivePoint?.id || "");
  }, [firstActivePoint?.id]);

  useEffect(() => {
    if (!firstActivePoint?.id) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      const element = document.getElementById(`point-${firstActivePoint.id}`);
      if (!element) return;
      const bounds = element.getBoundingClientRect();
      if (themed && bounds.top >= 160 && bounds.bottom <= window.innerHeight) return;
      element.scrollIntoView({ block: "center" });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [firstActivePoint?.id, themed]);

  useEffect(() => {
    function updateActivePoint() {
      let nextId = activePointId;
      let bestDistance = Number.POSITIVE_INFINITY;

      for (const point of path.points) {
        const element = document.getElementById(`point-${point.id}`);
        if (!element) {
          continue;
        }
        const rect = element.getBoundingClientRect();
        const distance = Math.abs(rect.top - 260);
        if (rect.top < window.innerHeight * 0.75 && distance < bestDistance) {
          bestDistance = distance;
          nextId = point.id;
        }
      }

      if (nextId !== activePointId) {
        setActivePointId(nextId);
      }
    }

    updateActivePoint();
    window.addEventListener("scroll", updateActivePoint, { passive: true });
    return () => window.removeEventListener("scroll", updateActivePoint);
  }, [activePointId, path.points]);

  return (
    <div className="mx-auto max-w-2xl student-theme-challenge" style={{ ...getLearningPathThemeStyle(theme.key), paddingBottom: "max(6rem, calc(100vh - 20rem))" }}>
      <StudentThemeGreeting />
      <section className="sticky top-0 z-30 -mx-5 bg-mist/95 px-5 pb-4 pt-6 backdrop-blur">
        <div className="student-theme-challenge-header rounded-panel border-b-8 border-[var(--challenge-strong)] bg-[var(--challenge-primary)] p-4 text-white shadow-card">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <Link className={cn("mb-1 inline-flex max-w-full items-center gap-2 text-sm font-semibold hover:text-white", theme.key === "default" ? "text-white/85" : "text-white")} href={withCoursePreview(`/learn/stages?course=${course.courseType}`, preview)}>
                <ArrowLeft size={18} />
                <span className="min-w-0 truncate">{course.title}</span>
              </Link>
              <h1 className="max-w-full break-words text-2xl font-bold leading-tight">{activePoint?.title || course.title}</h1>
            </div>
            {activePoint ? (
              <Link
                className={cn("inline-flex min-h-14 shrink-0 items-center gap-2 rounded-xl border border-white/25 border-b-4 border-b-black/10 px-4 text-sm font-semibold text-white transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40", theme.key === "default" ? "bg-white/10 hover:bg-white/15" : "bg-black/10 hover:bg-black/15")}
                href={withCoursePreview(`/learn/${activePoint.id}/guide`, preview)}
              >
                <BookOpenText size={22} />
                {text.guide}
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      <section className="mt-8">
        <div className="mb-8 flex items-center gap-4 text-slate-400">
          <div className="h-px flex-1 bg-slate-200" />
          <div className="text-center">
            <p className="text-xs font-semibold text-slate-400">{"\u7ae0\u8282\u5173\u5361"}</p>
            <h2 className="mt-1 text-lg font-semibold text-slate-500">{course.title}</h2>
            <p className="mt-1 text-xs font-semibold">{path.passedCount}/{path.points.length} {text.passed}</p>
          </div>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <div className="relative mx-auto flex max-w-md flex-col items-center gap-9">
          {path.points.map((point, index) => {
            const locked = point.status === "locked";
            const offset = index % 4 === 1 ? "-translate-x-12" : index % 4 === 2 ? "translate-x-12" : "";
            return (
              <div id={`point-${point.id}`} key={point.id} className={cn("relative flex w-full scroll-mt-48 justify-center", offset)}>
                {index < path.points.length - 1 ? <div className="absolute left-1/2 top-20 h-12 w-1 -translate-x-1/2 rounded-full bg-slate-200" /> : null}
                <Link
                  href={withCoursePreview(locked ? "/learn" : guestMode ? `/learn/guest/${point.id}` : `/learn/${point.id}`, preview)}
                  prefetch={guestMode ? false : undefined}
                  aria-disabled={guestMode && locked ? true : undefined}
                  tabIndex={guestMode && locked ? -1 : undefined}
                  onClick={guestMode && locked ? (event) => event.preventDefault() : undefined}
                  className={cn("group relative flex flex-col items-center text-center", locked && "cursor-not-allowed")}
                >
                  {point.status === "unlocked" ? (
                    <span
                      className="mb-3 animate-bounce rounded-xl border border-border-soft border-b-4 border-b-slate-300 bg-surface px-5 py-2 text-base font-semibold text-warning"
                      style={{ animationDuration: "1.8s" }}
                    >
                      {text.start}
                    </span>
                  ) : null}
                  <span
                    className={cn(
                      "grid size-20 place-items-center rounded-full border-b-8 text-white transition",
                      point.status === "passed" && "border-[var(--challenge-strong)] bg-[var(--challenge-primary)]",
                      point.status === "unlocked" && "border-[var(--challenge-strong)] bg-[var(--challenge-primary)] group-hover:-translate-y-1",
                      locked && "border-slate-300 bg-slate-200 text-slate-400",
                      activePoint?.id === point.id && (locked ? "ring-8 ring-slate-200" : "ring-8 ring-[var(--challenge-ring)]")
                    )}
                  >
                    {locked ? <Lock size={30} /> : point.status === "passed" ? <Check size={34} strokeWidth={4} /> : <Sparkles size={32} />}
                  </span>
                  <span className="mt-3 max-w-56 rounded-xl border border-border-soft bg-surface px-4 py-2 text-sm font-semibold text-ink shadow-sm">
                    {point.title}
                  </span>
                  <span className="mt-1 text-xs font-semibold text-slate-400">{point.questionCount} {text.questions}</span>
                </Link>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function LearningCourseSwitcher({ activeCourseId, courses }: CourseSwitcherProps) {
  const activeCourse = courses.find((course) => course.id === activeCourseId) || courses[0] || null;

  if (!activeCourse) {
    return null;
  }

  return (
    <div className="group relative">
      <button
        aria-haspopup="menu"
        className="inline-flex min-h-14 w-44 max-w-full items-center justify-between gap-2 rounded-xl border border-border-soft bg-surface px-4 text-sm font-semibold text-slate-700 shadow-card transition hover:-translate-y-0.5 hover:border-teal/40 hover:text-teal"
        type="button"
        title={activeCourse.name}
      >
        <span className="min-w-0 truncate">{activeCourse.name}</span>
        <ChevronDown className="shrink-0 transition group-hover:rotate-180 group-focus-within:rotate-180" size={18} />
      </button>

      <div className="invisible absolute left-0 top-full z-50 w-64 pt-2 opacity-0 transition duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
        <div className="overflow-hidden rounded-panel border border-border-soft bg-surface text-ink shadow-popover">
          <div className="border-b border-border-soft px-5 py-3">
            <p className="text-sm font-semibold text-slate-500">{text.myCourses}</p>
          </div>
          <div className="py-2">
            {courses.map((course) => {
              const active = course.id === activeCourse.id;
              return (
                <Link
                  key={course.id}
                  className={cn(
                    "flex min-h-14 items-center gap-3 px-5 py-3 text-left transition hover:bg-teal/5",
                    active && "bg-teal/5 text-teal"
                  )}
                  href={`/learn?course=${encodeURIComponent(course.id)}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{course.name}</span>
                  </span>
                  {active ? <Check className="shrink-0" size={18} strokeWidth={4} /> : null}
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
