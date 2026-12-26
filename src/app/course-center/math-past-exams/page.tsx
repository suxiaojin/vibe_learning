import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { GuestPastExamList, PastExamList } from "@/app/mock-tests/special/past-exam-list";
import { StudentPageShell } from "@/components/student-page-shell";
import { getCurrentUser } from "@/lib/auth";
import { getGuestFoundationProfile } from "@/lib/guest-learning";
import { henanMathPastExamScope, henanMathQuestionOrder } from "@/lib/henan-math-past-exams";
import { listPastExamSummaries } from "@/lib/past-exams";
import { pastExamNewBadgeSelect, unreadPastExamBadgeVersion } from "@/lib/past-exam-new-badge";
import { prisma } from "@/lib/prisma";

export default async function MathPastExamsPage() {
  const user = await getCurrentUser();
  const papers = user ? await prisma.examPaper.findMany({
    where: henanMathPastExamScope({ userId: user.id }),
    orderBy: [{ year: { sort: "desc", nulls: "last" } }, { sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      title: true,
      diamondPrice: true,
      ...pastExamNewBadgeSelect(user.id),
      purchases: { where: { userId: user.id }, select: { id: true }, take: 1 },
      questions: {
        where: { question: { status: "published" } },
        orderBy: henanMathQuestionOrder,
        select: { questionId: true }
      }
    }
  }) : [];
  const guest = user ? null : await getGuestFoundationProfile();
  const guestPapers = guest?.profile.majorId ? await listPastExamSummaries(henanMathPastExamScope({
    regionId: guest.profile.regionId,
    majorId: guest.profile.majorId
  })) : [];

  return (
    <StudentPageShell active="course-center" maxWidthClassName="max-w-[1440px]">
      <Link href="/course-center" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/25">
        <ArrowLeft size={22} />返回课程中心
      </Link>
      <div className="mt-7">
        {user ? (
          <PastExamList
            userId={user.id}
            courseKey="major"
            entry="henan_math"
            papers={papers.map((paper) => ({
              id: paper.id,
              title: paper.title,
              diamondPrice: paper.diamondPrice,
              purchased: paper.purchases.length > 0,
              showNew: unreadPastExamBadgeVersion(paper) !== undefined,
              questionIds: paper.questions.map(({ questionId }) => questionId)
            }))}
          />
        ) : <GuestPastExamList papers={guestPapers} />}
      </div>
    </StudentPageShell>
  );
}
