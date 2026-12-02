import { CourseKnowledgeMap } from "@/components/course-knowledge-map";
import { StudentPageShell } from "@/components/student-page-shell";
import { getCurrentUser } from "@/lib/auth";
import { getGuestLearningPath } from "@/lib/guest-learning";
import { getStudentKnowledgeMap } from "@/lib/syllabus-learning";

export default async function CourseKnowledgeMapPage({
  searchParams
}: {
  searchParams?: Promise<{ course?: string }>;
}) {
  const user = await getCurrentUser();
  const params = await searchParams;
  const guestGroups = user ? [] : (await getGuestLearningPath(true))?.groups || [];
  const selectedGroup = user ? (await getStudentKnowledgeMap(user.id, params?.course)).selectedGroup
    : guestGroups.find((group) => group.key === params?.course) || guestGroups.find((group) => group.key === "major") || guestGroups[0] || null;

  return (
    <StudentPageShell active="course-center" maxWidthClassName="max-w-[1280px]">
      <CourseKnowledgeMap selectedGroup={selectedGroup} />
    </StudentPageShell>
  );
}
