import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { policyDateLabel } from "@/lib/policy-article-config";

type Article = {
  title: string;
  author: string | null;
  summary: string;
  body: string;
  sourceName: string | null;
  sourceUrl: string | null;
};

export function PolicyArticleContent({ article, publishedAt }: { article: Article; publishedAt?: Date }) {
  return (
    <article className="min-w-0">
      <header className="mb-7 space-y-4">
        <h1 className="break-words text-3xl font-black leading-snug text-[#152824] sm:text-4xl">{article.title}</h1>
        {article.author || publishedAt ? <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-[#687d74]">
          {article.author ? <span>作者：{article.author}</span> : null}
          {publishedAt ? <time dateTime={publishedAt.toISOString()}>{policyDateLabel(publishedAt)}</time> : null}
        </p> : null}
        {article.summary ? <p className="whitespace-pre-line break-words leading-7 text-[#29443a]">{article.summary}</p> : null}
      </header>
      <div className="space-y-4 break-words leading-8 text-[#243932] [&_a]:font-semibold [&_a]:text-[#096b57] [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-[#a7dfc3] [&_blockquote]:pl-4 [&_h2]:pt-3 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:pt-2 [&_h3]:text-xl [&_h3]:font-bold [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:whitespace-pre-line [&_pre]:overflow-x-auto [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:px-3 [&_th]:border [&_th]:px-3 [&_ul]:list-disc [&_ul]:pl-6">
        <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml disallowedElements={["img"]} components={{
          h1: ({ children }) => <h2>{children}</h2>
        }}>{article.body}</ReactMarkdown>
      </div>
      {article.sourceName || article.sourceUrl ? (
        <footer className="mt-8 text-sm text-[#4b615b]">
          <span className="mr-3 font-semibold">信息来源</span>
          {article.sourceUrl ? (
            <a className="break-words font-semibold text-[#096b57] underline underline-offset-2" href={article.sourceUrl}>
              {article.sourceName || "查看原文"}
            </a>
          ) : article.sourceName}
        </footer>
      ) : null}
    </article>
  );
}
