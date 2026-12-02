import { apiError, apiOk } from "@/lib/api-response";
import { listGuestBuddyFeed } from "@/lib/buddy-posts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const cursor = new URL(request.url).searchParams.get("cursor") || undefined;
  if (cursor && !/^[a-zA-Z0-9_-]{1,80}$/.test(cursor)) return apiError("无效的帖子分页。", 400);
  return apiOk(await listGuestBuddyFeed(cursor), { headers: { "Cache-Control": "no-store" } });
}
