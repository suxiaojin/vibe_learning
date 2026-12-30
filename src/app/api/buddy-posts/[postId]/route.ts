import { revalidatePath } from "next/cache";
import { apiOk } from "@/lib/api-response";
import { readBuddyPostRequest } from "@/lib/buddy-post-extras";
import { deleteBuddyPost, editBuddyPost } from "@/lib/buddy-posts";
import { buddyApiError, getStudentApiUser } from "@/lib/student-api";

export async function PATCH(request: Request, context: { params: Promise<{ postId: string }> }) {
  const { user, response } = await getStudentApiUser();
  if (!user) return response;
  const { postId } = await context.params;
  try {
    const body = await readBuddyPostRequest(request);
    const post = await editBuddyPost(user.id, postId, body.content, body.extras);
    revalidatePath("/buddy-circle");
    revalidatePath(`/buddy-circle/posts/${postId}`);
    revalidatePath("/me");
    revalidatePath(`/students/${user.id}`);
    return apiOk({ post });
  } catch (error) {
    return buddyApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ postId: string }> }
) {
  const { user, response } = await getStudentApiUser();
  if (!user) {
    return response;
  }

  try {
    const { postId } = await context.params;
    await deleteBuddyPost(user.id, postId);
    revalidatePath("/buddy-circle");
    revalidatePath("/me");
    return apiOk({ deleted: true });
  } catch (error) {
    return buddyApiError(error);
  }
}
