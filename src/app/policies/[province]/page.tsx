import { notFound, permanentRedirect } from "next/navigation";
import { policyArticlePath, policyArticleSlug } from "@/lib/policy-article-config";
import { getPublishedPolicy } from "@/lib/policy-articles";

export default async function LegacyPolicyArticle({ params }: { params: Promise<{ province: string }> }) {
  const slug = policyArticleSlug((await params).province);
  const article = slug ? await getPublishedPolicy(slug) : null;
  if (!article) notFound();
  permanentRedirect(policyArticlePath(article.article.slug, article.regionOption.provinceCode));
}
