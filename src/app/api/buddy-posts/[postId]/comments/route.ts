import { revalidatePath } from "next/cache";
import { apiError, apiOk } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import { createBuddyPostComment, listBuddyPostComments } from "@/lib/buddy-post-comments";
import { getBuddyPostDetail } from "@/lib/buddy-posts";
import { buddyApiError, getStudentApiUser } from "@/lib/student-api";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ postId: string }> }) {
  const { postId } = await context.params;
  const user = await getCurrentUser();
  const query = new URL(request.url).searchParams;
  const sort = query.get("sort") === "oldest" ? "oldest" : "latest";
  try {
    return apiOk(await listBuddyPostComments(postId, user?.id, query.get("cursor") || undefined, query.get("focus") || undefined, sort), {
      headers: { "Cache-Control": "private, no-store" }
    });
  } catch (error) {
    return buddyApiError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ postId: string }> }) {
  const { user, response } = await getStudentApiUser();
  if (!user) return response;
  const { postId } = await context.params;
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || !("content" in body)) {
    return apiError("评论内容无效。", 400, "BUDDY_COMMENT_INVALID");
  }
  if (("publishToCircle" in body && typeof body.publishToCircle !== "boolean") ||
      ("allowExistingRepostUpdate" in body && typeof body.allowExistingRepostUpdate !== "boolean")) {
    return apiError("评论发布选项无效。", 400, "BUDDY_COMMENT_INVALID");
  }
  try {
    const data = await createBuddyPostComment(user.id, postId, body.content, {
      publishToCircle: "publishToCircle" in body && body.publishToCircle === true,
      allowExistingRepostUpdate: "allowExistingRepostUpdate" in body && body.allowExistingRepostUpdate === true
    });
    if (!data.repost) return apiOk(data, { status: 201 });

    revalidatePath("/buddy-circle");
    revalidatePath("/me");
    // The publication has already committed. A related post becoming unavailable
    // during the optional preview lookup must not turn it into a failed submission.
    const sharedPost = await getBuddyPostDetail(data.repost.id, user.id).catch(() => null);
    return apiOk({ ...data, sharedPost }, { status: 201 });
  } catch (error) {
    return buddyApiError(error);
  }
}
