import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

export default async function HomePage({
  searchParams
}: {
  searchParams?: Promise<{ intro?: string }>;
}) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  if (params?.intro === "1") redirect("/index");
  redirect(user ? "/learn" : "/course-center");
}
