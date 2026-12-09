import { getCurrentUser } from "@/lib/auth";
import { getPublicStudyEntry } from "@/lib/public-study-entry";

export async function GET(_request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if ((kind !== "official" && kind !== "ai") || !id) return Response.json({ error: "Not found" }, { status: 404 });
  const user = await getCurrentUser();
  const entry = await getPublicStudyEntry(kind, id, user?.id);
  return Response.json(entry, { headers: { "Cache-Control": "private, no-store" } });
}
