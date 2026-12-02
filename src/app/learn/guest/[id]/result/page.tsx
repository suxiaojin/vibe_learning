import { redirect } from "next/navigation";
import { z } from "zod";

export default async function LegacyGuestResult({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sessionId?: string; history?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const previous = z.string().uuid().safeParse(query.history);
  const current = z.string().uuid().safeParse(query.sessionId);
  const path = `/learn/${encodeURIComponent(id)}/result`;
  if (previous.success) redirect(`${path}?sessionId=${previous.data}&details=1#history-detail`);
  redirect(current.success ? `${path}?sessionId=${current.data}` : path);
}
