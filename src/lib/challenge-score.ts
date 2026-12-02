export function summarizeChallengeScore(correctCount: number, totalCount: number) {
  const score = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : null;
  return { score, passed: score === null || score >= 80 };
}
