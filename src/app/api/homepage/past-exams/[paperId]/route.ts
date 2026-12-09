import { getCurrentUser } from "@/lib/auth";
import { apiError, apiOk } from "@/lib/api-response";
import { getStudentFoundationProfile } from "@/lib/foundation";
import { isHenanThreeYearEnglish } from "@/lib/henan-english-past-exams";
import { isHenanThreeYearMath } from "@/lib/henan-math-past-exams";
import { getHomepagePastExamMetadata, homepagePaperMatchesProfile } from "@/lib/homepage-past-exam";
import { getPastExamOffer, PastExamPurchaseError } from "@/lib/past-exam-purchase";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ paperId: string }> }) {
  const { paperId } = await params;
  const [paper, user] = await Promise.all([getHomepagePastExamMetadata(paperId), getCurrentUser()]);
  if (!paper || !paper._count.questions) return apiError("该题库暂不可用。", 404, "PAPER_UNAVAILABLE");
  const headers = { "Cache-Control": "no-store" };
  if (!user) return apiOk({ action: paper.diamondPrice === 0 ? "guest" : "login" }, { headers });
  const profile = await getStudentFoundationProfile(user.id);
  if (!homepagePaperMatchesProfile(paper, profile)) return apiOk({ action: "mismatch" }, { headers });
  const entry = paper.ownerType === "public_subject" && isHenanThreeYearEnglish(paper.region, paper.publicSubject?.name)
    ? "henan_english" as const : paper.ownerType === "major" && isHenanThreeYearMath(paper.region, paper.major?.name)
      ? "henan_math" as const : undefined;
  try {
    const offer = await getPastExamOffer(user.id, paper.ownerType, paperId, undefined, entry);
    return apiOk({ action: "account", offer, courseKey: paper.ownerType, entry }, { headers });
  } catch (error) {
    if (error instanceof PastExamPurchaseError && error.code === "PAST_EXAM_NOT_FOUND") {
      return apiOk({ action: "account-unavailable" }, { headers });
    }
    throw error;
  }
}
