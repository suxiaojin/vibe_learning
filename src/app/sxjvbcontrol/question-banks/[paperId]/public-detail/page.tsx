import { createHash } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RichTextContent } from "@/components/rich-text-content";
import { requireAdmin } from "@/lib/auth";
import { publicQuestionHtml } from "@/lib/guest-question-html";
import { prisma } from "@/lib/prisma";
import { isPastExamSelectedForHomepage, publicPastExamOptions } from "@/lib/public-past-exam";
import { publicPastExamPath } from "@/lib/public-past-exam-path";
import { richTextToPlainText } from "@/lib/rich-text-plain";
import { savePublicPastExamDetail } from "./actions";
import { PublicPastExamPreviewFields, type PreviewQuestion } from "./preview-fields";

type Props = {
  params: Promise<{ paperId: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
};

export default async function AdminPastExamPublicDetailPage({ params, searchParams }: Props) {
  await requireAdmin();
  const [{ paperId }, { saved, error }] = await Promise.all([params, searchParams]);
  const [paper, settings] = await Promise.all([
    prisma.examPaper.findFirst({
      where: { id: paperId, paperType: "real_exam", isCrossRegionCopy: false },
      select: {
        id: true, title: true, regionId: true, ownerType: true, publicSubjectId: true, majorId: true,
        description: true, status: true, publicDetailPublished: true,
        questions: {
          where: { question: { status: "published" } },
          select: {
            id: true, publicPreviewQuestionUpdatedAt: true, publicPreviewAnalysis: true,
            question: { select: { stem: true, options: true, analysis: true, updatedAt: true } }
          },
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }]
        }
      }
    }),
    prisma.systemSetting.findUnique({ where: { id: "default" }, select: { homepageContent: true } })
  ]);
  if (!paper) notFound();
  const featured = isPastExamSelectedForHomepage(settings?.homepageContent, paper);
  const previewQuestions: PreviewQuestion[] = paper.questions.map(({ id, question, publicPreviewQuestionUpdatedAt, publicPreviewAnalysis }, index) => {
    const revision = question.updatedAt.toISOString();
    const approved = publicPreviewQuestionUpdatedAt?.getTime() === question.updatedAt.getTime();
    const summary = richTextToPlainText(question.stem).replace(/\s+/g, " ");
    return {
      id,
      revision,
      initialMode: approved ? (publicPreviewAnalysis ? "analysis" : "stem") : "private",
      content: (
        <details className="min-w-0 flex-1 basis-52 text-sm text-slate-700">
          <summary className="cursor-pointer break-words font-semibold">第 {index + 1} 题 · {summary.slice(0, 68) || "查看题干"}{summary.length > 68 ? "…" : ""}</summary>
          <RichTextContent className="mt-2" value={publicQuestionHtml(question.stem)} />
          {publicPastExamOptions(question.options).map(({ key, html }, position) => (
            <div key={`${key}:${position}`} className="mt-1 flex gap-2"><span>{key}.</span><RichTextContent value={html} /></div>
          ))}
          {question.analysis.trim() ? <div className="mt-2 bg-slate-50 p-2">
            <p className="font-semibold">解析</p><RichTextContent value={publicQuestionHtml(question.analysis)} />
          </div> : null}
        </details>
      )
    };
  });
  // Discard drafts when a new set of saved authorizations or question revisions arrives.
  const previewKey = createHash("sha256")
    .update(JSON.stringify([paperId, previewQuestions.map(({ id, revision, initialMode }) => [id, revision, initialMode])]))
    .digest("hex");

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Link href={`/sxjvbcontrol/question-banks/${paperId}`} className="secondary-button rounded-none">返回题库</Link>
      <form action={savePublicPastExamDetail} className="space-y-5 border border-slate-200 bg-white p-5">
        <input type="hidden" name="paperId" value={paperId} />
        <div>
          <h1 className="text-xl font-black text-ink">公开试卷详情</h1>
          <p className="mt-1 text-slate-600">{paper.title}</p>
          <p className="mt-1 break-all text-sm text-slate-600">固定地址 {publicPastExamPath(paperId)}</p>
        </div>
        {saved ? <p role="status" className="bg-teal-50 p-3 text-sm text-teal">公开详情已保存。</p> : null}
        {error ? <p role="alert" className="bg-red-50 p-3 text-sm text-red-700">
          {error === "stale" ? "选中的题目已更新或撤下。请核对当前内容后重新授权。" : "试卷介绍最多填写 1000 字。"}
        </p> : null}
        <div className="space-y-1">
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <input type="checkbox" name="published" defaultChecked={featured || paper.publicDetailPublished} disabled={featured} />
            公开详情并加入站点地图
          </label>
          {featured ? <p className="text-sm text-slate-600">这份试卷已在首页展示。取消首页展示后，可在这里下线详情。</p> : null}
          {paper.status !== "published" ? <p className="text-sm text-slate-600">题库发布后，详情页对访客开放。</p> : null}
        </div>
        <label className="grid gap-1 text-sm font-semibold text-slate-700">
          试卷介绍
          <textarea name="description" defaultValue={paper.description ?? ""} maxLength={1000} rows={4} className="input rounded-none"
            placeholder="留空时使用地区、科目和题型生成介绍" />
        </label>
        <section aria-labelledby="public-preview-heading">
          <h2 id="public-preview-heading" className="font-bold text-ink">题目预览与解析授权</h2>
          <p className="mt-1 text-sm text-slate-600">请选择可公开的题目。题目更新后需重新授权。</p>
          {previewQuestions.length ? <PublicPastExamPreviewFields key={previewKey} questions={previewQuestions} />
            : <p className="mt-3 text-sm text-slate-600">暂无已发布的题目。</p>}
        </section>
        <button type="submit" className="primary-button rounded-none">保存公开详情</button>
      </form>
    </div>
  );
}
