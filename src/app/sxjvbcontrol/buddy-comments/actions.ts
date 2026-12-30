"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { deleteBuddyPostComment } from "@/lib/buddy-post-comments";
import { formatBuddyError } from "@/lib/buddies";

export async function removeBuddyComment(commentId: string, search: string, status: string, page: number) {
  const admin = await requireAdmin();
  const query = new URLSearchParams({ tab: "buddy-comments", q: search, status, page: String(page) });
  try {
    await deleteBuddyPostComment(admin.id, commentId, undefined, true);
    query.set("notice", "deleted");
  } catch (error) {
    if (!formatBuddyError(error)) throw error;
    query.set("notice", "unavailable");
  }
  revalidatePath("/sxjvbcontrol/settings");
  redirect(`/sxjvbcontrol/settings?${query}`);
}
