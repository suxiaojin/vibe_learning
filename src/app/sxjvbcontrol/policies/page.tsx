import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { ConfirmSubmitButton } from "@/components/confirm-submit-button";
import { requireAdmin } from "@/lib/auth";
import { policyAdminPath, policyDateTimeLabel, policyPageNumber } from "@/lib/policy-article-config";
import { policyLabels } from "@/lib/policy-articles";
import { prisma } from "@/lib/prisma";
import { unpublishPolicyArticle } from "./actions";

export default async function PolicyAdminPage({ searchParams }: { searchParams: Promise<{ page?: string; notice?: string; error?: string }> }) {
  await requireAdmin();
  const { page: pageParam, notice, error } = await searchParams;
  const page = policyPageNumber(pageParam);
  const pageSize = 20;
  const [articles, count] = await prisma.$transaction([
    prisma.policyArticle.findMany({
      select: {
        ...policyLabels,
        id: true, title: true, examYear: true, updatedAt: true, revision: true,
        publication: { select: { isPublished: true, revision: true, publishedAt: true } }
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize
    }),
    prisma.policyArticle.count()
  ], { isolationLevel: "RepeatableRead" });
  const pageCount = Math.max(1, Math.ceil(count / pageSize));
  if (page > pageCount) notFound();

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-black text-ink">政策资讯管理</h1>
        <Link className="primary-button rounded-none" href={`${policyAdminPath}/new`}><Plus aria-hidden="true" size={16} />新建文章</Link>
      </header>
      {notice === "unpublished" ? <p role="status" className="bg-emerald-50 p-3 text-sm text-emerald-900">文章已下架，草稿已保留。</p> : null}
      {notice === "deleted" ? <p role="status" className="bg-emerald-50 p-3 text-sm text-emerald-900">文章已删除。</p> : null}
      {error === "stale" ? <p role="alert" className="bg-red-50 p-3 text-sm text-red-800">公开状态已更新，请检查当前版本后再操作。</p> : null}
      {articles.length ? (
        <div className="overflow-x-auto border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="p-3">文章</th>
                <th scope="col" className="p-3">分类</th>
                <th scope="col" className="p-3">状态</th>
                <th scope="col" className="p-3">草稿更新时间</th>
                <th scope="col" className="p-3">操作</th>
              </tr>
            </thead>
            <tbody>
              {articles.map((article) => {
                const path = `${policyAdminPath}/${article.id}`;
                const status = article.publication?.isPublished
                  ? article.publication.revision === article.revision ? "已发布" : "已发布 · 有待发布修改"
                  : article.publication ? "已下架" : "草稿";
                return (
                  <tr key={article.id} className="border-t border-slate-100">
                    <td className="p-3">
                      <Link href={path} className="font-bold text-ink hover:underline">{article.title}</Link>
                      <p className="mt-1 text-slate-600">{article.regionOption.label} · {article.examYear} 年</p>
                    </td>
                    <td className="p-3">{article.categoryOption.label}</td>
                    <td className="p-3">
                      <p>{status}</p>
                      {article.publication?.isPublished ? (
                        <time className="mt-1 block whitespace-nowrap text-xs text-slate-600" dateTime={article.publication.publishedAt.toISOString()}>
                          发布于 {policyDateTimeLabel(article.publication.publishedAt)}
                        </time>
                      ) : null}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <time dateTime={article.updatedAt.toISOString()}>{policyDateTimeLabel(article.updatedAt)}</time>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        {article.publication?.isPublished ? (
                          <form id={`unpublish-${article.id}`} action={unpublishPolicyArticle.bind(null, article.id, article.publication.revision, page)}>
                            <ConfirmSubmitButton form={`unpublish-${article.id}`} className="font-semibold text-red-700 hover:underline"
                              message={`确定下架「${article.title}」？`}>下架</ConfirmSubmitButton>
                          </form>
                        ) : null}
                        <Link className="font-semibold text-teal hover:underline" href={`${path}/preview`}>预览</Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="border border-slate-200 bg-white p-6 text-sm text-slate-600">还没有文章，可以先新建一篇草稿。</p>}
      {pageCount > 1 ? <nav className="flex items-center justify-center gap-4 text-sm" aria-label="文章分页">
        {page > 1 ? <Link className="secondary-button" href={`${policyAdminPath}?page=${page - 1}`}>上一页</Link> : null}
        <span>第 {page} / {pageCount} 页</span>
        {page < pageCount ? <Link className="secondary-button" href={`${policyAdminPath}?page=${page + 1}`}>下一页</Link> : null}
      </nav> : null}
    </div>
  );
}
