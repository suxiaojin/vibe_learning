import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";

export default async function BuddyCommentsAdminPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; page?: string; notice?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const query = new URLSearchParams({ tab: "buddy-comments" });
  for (const key of ["q", "status", "page", "notice"] as const) {
    if (typeof params[key] === "string") query.set(key, params[key]);
  }
  redirect(`/sxjvbcontrol/settings?${query}`);
}
