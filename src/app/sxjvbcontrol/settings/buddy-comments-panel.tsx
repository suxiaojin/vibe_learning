import type { Prisma } from "@prisma/client";
import Link from "next/link";
import { Search, Trash2 } from "lucide-react";
import { ConfirmSubmitButton } from "@/components/confirm-submit-button";
import { BuddyPostImages } from "@/components/buddy-post-images";
import { BuddyPostText } from "@/components/collapsible-post-text";
import { buddyCommentExtrasSelect, serializeBuddyPostExtras } from "@/lib/buddy-post-extras";
import { prisma } from "@/lib/prisma";
import { removeBuddyComment } from "../buddy-comments/actions";

const pageSize = 20;
const path = "/sxjvbcontrol/settings";
const tab = "buddy-comments";
const dateFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "short", timeStyle: "medium", timeZone: "Asia/Shanghai", hour12: false });

export async function BuddyCommentsPanel({ params }: {
  params: { q?: string; status?: string; page?: string; notice?: string };
}) {
  const q = (params.q || "").trim().slice(0, 100);
  const status = params.status === "deleted" || params.status === "active" ? params.status : "all";
  const where: Prisma.BuddyPostCommentWhereInput = {
    ...(status === "active" ? { deletedAt: null } : status === "deleted" ? { deletedAt: { not: null } } : {}),
    ...(q ? { OR: [
      { id: q }, { postId: q },
      { content: { contains: q, mode: "insensitive" } },
      { author: { username: { contains: q, mode: "insensitive" } } },
      { author: { studentProfile: { nickname: { contains: q, mode: "insensitive" } } } },
      { post: { content: { contains: q, mode: "insensitive" } } },
      { post: { author: { username: { contains: q, mode: "insensitive" } } } }
    ] } : {})
  };
  const total = await prisma.buddyPostComment.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const requested = Number(params.page);
  const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, pageCount) : 1;
  const comments = await prisma.buddyPostComment.findMany({
    where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize,
    include: {
      ...buddyCommentExtrasSelect,
      author: { select: { username: true, studentProfile: { select: { nickname: true } } } },
      deletedBy: { select: { username: true, role: true } },
      post: { select: {
        id: true, content: true, type: true, deletedAt: true,
        author: { select: { username: true, studentProfile: { select: { nickname: true } } } }
      } }
    }
  });
  function pageHref(next: number) {
    return `${path}?${new URLSearchParams({ tab, q, status, page: String(next) })}`;
  }

  return (
    <div className="space-y-5">
      <header><h2 className="text-lg font-black text-ink">动态评论管理</h2><p className="mt-1 text-sm text-slate-500">查看、搜索和删除“一起上岸”的评论。</p></header>
      {params.notice === "deleted" && <p className="border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">评论已删除。</p>}
      {params.notice === "unavailable" && <p className="border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">评论已不存在，请刷新列表。</p>}
      <section className="border border-slate-200 bg-white p-4 shadow-sm">
        <form className="flex flex-wrap items-end gap-3" action={path} method="get">
          <input type="hidden" name="tab" value={tab} />
          <label className="min-w-60 flex-1 text-sm font-semibold text-slate-600">搜索<input className="input mt-1 w-full" name="q" defaultValue={q} placeholder="评论内容、作者、动态内容或 ID" maxLength={100} /></label>
          <label className="text-sm font-semibold text-slate-600">状态<select className="input mt-1 min-w-32" name="status" defaultValue={status}><option value="all">全部</option><option value="active">未删除</option><option value="deleted">已删除</option></select></label>
          <button type="submit" className="primary-button"><Search size={16} />查询</button>
          <Link className="secondary-button" href={`${path}?tab=${tab}`}>重置</Link>
        </form>
      </section>
      <section className="overflow-hidden border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600">共 {total} 条评论</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] table-fixed text-left text-sm">
            <thead className="bg-slate-50 text-slate-600"><tr><th className="w-[31%] p-3">评论内容</th><th className="w-[16%] p-3">评论者</th><th className="w-[23%] p-3">所属动态</th><th className="w-[14%] p-3">发布时间</th><th className="w-[11%] p-3">状态</th><th className="w-[5%] p-3">操作</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {comments.map((comment) => (
                <tr key={comment.id} className="align-top">
                  <td className="space-y-2 p-3"><p className="whitespace-pre-wrap break-words leading-6 text-slate-700"><BuddyPostText content={comment.content} mentions={comment.mentions} /></p><BuddyPostImages images={serializeBuddyPostExtras(comment, true).images.map((image) => ({ ...image, url: `${image.url}?admin=1` }))} /><p className="break-all text-xs text-slate-400">{comment.id}</p></td>
                  <td className="p-3"><p className="break-words font-semibold">{comment.author.studentProfile?.nickname || comment.author.username}</p><p className="mt-1 break-all text-xs text-slate-500">@{comment.author.username}</p></td>
                  <td className="p-3"><p className="break-words font-semibold">{comment.post.author.studentProfile?.nickname || comment.post.author.username} · {comment.post.type === "repost" ? "转帖" : "原创"}</p><p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-slate-600">{comment.post.content || "分享动态"}</p><p className="mt-1 break-all text-xs text-slate-400">{comment.postId}</p>{comment.post.deletedAt && <p className="mt-1 text-xs text-coral">动态已删除</p>}</td>
                  <td className="p-3 text-slate-600">{dateFormat.format(comment.createdAt)}</td>
                  <td className="p-3">{comment.deletedAt ? <><span className="font-semibold text-slate-500">已删除</span><p className="mt-1 text-xs text-slate-400">{dateFormat.format(comment.deletedAt)}</p>{comment.deletedBy && <p className="mt-1 break-all text-xs text-slate-500">{comment.deletedBy.role === "admin" ? "管理员" : "用户"} {comment.deletedBy.username}</p>}</> : <span className="font-semibold text-emerald-600">未删除</span>}</td>
                  <td className="p-3">{!comment.deletedAt && <form id={`remove-${comment.id}`} action={removeBuddyComment.bind(null, comment.id, q, status, page)}><ConfirmSubmitButton aria-label="删除评论" title="删除评论" className="grid size-9 place-items-center rounded-lg text-coral hover:bg-coral/10" form={`remove-${comment.id}`} message="确定删除这条评论吗？学生端将不再展示该评论及对应的互动通知。"><Trash2 size={17} /></ConfirmSubmitButton></form>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!comments.length && <p className="p-8 text-center text-sm text-slate-500">没有匹配的评论。</p>}
      </section>
      {pageCount > 1 && <nav className="flex items-center justify-center gap-4 text-sm" aria-label="评论分页">{page > 1 && <Link className="secondary-button" href={pageHref(page - 1)}>上一页</Link>}<span>第 {page} / {pageCount} 页</span>{page < pageCount && <Link className="secondary-button" href={pageHref(page + 1)}>下一页</Link>}</nav>}
    </div>
  );
}
