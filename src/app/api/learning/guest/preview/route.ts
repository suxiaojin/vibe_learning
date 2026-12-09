import { getCurrentUser } from "@/lib/auth";
import { readCoursePreview, withCoursePreview } from "@/lib/course-preview";
import { hasCompletedFoundationProfile } from "@/lib/foundation";
import { getGuestPlanSelection, startCoursePreview } from "@/lib/guest-learning";
import { getIndexConfig } from "@/lib/index-homepage";

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
  const form = await request.formData().catch(() => null);
  const selected = readCoursePreview(form?.get("course"));
  const target = form?.get("target");
  if (!selected || (target !== "challenge" && target !== "practice")) return new Response(null, { status: 400 });
  const config = await getIndexConfig();
  if (!config.courses.cards.some(({ key }) => key === selected.key)) return new Response(null, { status: 404 });

  const user = await getCurrentUser();
  if (user) {
    const path = await hasCompletedFoundationProfile(user.id)
      ? target === "challenge" ? "/learn" : "/mock-tests/special"
      : "/course-center?setup=1";
    return new Response(null, { status: 303, headers: { Location: path } });
  }

  const plan = await getGuestPlanSelection();
  const samePlan = plan?.regionId === selected.regionId && Boolean(plan.majorId && plan.publicSubjectId) &&
    (selected.kind === "major" ? plan.majorId : plan.publicSubjectId) === selected.ownerId;
  const course = selected.kind === "major" ? "major" : "public_subject";
  const path = target === "challenge" ? `/learn?course=${course}` : `/mock-tests/special?course=${course}`;
  if (samePlan) return new Response(null, { status: 303, headers: { Location: path } });
  if (!await startCoursePreview(selected.key)) return new Response(null, { status: 303, headers: { Location: "/course-center?setup=1" } });
  return new Response(null, { status: 303, headers: { Location: withCoursePreview(path, selected.key) } });
}
