import { getCurrentUser } from "@/lib/auth";
import { startGuestLearning } from "@/lib/guest-learning";
import { readTrialSelection } from "@/lib/trial-course-selection";
import { apiError, apiOk } from "@/lib/api-response";

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return new Response(null, { status: 403 });
  }
  const user = await getCurrentUser();
  if (request.headers.get("content-type")?.startsWith("application/json")) {
    if (user) return apiError("请使用账号学习方案。", 409);
    const body = await request.json().catch(() => null);
    const selection = readTrialSelection(body?.regionId, body?.majorId, body?.publicSubjectId);
    if (!selection?.publicSubjectId) {
      return apiError("此学习方案已不可选，请重新选择。", 400);
    }
    const result = await startGuestLearning(selection);
    if (result === "confirmed") return apiError("学习方案已经确定，无法更改。", 409, "FOUNDATION_PLAN_CONFIRMED");
    if (result !== "saved") return apiError("此学习方案已不可选，请重新选择。", 400);
    return apiOk({ saved: true });
  }
  if (user) return new Response(null, { status: 303, headers: { Location: "/learn" } });

  const form = await request.formData().catch(() => null);
  const selection = readTrialSelection(form?.get("regionId"), form?.get("majorId"));
  const result = selection && await startGuestLearning(selection);
  return new Response(null, { status: 303, headers: { Location: result === "saved" ? "/learn" : "/course-center" } });
}
