import type { MetadataRoute } from "next";
import { getHomepagePastExamCatalog, listIndexPastExamGroups } from "@/app/_homepage/homepage-past-exam-data";
import { getIndexFeaturedPaperIds, indexDefaults, readIndexSection } from "@/lib/index-homepage-config";
import { policyArticlePath, policyIndexPath, policySiteOrigin } from "@/lib/policy-article-config";
import { prisma } from "@/lib/prisma";
import { publicPastExamPath } from "@/lib/public-past-exam-path";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [articles, catalog, settings] = await Promise.all([
    prisma.policyPublication.findMany({
      where: { isPublished: true },
      select: { updatedAt: true, regionOption: { select: { provinceCode: true } }, article: { select: { slug: true } } },
      orderBy: { articleId: "asc" }
    }),
    getHomepagePastExamCatalog(),
    prisma.systemSetting.findUnique({ where: { id: "default" }, select: { homepageContent: true } })
  ]);
  const groups = listIndexPastExamGroups(catalog);
  const paperConfig = readIndexSection(settings?.homepageContent, "papers") ?? indexDefaults.papers;
  const featured = new Set(getIndexFeaturedPaperIds(paperConfig, groups));
  const publicPapers = groups.flatMap(({ courses }) => courses.flatMap(({ papers }) =>
    papers.filter(({ id, publicDetailPublished }) => publicDetailPublished || featured.has(id))
  ));
  return [
    { url: `${policySiteOrigin}/index` },
    { url: policySiteOrigin + policyIndexPath },
    ...publicPapers.map(({ id }) => ({ url: policySiteOrigin + publicPastExamPath(id) })),
    ...articles.map(({ article, updatedAt, regionOption }) => ({
      url: policySiteOrigin + policyArticlePath(article.slug, regionOption.provinceCode),
      lastModified: updatedAt
    }))
  ];
}
