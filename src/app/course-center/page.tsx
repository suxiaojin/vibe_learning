import { redirect } from "next/navigation";
import { CourseCenterForm, type CourseCenterOverview } from "@/components/course-center-form";
import { StudentPageShell } from "@/components/student-page-shell";
import { getCurrentUser } from "@/lib/auth";
import { getFoundationOptions } from "@/lib/foundation";
import { tryClaimGuestLearning } from "@/lib/guest-learning-claim";
import { getGuestLearningPath, getGuestPlanSelection } from "@/lib/guest-learning";
import { isHenanThreeYearEnglish } from "@/lib/henan-english-past-exams";
import { henanMathPastExamScope, isHenanThreeYearMath } from "@/lib/henan-math-past-exams";
import { pastExamNewBadgeSelect, unreadPastExamBadgeVersion } from "@/lib/past-exam-new-badge";
import { getStudentLearningPath, type SyllabusPathGroup } from "@/lib/syllabus-learning";
import { prisma } from "@/lib/prisma";
import { readStudentReturnTo, readTrialSelection } from "@/lib/trial-course-selection";

export default async function CourseCenterPage({ searchParams }: {
  searchParams?: Promise<{ trialRegion?: string; trialMajor?: string; trialSubject?: string; returnTo?: string; setup?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) await tryClaimGuestLearning(user.id);
  const learningPath = user ? await getStudentLearningPath(user.id) : null;
  const guestPath = user ? null : await getGuestLearningPath();
  const guestPlan = user ? null : await getGuestPlanSelection();
  const profile = learningPath?.profile || guestPath?.profile;
  const planState = user ? await prisma.studentProfile.findUnique({
    where: { userId: user.id },
    select: { foundationPlanConfirmedAt: true }
  }) : null;
  const params = await searchParams;
  const returnTo = user ? readStudentReturnTo(params?.returnTo) : null;
  const trial = user ? readTrialSelection(params?.trialRegion, params?.trialMajor, params?.trialSubject) : null;
  if (trial && (planState?.foundationPlanConfirmedAt || learningPath?.completed)) {
    redirect(returnTo || "/learn");
  }
  const trialOptions = trial ? await getFoundationOptions(trial.regionId).catch(() => null) : null;
  const trialMajorId = trial && trialOptions?.majors.some((major) => major.id === trial.majorId) ? trial.majorId : undefined;
  let options = trialMajorId ? trialOptions : await getFoundationOptions(profile?.regionId || undefined).catch(() => null);

  if (!options) {
    options = await getFoundationOptions();
  }

  const majorIcon = profile?.majorId
    ? await prisma.major.findUnique({ where: { id: profile.majorId }, select: { name: true, courseCenterIconKey: true } })
    : null;
  const majorIconUrl = profile?.majorId && majorIcon?.courseCenterIconKey
    ? `/api/course-center/major-icons/${encodeURIComponent(profile.majorId)}?v=${encodeURIComponent(majorIcon.courseCenterIconKey)}`
    : null;

  const currentProfile = profile
    ? {
        regionId: profile.regionId,
        publicSubjectId: profile.publicSubjectId,
        majorId: profile.majorId,
        regionName: profile.region?.name || "",
        province: profile.region?.province || "",
        studySystem: profile.region?.studySystem || "",
        publicSubjectName: profile.publicSubject?.name || "",
        majorName: profile.major?.name || ""
      }
    : null;
  const overview = buildCourseCenterOverview(learningPath?.groups || guestPath?.groups || []);
  const isHenanEnglish = profile?.region && isHenanThreeYearEnglish(profile.region, profile.publicSubject?.name);
  const englishPapers = isHenanEnglish ? await prisma.examPaper.findMany({
    where: {
      regionId: profile.regionId!,
      publicSubjectId: profile.publicSubjectId!,
      ownerType: "public_subject",
      status: "published"
    },
    orderBy: [{ year: { sort: "desc", nulls: "last" } }, { sortOrder: "asc" }, { createdAt: "asc" }],
    take: 3,
    select: { id: true, title: true, ...pastExamNewBadgeSelect(user?.id) }
  }) : null;

  const isHenanMath = profile?.region && profile.regionId && profile.majorId &&
    isHenanThreeYearMath(profile.region, majorIcon?.name);
  const mathPapers = isHenanMath ? await prisma.examPaper.findMany({
    where: henanMathPastExamScope({ regionId: profile.regionId!, majorId: profile.majorId! }),
    orderBy: [{ year: { sort: "desc", nulls: "last" } }, { sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    take: 3,
    select: { id: true, title: true, ...pastExamNewBadgeSelect(user?.id) }
  }) : null;

  if (isHenanEnglish && !overview.courses.some((course) => course.key === "public_subject")) {
    overview.courses.unshift({
      key: "public_subject", title: profile.publicSubject?.name || "公共英语", publishedCourseCount: 0,
      chapterCount: 0, sectionCount: 0, progressPercent: 0, currentSection: null, upcomingSections: []
    });
  }
  if (mathPapers !== null && !overview.courses.some((course) => course.key === "major")) {
    overview.courses.push({
      key: "major", title: "高等数学", publishedCourseCount: 0,
      chapterCount: 0, sectionCount: 0, progressPercent: 0, currentSection: null, upcomingSections: []
    });
  }

  return (
    <StudentPageShell active="course-center" maxWidthClassName="max-w-[1280px]">
      <CourseCenterForm
        guestMode={!user}
        returnTo={returnTo}
        initialOptions={options}
        initialTrialMajorId={trialMajorId}
        initialTrialSubjectId={trialMajorId && options.publicSubjects.some(({ id }) => id === trial?.publicSubjectId) ? trial?.publicSubjectId || undefined : undefined}
        currentProfile={currentProfile}
        overview={overview}
        englishPapers={englishPapers?.map((paper) => ({ id: paper.id, title: paper.title, showNew: unreadPastExamBadgeVersion(paper) !== undefined })) ?? null}
        mathPapers={mathPapers?.map((paper) => ({ id: paper.id, title: paper.title, showNew: unreadPastExamBadgeVersion(paper) !== undefined })) ?? null}
        majorIconUrl={majorIconUrl}
        planConfirmed={Boolean(planState?.foundationPlanConfirmedAt || (guestPlan?.regionId && guestPlan.majorId && guestPlan.publicSubjectId))}
        initialDrawerOpen={params?.setup === "1" || (user ? !learningPath?.completed && !planState?.foundationPlanConfirmedAt : !guestPlan?.publicSubjectId)}
      />
    </StudentPageShell>
  );
}

function buildCourseCenterOverview(groups: SyllabusPathGroup[]): CourseCenterOverview {
  const courseCards = groups.map((group) => {
    const sections = group.courses.flatMap((course) =>
      course.chapters.flatMap((chapter) =>
        chapter.sections.map((section) => ({
          ...section,
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          courseTitle: course.title
        }))
      )
    );
    const passedSections = sections.filter((section) => section.status === "passed");
    const currentIndex = sections.findIndex((section) => section.status === "unlocked");
    const currentSection = currentIndex >= 0 ? sections[currentIndex] : sections.at(-1) || null;
    const upcomingSections = sections
      .filter((section, index) => index > currentIndex && section.status !== "passed")
      .slice(0, 3)
      .map((section) => ({
        id: section.id,
        title: section.title,
        status: section.status,
        href: `/learn?course=${group.key}&chapter=${section.chapterId}`
      }));
    const totalSections = sections.length;

    return {
      key: group.key,
      title: group.name,
      publishedCourseCount: group.courses.length,
      chapterCount: group.courses.reduce((total, course) => total + course.chapters.length, 0),
      sectionCount: totalSections,
      progressPercent: totalSections ? Math.round((passedSections.length / totalSections) * 100) : 0,
      currentSection: currentSection
        ? {
            title: currentSection.title,
            chapterTitle: currentSection.chapterTitle,
            href: `/learn?course=${group.key}&chapter=${currentSection.chapterId}`
          }
        : null,
      upcomingSections
    };
  });

  return {
    courses: courseCards
  };
}
