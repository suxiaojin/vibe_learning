import type { Prisma } from "@prisma/client";

export const pastExamOrderBy: Prisma.ExamPaperOrderByWithRelationInput[] = [
  { otherSortOrder: { sort: "asc", nulls: "last" } },
  { year: { sort: "desc", nulls: "last" } },
  { sortOrder: "asc" },
  { createdAt: "asc" },
  { id: "asc" }
];

export function moveQuestionBankPaper(order: string[], from: string, to: string) {
  const fromIndex = order.indexOf(from);
  const toIndex = order.indexOf(to);
  if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return order;
  const next = [...order];
  next.splice(fromIndex, 1);
  next.splice(toIndex, 0, from);
  return next;
}
