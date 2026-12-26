import Link from "next/link";
import { ArrowLeft, BookOpenCheck, Play } from "lucide-react";
import { redirect } from "next/navigation";
import { StudentPageShell } from "@/components/student-page-shell";
import { StudyActivityTracker } from "@/components/study-activity-tracker";
import { CourseKnowledgeMap } from "@/components/course-knowledge-map";
import { getCurrentUser } from "@/lib/auth";
import { readCoursePreview, withCoursePreview } from "@/lib/course-preview";
import { getGuestLearningPath } from "@/lib/guest-learning";
import { getLearningPathThemeStyle } from "@/lib/learning-path-theme";
import { findSyllabusPathSection, getCourseSyllabusOutline, getStudentCourseSyllabusOutline, getSyllabusSectionForStudent } from "@/lib/syllabus-learning";
import { getSystemSettings } from "@/lib/system-settings";

export const dynamic = "force-dynamic";

const text = {
  back: "\u8fd4\u56de",
  guide: "\u6307\u5357",
  important: "\u91cd\u70b9\u5185\u5bb9",
  start: "\u5f00\u59cb\u7ec3\u4e60"
};

export default async function GuidePage({
  params, searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ preview?: string }>;
}) {
  const { id } = await params;
  const preview = readCoursePreview((await searchParams)?.preview)?.key;
  const user = preview ? null : await getCurrentUser();
  const guest = user ? null : await getGuestLearningPath(false, preview);
  const access = user ? await getSyllabusSectionForStudent(user.id, id) : guest && findSyllabusPathSection(guest.groups, id);

  if (!access || access.locked) {
    redirect("/learn");
  }

  const guideContent = access.chapter.description ?? "";
  const showCourseKnowledgeMap = access.course.courseType === "major" && access.course.challengeMode === "course";
  const courseSyllabusOutline = showCourseKnowledgeMap
    ? user ? await getStudentCourseSyllabusOutline(user.id, access.course.id)
      : guest ? await getCourseSyllabusOutline(guest.profile, access.course.id) : null
    : null;
  const settings = await getSystemSettings(["learningPathTheme"]);

  return (
    <StudentPageShell active="learn" maxWidthClassName="max-w-3xl">
      {user && <StudyActivityTracker userId={user.id} />}
      <div style={getLearningPathThemeStyle(settings.learningPathTheme)}>
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-[var(--challenge-accent)]" href={withCoursePreview(`/learn/stages?course=${access.group.key}#chapter-${access.chapter.id}`, preview)}>
          <ArrowLeft size={22} />
          {text.back}
        </Link>

        <section className="mt-5 rounded-panel border border-border-soft/80 bg-surface p-7 shadow-card">
          <div className="flex flex-wrap items-center gap-6">
            <span className="grid size-24 place-items-center rounded-full bg-[var(--challenge-icon-muted)] text-[var(--challenge-primary)]">
              <BookOpenCheck size={44} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--challenge-accent)]">{access.course.title} / {access.chapter.title} / {text.guide}</p>
              <h1 className="mt-2 break-words text-3xl font-bold leading-tight text-ink">{access.section.title}</h1>
              <p className="mt-2 text-base font-medium leading-7 text-slate-500">{access.section.questionCount} 道题</p>
            </div>
          </div>

          <div className="mt-8 border-t border-border-soft pt-7">
            <p className="text-sm font-semibold text-[var(--challenge-accent)]">{text.important}</p>
            {showCourseKnowledgeMap && courseSyllabusOutline?.items.length ? (
              <div className="mt-4">
                <CourseKnowledgeMap
                  selectedGroup={access.group}
                  focusedCourseId={access.course.id}
                  focusedCourseOutline={courseSyllabusOutline.items}
                />
              </div>
            ) : (
              <div className="mt-4 whitespace-pre-wrap text-base font-medium leading-8 text-slate-700">{guideContent}</div>
            )}
          </div>

          <div className="mt-8">
            <Link className="success-button w-52 bg-[var(--challenge-primary)] hover:bg-[var(--challenge-strong)] focus-visible:ring-[var(--challenge-ring)]" href={withCoursePreview(`/learn/${user ? "" : "guest/"}${access.section.id}`, preview)}>
              <Play size={18} />
              {text.start}
            </Link>
          </div>
        </section>
      </div>
    </StudentPageShell>
  );
}
