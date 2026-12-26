import { notFound } from "next/navigation";
import { PastExamRunner } from "@/app/mock-tests/special/past/[paperId]/past-exam-runner";
import { requireUser } from "@/lib/auth";
import { getPastExams } from "@/lib/past-exams";
import { unreadPastExamBadgeVersion } from "@/lib/past-exam-new-badge";
import { parseQuestionBankQuestionTypeConfig } from "@/lib/question-bank-types";

export default async function MathPastExamAnswerPage({ params }: { params: Promise<{ paperId: string }> }) {
  const [user, { paperId }] = await Promise.all([requireUser(), params]);
  const { papers: [paper] } = await getPastExams(user.id, "major", paperId, "henan_math");
  if (!paper) notFound();

  return <PastExamRunner
    userId={user.id}
    courseKey="major"
    paperId={paper.id}
    title={paper.title}
    newBadgeVersion={unreadPastExamBadgeVersion(paper)}
    questions={paper.questions.map(({ question, score }) => ({ ...question, score }))}
    questionTypes={parseQuestionBankQuestionTypeConfig(paper.questionTypeConfig) || []}
    henanMath
  />;
}
