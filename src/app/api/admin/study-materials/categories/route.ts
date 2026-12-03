import { getCurrentAdmin } from "@/lib/auth";
import { createOfficialStudyMaterialCategory, formatOfficialStudyMaterialError } from "@/lib/official-study-materials";

export async function POST(request: Request) {
  if (!await getCurrentAdmin()) {
    return Response.json({ ok: false, error: { code: "ADMIN_AUTH_REQUIRED", message: "请先登录管理后台。" } }, { status: 401 });
  }
  try {
    const category = await createOfficialStudyMaterialCategory(await request.json().catch(() => null));
    return Response.json({ ok: true, data: { category } }, { status: 201 });
  } catch (error) {
    const formatted = formatOfficialStudyMaterialError(error);
    if (formatted) {
      return Response.json({ ok: false, error: { code: formatted.code, message: formatted.message } }, { status: formatted.status });
    }
    throw error;
  }
}
