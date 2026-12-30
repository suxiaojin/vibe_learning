import { redirect } from "next/navigation";
import { z } from "zod";
import { LearningPath } from "@/components/learning-path";
import { StudentPageShell } from "@/components/student-page-shell";
import { StudentThemeGreeting } from "@/components/student-theme-scope";
import { getCurrentUser } from "@/lib/auth";
import { readCoursePreview, withCoursePreview } from "@/lib/course-preview";
import { getGuestLearningPath } from "@/lib/guest-learning";
import { tryClaimGuestLearning } from "@/lib/guest-learning-claim";
import { isHenanThreeYearMath } from "@/lib/henan-math-past-exams";
import { prisma } from "@/lib/prisma";
import { getStudentLearningPath, selectSyllabusPathGroup, type SyllabusPathGroup } from "@/lib/syllabus-learning";
import { getSystemSettings } from "@/lib/system-settings";

export const dynamic = "force-dynamic";

const text = {
  empty: "\u5f53\u524d\u6ca1\u6709\u5df2\u53d1\u5e03\u7684\u95ef\u5173\u5185\u5bb9\u3002",
  henanMathEmpty: "请至课程中心学习"
};

function selectLearningCourse(group: SyllabusPathGroup | null, requestedChapterId?: string) {
  if (!group) {
    return null;
  }

  const requested = group.courses.find((course) => course.chapters.some((chapter) => chapter.id === requestedChapterId));
  if (requested) {
    return requested;
  }

  const firstUnlocked = group.courses.find((course) =>
    course.chapters.some((chapter) => chapter.sections.some((section) => section.status === "unlocked"))
  );
  if (firstUnlocked) {
    return firstUnlocked;
  }

  const firstUnfinished = group.courses.find((course) =>
    course.chapters.some((chapter) => chapter.sections.some((section) => section.status !== "passed"))
  );
  return firstUnfinished || group.courses.at(-1) || null;
}

export default async function LearnPage({
  searchParams
}: {
  searchParams?: Promise<{ chapter?: string; course?: string; guestResult?: string; preview?: string }>;
}) {
  const [account, params] = await Promise.all([getCurrentUser(), searchParams]);
  const preview = readCoursePreview(params?.preview)?.key;
  const user = preview ? null : account;
  if (user) await tryClaimGuestLearning(user.id);
  const [pathState, guestPath, settings] = await Promise.all([
    user ? getStudentLearningPath(user.id, params?.course) : null,
    user ? null : getGuestLearningPath(false, preview),
    getSystemSettings(["learningPathTheme"])
  ]);

  if (!user && !guestPath) redirect("/course-center");
  if (pathState && !pathState.completed) redirect("/course-center");
  const profile = pathState?.profile ?? guestPath?.profile;
  const isHenanMath = profile?.region && isHenanThreeYearMath(profile.region, profile.major?.name);
  const currentGroup = pathState?.selectedGroup || selectSyllabusPathGroup(guestPath?.groups || [], params?.course);
  const currentCourse = selectLearningCourse(currentGroup, params?.chapter);
  const requestedPointId = currentCourse?.chapters.find((chapter) => chapter.id === params?.chapter)?.sections[0]?.id;

  const coursePath = currentCourse
    ? {
        id: currentCourse.id,
        title: currentCourse.title,
        courseType: currentCourse.courseType
      }
    : null;
  const learningPath = currentCourse
    ? {
        passedCount: currentCourse.chapters.filter((chapter) => chapter.sections[0]?.status === "passed").length,
        points: currentCourse.chapters.flatMap((chapter) =>
          chapter.sections.map((section) => ({
            id: section.id,
            title: chapter.title,
            questionCount: section.questionCount,
            status: section.status
          }))
        )
      }
    : null;

  const map = learningPath?.points.length && coursePath ? (
    <LearningPath course={coursePath} guestMode={Boolean(guestPath)} preview={preview} initialPointId={requestedPointId} path={learningPath} themeKey={settings.learningPathTheme} />
  ) : (
    <div className="mx-auto max-w-2xl pb-24">
      <StudentThemeGreeting />
      <div className="panel text-slate-600">{isHenanMath ? text.henanMathEmpty : text.empty}</div>
    </div>
  );

  if (guestPath) {
    const resultId = z.string().uuid().safeParse(params?.guestResult);
    const result = resultId.success ? await prisma.guestChallengeQuiz.findFirst({
      where: { id: resultId.data, guestSessionId: guestPath.session.id, completedAt: { not: null } },
      select: { id: true, syllabusItemId: true }
    }) : null;
    if (result) redirect(withCoursePreview(`/learn/${result.syllabusItemId}/result?sessionId=${result.id}`, preview));
  }

  return (
    <StudentPageShell active="learn" maxWidthClassName="max-w-[1080px]">
      <div className="grid w-full gap-5 xl:grid-cols-[minmax(0,42rem)_180px] xl:items-start xl:justify-center xl:gap-8">
        <div className="min-w-0">{map}</div>
      </div>
    </StudentPageShell>
  );
}
