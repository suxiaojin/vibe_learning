import { revalidatePath } from "next/cache";
import { apiOk } from "@/lib/api-response";
import { readBuddyPostRequest } from "@/lib/buddy-post-extras";
import { createBuddyPost, listBuddyFeed } from "@/lib/buddy-posts";
import { buddyApiError, getStudentApiUser } from "@/lib/student-api";

export async function GET(request: Request) {
  const { user, response } = await getStudentApiUser();
  if (!user) {
    return response;
  }

  try {
    const url = new URL(request.url);
    const result = await listBuddyFeed(user.id, {
      cursor: url.searchParams.get("cursor") || undefined,
      limit: parseInteger(url.searchParams.get("limit")),
      majorId: url.searchParams.get("majorId") || undefined,
      province: url.searchParams.get("province") || undefined,
      scope: url.searchParams.get("tab") === "following" ? "following" : "discover",
      sort: url.searchParams.get("sort") === "hot" ? "hot" : "latest",
      studySystem: url.searchParams.get("studySystem") || undefined
    });
    return apiOk(result);
  } catch (error) {
    return buddyApiError(error);
  }
}

export async function POST(request: Request) {
  const { user, response } = await getStudentApiUser();
  if (!user) {
    return response;
  }

  try {
    const body = await readBuddyPostRequest(request);
    const post = await createBuddyPost(user.id, body.content, body.share, body.extras);
    revalidatePath("/buddy-circle");
    revalidatePath("/me");
    return apiOk({ post });
  } catch (error) {
    return buddyApiError(error);
  }
}

function parseInteger(value: string | null) {
  if (!value) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : undefined;
}
