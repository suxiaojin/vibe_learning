import { apiError, apiOk } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import { getStudentFoundationProfile } from "@/lib/foundation";
import { getFreeHomepagePastExam, homepagePaperMatchesProfile } from "@/lib/homepage-past-exam";
import { EnglishPaperError, gradeGuestPaper } from "@/lib/homepage-guest-paper";

export async function POST(request: Request, { params }: { params: Promise<{ paperId: string }> }) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return apiError("请从本站提交答案。", 403, "CROSS_SITE");
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 1_000_000) return apiError("答卷内容过大。", 413, "TOO_LARGE");
  const input = await request.json().catch(() => null);
  const { paperId } = await params;
  const [paper, user] = await Promise.all([getFreeHomepagePastExam(paperId), getCurrentUser()]);
  if (!paper) return apiError("题库价格或状态已变化，请返回首页重新打开。", 404, "PAPER_UNAVAILABLE");
  if (user && !homepagePaperMatchesProfile(paper.metadata, await getStudentFoundationProfile(user.id))) {
    return apiError("该题库不属于当前学习方案。", 403, "PAPER_MISMATCH");
  }
  try {
    const result = gradeGuestPaper(paper, input?.answers);
    return result ? apiOk(result, { headers: { "Cache-Control": "no-store" } }) : apiError("请至少回答一道题后再提交。", 400, "NO_ANSWERS");
  } catch (error) {
    if (error instanceof EnglishPaperError) return apiError("当前试卷的题型结构无法读取。", 422, "INVALID_PAPER");
    throw error;
  }
}
