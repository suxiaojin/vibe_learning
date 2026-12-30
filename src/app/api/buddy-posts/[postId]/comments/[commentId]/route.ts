import { apiOk } from "@/lib/api-response";
import { deleteBuddyPostComment } from "@/lib/buddy-post-comments";
import { buddyApiError, getStudentApiUser } from "@/lib/student-api";

export async function DELETE(_request: Request, context: { params: Promise<{ postId: string; commentId: string }> }) {
  const { user, response } = await getStudentApiUser();
  if (!user) return response;
  const { postId, commentId } = await context.params;
  try {
    return apiOk(await deleteBuddyPostComment(user.id, commentId, postId));
  } catch (error) {
    return buddyApiError(error);
  }
}
