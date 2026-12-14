import { getQuestionBankTypeLabel, type QuestionBankQuestionTypeConfig } from "@/lib/question-bank-types";

export function getPastExamQuestionGroups(
  questions: readonly { type: string; section?: string }[],
  questionTypes: QuestionBankQuestionTypeConfig[],
  { englishSections, mergeTypes = false }: { englishSections?: readonly { key: string; label: string }[]; mergeTypes?: boolean } = {}
) {
  if (englishSections) {
    return englishSections.map(({ key, label }) => ({
      label,
      indices: questions.flatMap((question, index) => question.section === key ? [index] : [])
    }));
  }

  const groups: { type: string; label: string; indices: number[] }[] = [];
  questions.forEach((question, index) => {
    const group = mergeTypes ? groups.find(({ type }) => type === question.type) : groups.at(-1);
    if (group?.type === question.type) group.indices.push(index);
    else groups.push({ type: question.type, label: getQuestionBankTypeLabel(question.type, questionTypes), indices: [index] });
  });
  return groups;
}
