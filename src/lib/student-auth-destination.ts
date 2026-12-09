import { hasCompletedFoundationProfile } from "@/lib/foundation";
import { canReturnWithoutLearningPlan, readStudentReturnTo, trialSelectionHref, type TrialCourseSelection } from "@/lib/trial-course-selection";

export async function studentAuthDestination(userId: string, selection: TrialCourseSelection | null, requestedReturnTo: unknown) {
  const returnTo = readStudentReturnTo(requestedReturnTo);
  if (returnTo && canReturnWithoutLearningPlan(returnTo)) return returnTo;
  if (returnTo && await hasCompletedFoundationProfile(userId)) return returnTo;
  return selection || returnTo ? trialSelectionHref("/course-center", selection, undefined, returnTo) : "/learn";
}
