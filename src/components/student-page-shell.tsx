import type { ReactNode } from "react";
import { StudentSidebar } from "@/components/student-sidebar";
import { StudentThemeDecoration } from "@/components/student-theme-scope";
import { cn } from "@/lib/utils";

type StudentNavKey = "learn" | "course-center" | "study-buddy" | "buddy-circle" | "me" | "notifications" | "settings" | "help";

export function StudentPageShell({
  active,
  children,
  contentClassName,
  footer,
  hideBuddyCircleUnread = false,
  hideChangelogUnread = false,
  maxWidthClassName = "max-w-6xl"
}: {
  active: StudentNavKey;
  children: ReactNode;
  contentClassName?: string;
  footer?: ReactNode;
  hideBuddyCircleUnread?: boolean;
  hideChangelogUnread?: boolean;
  maxWidthClassName?: string;
}) {
  return (
    <main className={cn("min-h-dvh bg-mist text-ink lg:grid lg:grid-cols-[260px_minmax(0,1fr)]", footer ? "flex flex-col" : undefined)}>
      <StudentSidebar
        active={active}
        hideBuddyCircleUnread={hideBuddyCircleUnread}
        hideChangelogUnread={hideChangelogUnread}
      />

      <section className={cn("student-theme-content min-w-0 px-5 lg:px-8 xl:px-10", footer ? "flex flex-1 flex-col pb-3 pt-8" : "py-8", contentClassName)}>
        <StudentThemeDecoration />
        <div className={cn("mx-auto w-full", maxWidthClassName)}>{children}</div>
        {footer ? <footer className="mt-auto pt-6">{footer}</footer> : null}
      </section>
    </main>
  );
}
