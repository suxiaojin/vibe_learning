export type TrialCourseSelection = { regionId: string; majorId: string; publicSubjectId?: string | null };

export const trialIdPattern = /^[a-zA-Z0-9_-]{1,80}$/;

const directStudentReturnPath = /^\/(?:study-buddy\/(?:materials\/)?[a-zA-Z0-9_-]+|students\/[a-zA-Z0-9_-]{1,80})$/;

export function readTrialSelection(regionId: unknown, majorId: unknown, publicSubjectId?: unknown): TrialCourseSelection | null {
  return typeof regionId === "string" && trialIdPattern.test(regionId) &&
    typeof majorId === "string" && trialIdPattern.test(majorId)
    ? { regionId, majorId, publicSubjectId: typeof publicSubjectId === "string" && trialIdPattern.test(publicSubjectId) ? publicSubjectId : null }
    : null;
}

export function trialSelectionHref(
  path: "/login" | "/register" | "/course-center",
  selection: TrialCourseSelection | null,
  error?: string,
  returnTo?: string | null
) {
  const params = new URLSearchParams();
  if (selection) {
    params.set("trialRegion", selection.regionId);
    params.set("trialMajor", selection.majorId);
    if (selection.publicSubjectId) params.set("trialSubject", selection.publicSubjectId);
  }
  if (error) params.set("error", error);
  const destination = readStudentReturnTo(returnTo);
  if (destination) params.set("returnTo", destination);
  return params.size ? `${path}?${params}` : path;
}

export function readStudentReturnTo(value: unknown) {
  if (typeof value !== "string" || value.length > 1500 || !value.startsWith("/") || /^\/\/|[\\\u0000-\u0020\u007f]/.test(value)) return null;
  const target = new URL(value, "https://student.invalid");
  if (target.origin !== "https://student.invalid") return null;
  const allowed = directStudentReturnPath.test(target.pathname) ||
    /^\/(?:course-center(?:\/(?:knowledge-map|english-past-exams))?|learn(?:\/(?:guest\/)?[a-zA-Z0-9_-]+(?:\/(?:result|guide))?)?|mock-tests\/special|study-buddy|buddy-circle|me|help)$/.test(target.pathname);
  return allowed ? target.pathname + target.search + target.hash : null;
}

export function canReturnWithoutLearningPlan(destination: string) {
  return directStudentReturnPath.test(destination.split(/[?#]/, 1)[0]);
}
