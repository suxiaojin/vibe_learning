import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PolicyArticleContent } from "@/app/policies/_article-content";
import { requireAdmin } from "@/lib/auth";
import { policyAdminPath } from "@/lib/policy-article-config";
import { policyLabels } from "@/lib/policy-articles";
import { prisma } from "@/lib/prisma";
import { publishPolicyArticle } from "../../actions";

export const metadata: Metadata = {
  title: "政策资讯草稿预览 - Vibe Learning",
  robots: { index: false, follow: false }
};

export default async function PreviewPolicyArticle({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const [{ error }, article] = await Promise.all([searchParams, prisma.policyArticle.findUnique({
    where: { id }, include: { ...policyLabels, publication: { select: { isPublished: true, revision: true } } }
  })]);
  if (!article) notFound();

  const published = article.publication?.isPublished;
  const sameRevision = published && article.publication?.revision === article.revision;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link className="text-sm font-semibold text-teal hover:underline" href={`${policyAdminPath}/${id}`}>返回编辑</Link>
          <h1 className="mt-2 text-xl font-black text-ink">发布预览</h1>
        </div>
        {sameRevision ? <span className="text-sm text-slate-600">当前版本已发布</span> : (
          <form action={publishPolicyArticle.bind(null, id, article.revision)}>
            <button type="submit" className="primary-button rounded-none">{published ? "发布更新" : "发布文章"}</button>
          </form>
        )}
      </header>
      {error === "stale" ? <p role="alert" className="bg-red-50 p-3 text-sm text-red-800">草稿已有更新。请核对下方最新预览后再发布。</p> : null}
      <PolicyArticleContent article={article} publishedAt={article.publishedAt} />
    </div>
  );
}
