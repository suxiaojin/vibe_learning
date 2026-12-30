import { apiOk } from "@/lib/api-response";
import { searchBuddyPostMentions } from "@/lib/buddy-post-extras";
import { buddyApiError, getStudentApiUser } from "@/lib/student-api";

export async function GET(request: Request) {
  const { user, response } = await getStudentApiUser();
  if (!user) return response;
  try {
    const query = new URL(request.url).searchParams.get("q") || "";
    return apiOk({ items: await searchBuddyPostMentions(user.id, query) });
  } catch (error) {
    return buddyApiError(error);
  }
}
