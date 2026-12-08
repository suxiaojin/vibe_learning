import type { MetadataRoute } from "next";
import { policyArticlePath, policyIndexPath, policySiteOrigin } from "@/lib/policy-article-config";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const articles = await prisma.policyPublication.findMany({
    where: { isPublished: true },
    select: { updatedAt: true, regionOption: { select: { provinceCode: true } }, article: { select: { slug: true } } },
    orderBy: { articleId: "asc" }
  });
  return [
    { url: `${policySiteOrigin}/index` },
    { url: policySiteOrigin + policyIndexPath },
    ...articles.map(({ article, updatedAt, regionOption }) => ({
      url: policySiteOrigin + policyArticlePath(article.slug, regionOption.provinceCode),
      lastModified: updatedAt
    }))
  ];
}
