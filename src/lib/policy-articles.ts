import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const policyLabels = {
  regionOption: { select: { label: true, provinceCode: true } },
  categoryOption: { select: { label: true } }
} satisfies Prisma.PolicyPublicationInclude;

const policyCardSelect = {
  ...policyLabels,
  articleId: true, title: true, examYear: true, summary: true, publishedAt: true,
  article: { select: { slug: true } }
} satisfies Prisma.PolicyPublicationSelect;

const publishedOrder = [{ publishedAt: "desc" }, { articleId: "desc" }] satisfies Prisma.PolicyPublicationOrderByWithRelationInput[];

export const getPublishedPolicy = cache((slug: string) => prisma.policyPublication.findFirst({
  where: { isPublished: true, article: { slug } },
  include: { ...policyLabels, article: { select: { slug: true } } }
}));

export function listRelatedPolicies({ articleId, region, examYear, category }: {
  articleId: string;
  region: string;
  examYear: number;
  category: string;
}) {
  return prisma.policyPublication.findMany({
    where: { isPublished: true, region, examYear, category, articleId: { not: articleId } },
    select: policyCardSelect,
    orderBy: publishedOrder,
    take: 3
  });
}

export async function listPublishedPolicies({ page, region, category, year }: {
  page: number;
  region?: string;
  category?: string;
  year?: number;
}) {
  const pageSize = 15;
  const where = { isPublished: true, region, category, examYear: year };
  const [articles, count] = await prisma.$transaction([
    prisma.policyPublication.findMany({
      where, select: policyCardSelect, orderBy: publishedOrder, skip: (page - 1) * pageSize, take: pageSize
    }),
    prisma.policyPublication.count({ where })
  ], { isolationLevel: "RepeatableRead" });
  return { articles, pageCount: Math.max(1, Math.ceil(count / pageSize)) };
}

export async function listPolicyYears() {
  const rows = await prisma.policyPublication.findMany({
    where: { isPublished: true },
    select: { examYear: true },
    distinct: ["examYear"],
    orderBy: { examYear: "desc" }
  });
  return rows.map(({ examYear }) => examYear);
}

export async function listHomepagePolicies(featuredId: string) {
  const [chosen, recent] = await Promise.all([
    featuredId ? prisma.policyPublication.findFirst({
      where: { articleId: featuredId, isPublished: true }, select: policyCardSelect
    }) : null,
    prisma.policyPublication.findMany({
      where: { isPublished: true }, select: policyCardSelect, orderBy: publishedOrder, take: 7
    })
  ]);
  const featured = chosen ?? recent[0];
  return { featured, latest: recent.filter(({ articleId }) => articleId !== featured?.articleId).slice(0, 6) };
}

export function listPolicyFeatureOptions() {
  return prisma.policyPublication.findMany({
    where: { isPublished: true },
    select: { articleId: true, title: true, regionOption: policyLabels.regionOption, examYear: true },
    orderBy: publishedOrder
  });
}

export function listPolicyOptions(currentIds: string[] = []) {
  return prisma.policyOption.findMany({
    where: { OR: [{ isActive: true }, { id: { in: currentIds } }] },
    select: { id: true, kind: true, label: true, isActive: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }]
  });
}
