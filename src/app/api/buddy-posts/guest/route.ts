import { apiError, apiOk } from "@/lib/api-response";
import { listGuestBuddyFeed } from "@/lib/buddy-posts";
import { trialIdPattern } from "@/lib/trial-course-selection";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const cursor = searchParams.get("cursor") || undefined;
  const authorId = searchParams.get("authorId") || undefined;
  if (cursor && !trialIdPattern.test(cursor)) return apiError("无效的帖子分页。", 400);
  if (authorId && !trialIdPattern.test(authorId)) return apiError("无效的帖子作者。", 400);
  return apiOk(await listGuestBuddyFeed(cursor, authorId), { headers: { "Cache-Control": "no-store" } });
}
