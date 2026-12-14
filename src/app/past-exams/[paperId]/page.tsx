import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PastExamLaunchButton } from "@/app/_homepage/past-exam-launch";
import { PastExamTypeNavigation } from "@/components/past-exam-type-navigation";
import { RichTextContent } from "@/components/rich-text-content";
import { policySiteOrigin } from "@/lib/policy-article-config";
import { getPublicPastExam, listPublicPastExamPreviewGroups } from "@/lib/public-past-exam";
import { publicPastExamPath } from "@/lib/public-past-exam-path";

type Props = { params: Promise<{ paperId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { paperId } = await params;
  const paper = await getPublicPastExam(paperId);
  if (!paper) return { robots: { index: false } };

  return {
    title: `${paper.title} - Vibe Learning`,
    description: paper.description.replace(/\s+/g, " ").slice(0, 160),
    alternates: { canonical: policySiteOrigin + publicPastExamPath(paperId) }
  };
}

export default async function PublicPastExamPage({ params }: Props) {
  const { paperId } = await params;
  const paper = await getPublicPastExam(paperId);
  if (!paper) notFound();
  const groups = await listPublicPastExamPreviewGroups(paperId);

  return (
    <main className="min-h-screen bg-[#f3f7f5] text-[#152824]">
      <article className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
        <nav aria-label="当前位置" className="text-sm font-semibold text-slate-600">
          <Link className="hover:underline" href="/index#past-papers">返回首页历年真题</Link>
        </nav>
        <header className="space-y-5 rounded-2xl border border-[#d6e5dc] bg-white p-5 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <h1 className="max-w-full break-words text-2xl font-black sm:text-3xl">{paper.title}</h1>
            {paper.questionCount > 0 ? <PastExamLaunchButton paperId={paperId} /> : null}
          </div>
          <dl className="grid grid-cols-2 gap-4 border-t border-[#e4ede8] pt-5 text-sm sm:grid-cols-3">
            <div><dt className="text-slate-600">地区</dt><dd className="mt-1 font-bold">{paper.region}</dd></div>
            <div><dt className="text-slate-600">年份</dt><dd className="mt-1 font-bold">{paper.year == null ? "未标注" : `${paper.year} 年`}</dd></div>
            <div><dt className="text-slate-600">科目</dt><dd className="mt-1 font-bold">{paper.subject}</dd></div>
          </dl>
          <section aria-labelledby="past-exam-intro">
            <h2 id="past-exam-intro" className="font-bold">试卷介绍</h2>
            <p className="mt-2 whitespace-pre-wrap break-words leading-7 text-slate-700">{paper.description}</p>
          </section>
        </header>
        <section aria-labelledby="past-exam-previews" className="rounded-2xl border border-[#d6e5dc] bg-white p-5 sm:p-8">
          <h2 id="past-exam-previews" className="text-xl font-black">题目预览</h2>
          {groups.length ? (
            <div className="mt-3 space-y-5">
              <PastExamTypeNavigation sections={groups.map(({ id, label }) => ({ id, label }))} />
              {groups.map(({ id, label, questions }) => (
                <section key={id} id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-24 rounded-2xl border border-[#e4ede8]">
                  <h3 id={`${id}-heading`} className="sr-only">{label}</h3>
                  <ol className="divide-y divide-[#e4ede8] px-4 sm:px-6">
                    {questions.map(({ id: questionId, number, stem, options, analysis }) => (
                      <li key={questionId} value={number} className="space-y-3 py-5">
                        <div className="flex items-start gap-2">
                          <span className="font-semibold">{number}.</span><RichTextContent className="min-w-0" value={stem} />
                        </div>
                        {options.length ? <ul className="space-y-2">
                          {options.map(({ key, html }, position) => <li key={`${key}:${position}`} className="flex gap-2">
                            <span className="font-semibold">{key}.</span><RichTextContent className="min-w-0" value={html} />
                          </li>)}
                        </ul> : null}
                        {analysis ? <section className="rounded-xl bg-[#edf5f0] p-4">
                          <h4 className="mb-2 font-bold">解析</h4>
                          <RichTextContent value={analysis} />
                        </section> : null}
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          ) : <p className="mt-3 text-sm text-slate-600">这份试卷暂无公开预览题。</p>}
        </section>
      </article>
    </main>
  );
}
