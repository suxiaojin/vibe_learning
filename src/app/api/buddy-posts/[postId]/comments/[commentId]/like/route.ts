import { apiOk } from "@/lib/api-response";
import { setBuddyPostCommentLike } from "@/lib/buddy-post-comments";
import { buddyApiError, getStudentApiUser } from "@/lib/student-api";

type Context = { params: Promise<{ postId: string; commentId: string }> };

async function updateLike(context: Context, active: boolean) {
  const { user, response } = await getStudentApiUser();
  if (!user) return response;
  const { postId, commentId } = await context.params;
  try {
    return apiOk(await setBuddyPostCommentLike(user.id, postId, commentId, active));
  } catch (error) {
    return buddyApiError(error);
  }
}

export async function POST(_request: Request, context: Context) {
  return updateLike(context, true);
}

export async function DELETE(_request: Request, context: Context) {
  return updateLike(context, false);
}
