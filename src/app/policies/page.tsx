import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  policyArticlePath, policyDateLabel, policyIndexPath, policyOptionIdSchema, policyPageNumber, policySiteOrigin, policyYearSchema
} from "@/lib/policy-article-config";
import { listPolicyOptions, listPolicyYears, listPublishedPolicies } from "@/lib/policy-articles";

type Params = Promise<{ region?: string; category?: string; year?: string; page?: string }>;

async function readFilters(searchParams: Params) {
  const { region, category, year, page } = await searchParams;
  const readRegion = policyOptionIdSchema.safeParse(region);
  const readCategory = policyOptionIdSchema.safeParse(category);
  const readYear = policyYearSchema.safeParse(typeof year === "string" ? year : undefined);
  return {
    region: readRegion.success ? readRegion.data : undefined,
    category: readCategory.success ? readCategory.data : undefined,
    year: readYear.success ? readYear.data : undefined,
    page: policyPageNumber(page)
  };
}

function listPath({ region, category, year, page }: Awaited<ReturnType<typeof readFilters>>) {
  const query = new URLSearchParams();
  if (region) query.set("region", region);
  if (category) query.set("category", category);
  if (year) query.set("year", String(year));
  if (page > 1) query.set("page", String(page));
  return `${policyIndexPath}${query.size ? `?${query}` : ""}`;
}

export async function generateMetadata({ searchParams }: { searchParams: Params }): Promise<Metadata> {
  const filters = await readFilters(searchParams);
  const filtered = Boolean(filters.region || filters.category || filters.year);
  const pageLabel = filters.page > 1 ? ` · 第 ${filters.page} 页` : "";
  return {
    title: `政策资讯中心${pageLabel} - Vibe Learning`,
    description: "查看各地区的专转本与专升本报考政策、考试安排、招生计划和录取资讯。",
    alternates: { canonical: policySiteOrigin + (filtered ? policyIndexPath : listPath(filters)) },
    robots: filtered ? { index: false, follow: true } : undefined
  };
}

type Filters = Awaited<ReturnType<typeof readFilters>>;

function FilterRow({ label, selected, choices, filters, name }: {
  label: string;
  selected?: string | number;
  choices: { value: string; label: string }[];
  filters: Filters;
  name: "region" | "category" | "year";
}) {
  const allChoices = [{ value: "", label: "全部" }, ...choices];
  return (
    <div className="flex items-start gap-3 sm:gap-5">
      <span className="w-16 shrink-0 py-2 text-sm text-[#62776e]">{label}</span>
      <ul className="flex min-w-0 flex-wrap gap-x-1 gap-y-1">
        {allChoices.map(({ value, label: choiceLabel }) => {
          const active = String(selected ?? "") === value;
          const next = {
            ...filters,
            [name]: value ? name === "year" ? Number(value) : value : undefined,
            page: 1
          };
          return (
            <li key={value}>
              <Link
                href={listPath(next)}
                aria-current={active ? "true" : undefined}
                className={`inline-flex min-h-9 items-center rounded-md px-3 text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#096b57] ${active
                  ? "bg-[var(--policy-filter-active-bg)] font-semibold text-[var(--policy-filter-active-fg)]"
                  : "text-[#243932] hover:bg-[#e2eee8] hover:text-[#096b57]"}`}
              >
                {choiceLabel}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default async function PolicyIndex({ searchParams }: { searchParams: Params }) {
  const filters = await readFilters(searchParams);
  const [{ articles, pageCount }, options, years] = await Promise.all([
    listPublishedPolicies(filters), listPolicyOptions(), listPolicyYears()
  ]);
  if (filters.page > pageCount) notFound();

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
      <nav className="mb-6 flex items-center gap-2 text-sm font-semibold text-[#096b57]" aria-label="当前位置">
        <Link className="hover:underline" href="/index#policies">首页</Link>
        <span aria-hidden="true">&gt;</span>
        <span aria-current="page">政策资讯中心</span>
      </nav>
      <h1 className="sr-only">政策资讯中心</h1>
      <div className="space-y-2 rounded-xl bg-[#eaf1ed] px-4 py-4 sm:px-6" aria-label="资讯筛选">
        <FilterRow label="省份" name="region" selected={filters.region} filters={filters}
          choices={options.filter(({ kind }) => kind === "region").map(({ id, label }) => ({ value: id, label }))} />
        <FilterRow label="资讯类别" name="category" selected={filters.category} filters={filters}
          choices={options.filter(({ kind }) => kind === "category").map(({ id, label }) => ({ value: id, label }))} />
        <FilterRow label="年度" name="year" selected={filters.year} filters={filters}
          choices={years.map((year) => ({ value: String(year), label: String(year) }))} />
      </div>
      {articles.length ? (
        <ul className="mt-7">
          {articles.map((article, index) => (
            <li key={article.articleId} className={`flex min-w-0 items-start justify-between gap-4 py-3 ${index > 0 && index % 5 === 0 ? "mt-5 border-t border-dashed border-[#d4e2db] pt-7" : ""}`}>
              <h2 className="min-w-0 break-words text-base leading-6 text-[#213e34]">
                <Link href={policyArticlePath(article.article.slug, article.regionOption.provinceCode)} className="hover:text-[#096b57]">{article.title}</Link>
              </h2>
              <time className="shrink-0 pt-0.5 text-sm text-[#82958c]" dateTime={article.publishedAt.toISOString()}>{policyDateLabel(article.publishedAt)}</time>
            </li>
          ))}
        </ul>
      ) : <p className="mt-7 rounded-xl bg-white p-7 text-center text-[#4b615b]">暂无符合条件的政策资讯。</p>}

      {articles.length ? (
        <nav className="mt-4 flex items-center justify-center gap-3 border-t border-slate-200 pt-4" aria-label="资讯分页">
          {filters.page > 1 ? (
            <Link className="grid size-10 place-items-center rounded text-slate-700 transition hover:bg-slate-100 hover:text-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/20" href={listPath({ ...filters, page: filters.page - 1 })} aria-label="上一页" title="上一页"><ChevronLeft size={17} /></Link>
          ) : <span className="grid size-10 place-items-center text-slate-300" aria-hidden="true"><ChevronLeft size={17} /></span>}
          <form action={policyIndexPath} className="flex items-center gap-4" method="get">
            {filters.region ? <input type="hidden" name="region" value={filters.region} /> : null}
            {filters.category ? <input type="hidden" name="category" value={filters.category} /> : null}
            {filters.year ? <input type="hidden" name="year" value={filters.year} /> : null}
            <label className="sr-only" htmlFor="policy-page-input">跳转到页码</label>
            <input key={filters.page} id="policy-page-input" name="page" type="number" inputMode="numeric"
              min={1} max={pageCount} step={1} defaultValue={filters.page}
              className="h-10 w-12 appearance-none rounded border border-slate-300 bg-white px-1 text-center text-sm font-semibold text-ink outline-none transition focus:border-teal focus:ring-2 focus:ring-teal/15 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
            <span className="text-sm font-semibold text-slate-500">/</span>
            <span className="min-w-4 text-center text-sm font-semibold text-ink">{pageCount}</span>
          </form>
          {filters.page < pageCount ? (
            <Link className="grid size-10 place-items-center rounded text-slate-700 transition hover:bg-slate-100 hover:text-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/20" href={listPath({ ...filters, page: filters.page + 1 })} aria-label="下一页" title="下一页"><ChevronRight size={17} /></Link>
          ) : <span className="grid size-10 place-items-center text-slate-300" aria-hidden="true"><ChevronRight size={17} /></span>}
        </nav>
      ) : null}
    </main>
  );
}
