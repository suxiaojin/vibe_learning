import { NextResponse } from "next/server";
import { getActiveStudentTheme } from "@/lib/student-theme-server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await getActiveStudentTheme(), { headers: { "Cache-Control": "no-store" } });
}
