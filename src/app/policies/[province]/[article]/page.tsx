import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { policyArticlePath, policyArticleSlug, policyDateLabel, policyIndexPath, policySiteOrigin } from "@/lib/policy-article-config";
import { getPublishedPolicy, listRelatedPolicies } from "@/lib/policy-articles";
import { PolicyArticleContent } from "../../_article-content";

type Params = Promise<{ province: string; article: string }>;

async function loadArticle(params: Params) {
  const { province, article: segment } = await params;
  const slug = policyArticleSlug(segment);
  const article = slug ? await getPublishedPolicy(slug) : null;
  if (!article) notFound();
  if (province !== article.regionOption.provinceCode) permanentRedirect(policyArticlePath(article.article.slug, article.regionOption.provinceCode));
  return article;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const article = await loadArticle(params);
  const canonical = policySiteOrigin + policyArticlePath(article.article.slug, article.regionOption.provinceCode);
  return {
    title: `${article.title} - Vibe Learning`,
    description: article.summary || "Vibe Learning 政策资讯",
    authors: article.author ? [{ name: article.author }] : undefined,
    alternates: { canonical },
    openGraph: {
      type: "article", url: canonical, title: article.title, description: article.summary || "Vibe Learning 政策资讯",
      publishedTime: article.publishedAt.toISOString(), modifiedTime: article.updatedAt.toISOString()
    }
  };
}

export default async function PolicyArticlePage({ params }: { params: Params }) {
  const article = await loadArticle(params);
  const related = await listRelatedPolicies(article);
  return (
    <main className="mx-auto max-w-4xl px-5 py-8 sm:py-12">
      <nav className="mb-5 flex flex-wrap items-center gap-2 text-sm font-semibold text-[#096b57]" aria-label="当前位置">
        <Link className="hover:underline" href="/index#policies">首页</Link>
        <span aria-hidden="true">&gt;</span>
        <Link className="hover:underline" href={policyIndexPath}>政策资讯中心</Link>
      </nav>
      <PolicyArticleContent article={article} publishedAt={article.publishedAt} />
      {related.length ? (
        <section className="mt-12 border-t border-[#dce8e2] pt-8" aria-labelledby="related-policy-heading">
          <h2 id="related-policy-heading" className="text-xl font-bold text-[#152824]">{article.categoryOption.label}</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-3">
            {related.map((item) => (
              <li key={item.articleId} className="min-w-0 rounded-xl border border-[#dce8e2] bg-white p-4">
                <article className="flex h-full flex-col gap-3">
                  <h3 className="break-words text-base font-semibold leading-6">
                    <Link href={policyArticlePath(item.article.slug, item.regionOption.provinceCode)} className="hover:text-[#096b57] hover:underline">{item.title}</Link>
                  </h3>
                  {item.summary ? <p className="line-clamp-2 break-words text-sm leading-6 text-[#4b615b]">{item.summary}</p> : null}
                  <time className="mt-auto text-xs text-[#687d74]" dateTime={item.publishedAt.toISOString()}>{policyDateLabel(item.publishedAt)}</time>
                </article>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <Link href={policyIndexPath} className="mt-10 inline-flex items-center gap-2 text-sm font-semibold text-[#096b57] hover:underline">
        <span aria-hidden="true">←</span>返回政策资讯中心
      </Link>
    </main>
  );
}
