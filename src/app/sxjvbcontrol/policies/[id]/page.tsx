import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { policyAdminPath, policyArticlePath, policyDateLabel, policyDateTimeInput, policySiteOrigin } from "@/lib/policy-article-config";
import { listPolicyOptions } from "@/lib/policy-articles";
import { prisma } from "@/lib/prisma";
import { PolicyArticleForm } from "../_article-form";

const notices: Record<string, string> = {
  saved: "草稿已保存。",
  published: "文章已发布到前台。"
};

export default async function EditPolicyArticle({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const [{ notice, error }, article] = await Promise.all([searchParams, prisma.policyArticle.findUnique({
    where: { id }, include: { regionOption: { select: { provinceCode: true } }, publication: { select: { isPublished: true, revision: true, regionOption: { select: { provinceCode: true } } } } }
  })]);
  if (!article) notFound();
  const options = await listPolicyOptions([article.region, article.category]);

  const publication = article.publication;
  const publicPath = policyArticlePath(article.slug, publication?.isPublished ? publication.regionOption.provinceCode : article.regionOption.provinceCode);
  return (
    <div className="space-y-5">
      <Link href={policyAdminPath} className="text-sm font-semibold text-teal hover:underline">返回文章管理</Link>
      <header>
        <h1 className="text-2xl font-black text-ink">编辑政策资讯</h1>
        <p className="mt-1 break-all text-sm text-slate-600">文章地址 {policySiteOrigin}{publicPath}</p>
      </header>
      {notice && Object.hasOwn(notices, notice) ? <p role="status" className="bg-emerald-50 p-3 text-sm text-emerald-900">{notices[notice]}</p> : null}
      {error === "delete-stale" ? <p role="alert" className="bg-red-50 p-3 text-sm text-red-800">文章已有更新，请检查最新版本后再删除。</p> : null}
      {publication?.isPublished && article.revision !== publication.revision ? <p className="text-sm text-slate-600">当前有待发布的修改，访客仍可阅读上一次发布的版本。</p> : null}
      <PolicyArticleForm key={article.revision} article={article} currentYear={Number(policyDateLabel(new Date()).slice(0, 4))} currentTime={policyDateTimeInput(new Date())} options={options} />
    </div>
  );
}
