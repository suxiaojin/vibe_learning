import Link from "next/link";
import { PastExamRunner } from "@/app/mock-tests/special/past/[paperId]/past-exam-runner";
import { getCurrentUser } from "@/lib/auth";
import { getStudentFoundationProfile } from "@/lib/foundation";
import { EnglishPaperError, getGuestPaperView } from "@/lib/homepage-guest-paper";
import { getFreeHomepagePastExam, homepagePaperMatchesProfile } from "@/lib/homepage-past-exam";

export const dynamic = "force-dynamic";

export default async function HomepageGuestExam({ params }: { params: Promise<{ paperId: string }> }) {
  const { paperId } = await params;
  const [data, user] = await Promise.all([getFreeHomepagePastExam(paperId), getCurrentUser()]);
  const mismatch = Boolean(data && user && !homepagePaperMatchesProfile(data.metadata, await getStudentFoundationProfile(user.id)));
  const allowed = data && !mismatch;
  if (allowed && data) {
    try {
      const view = getGuestPaperView(data);
      return <PastExamRunner userId="" courseKey={data.metadata.ownerType} paperId={data.paper.id} title={data.paper.title} guestMode {...view} />;
    } catch (error) {
      if (!(error instanceof EnglishPaperError)) throw error;
    }
  }
  return <main className="mx-auto max-w-3xl p-8">
    <h1 className="text-xl font-semibold">{mismatch ? "题库不属于当前学习方案" : "题库暂不可用"}</h1>
    <p className="mt-3 text-sm text-slate-600">{mismatch ? "该题库不属于您的当前学习方案，请前往课程中心查看。" : "题库价格或状态可能已变化，请返回首页重新打开。"}</p>
    <Link href="/index#past-papers" className="mt-5 inline-block text-sm font-semibold text-teal hover:underline">返回首页历年真题</Link>
  </main>;
}
