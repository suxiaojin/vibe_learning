export function publicPastExamPath(paperId: string) {
  return `/past-exams/${encodeURIComponent(paperId)}`;
}
