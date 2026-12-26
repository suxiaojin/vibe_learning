import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, CircleMinus } from "lucide-react";
import { EmptyMockTestState, MockTestPageFrame } from "@/app/mock-tests/mock-test-components";
import { SpecialPracticeProgress } from "@/app/mock-tests/special/special-practice-progress";
import { GuestPastExamList, PastExamList } from "@/app/mock-tests/special/past-exam-list";
import { getPastExams, listPastExamSummaries } from "@/lib/past-exams";
import { unreadPastExamBadgeVersion } from "@/lib/past-exam-new-badge";
import { publishedPastExamScope } from "@/lib/past-exam-purchase";
import { ChallengeDifficultyStars } from "@/components/challenge-difficulty-stars";
import { GuestLoginButton } from "@/components/guest-login-reminder";
import { getCurrentUser } from "@/lib/auth";
import { readCoursePreview, withCoursePreview } from "@/lib/course-preview";
import { getGuestFoundationProfile } from "@/lib/guest-learning";
import {
  getMockTestContext,
  listGuestSpecialPracticeSections,
  normalizeMockTestCourseKey,
  type MockTestSectionSummary
} from "@/lib/mock-tests";

const PAGE_SIZE = 10;
type PracticeListRow = MockTestSectionSummary & { questionIds?: string[] };

export default async function SpecialPracticePage({
  searchParams
}: {
  searchParams?: Promise<{ course?: string; page?: string; tab?: string; preview?: string }>;
}) {
  const [account, query] = await Promise.all([getCurrentUser(), searchParams]);
  const preview = readCoursePreview(query?.preview)?.key;
  const user = preview ? null : account;
  const courseKey = normalizeMockTestCourseKey(query?.course);
  const isPast = query?.tab === "past";
  const guest = user ? null : await getGuestFoundationProfile(preview);
  const context = isPast || !user ? null : await getMockTestContext(user.id, courseKey);
  const guestPractice = isPast || user ? null : await listGuestSpecialPracticeSections(guest?.profile || null, courseKey);
  const pastExams = isPast && user ? await getPastExams(user.id, courseKey) : null;
  const guestPastExams = isPast && guest ? await listPastExamSummaries(publishedPastExamScope(guest.profile, courseKey)) : null;
  const practiceSections: PracticeListRow[] = context?.practiceSections.map(({ questions, ...section }) => ({
    ...section, questionCount: questions.length, questionIds: questions.map(({ id }) => id)
  })) || guestPractice?.practiceSections || [];
  const totalSections = practiceSections.length;
  const totalPages = Math.max(1, Math.ceil(totalSections / PAGE_SIZE));
  const currentPage = normalizePage(query?.page, totalPages);
  const offset = (currentPage - 1) * PAGE_SIZE;
  const visibleSections = practiceSections.slice(offset, offset + PAGE_SIZE);

  return (
    <MockTestPageFrame>
      <Link className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-teal" href="/course-center">
        <ArrowLeft size={22} />
        返回课程中心
      </Link>
      <nav aria-label="练习分类" className="mb-6 flex gap-8 border-b border-slate-200">
        <Link className={`border-b-2 px-2 py-4 font-semibold ${!isPast ? "border-teal text-teal" : "border-transparent text-slate-500"}`} href={withCoursePreview(`/mock-tests/special?course=${courseKey}`, preview)}>专项练习</Link>
        <Link className={`border-b-2 px-2 py-4 font-semibold ${isPast ? "border-teal text-teal" : "border-transparent text-slate-500"}`} href={withCoursePreview(`/mock-tests/special?course=${courseKey}&tab=past`, preview)}>历年真题</Link>
      </nav>
      {isPast ? (
        user && pastExams?.ownerName
          ? <PastExamList courseKey={courseKey} userId={user.id} papers={pastExams.papers.map((paper) => ({ id: paper.id, title: paper.title, diamondPrice: paper.diamondPrice, purchased: paper.purchases.length > 0, showNew: unreadPastExamBadgeVersion(paper) !== undefined, questionIds: paper.questions.map((item) => item.question.id) }))} />
          : guestPastExams ? <GuestPastExamList papers={guestPastExams} />
          : <EmptyMockTestState title="还没有可用课程" description="请先回到课程中心保存公共课和专业课。" />
      ) : !(context?.group || guestPractice?.group) ? (
        <EmptyMockTestState description="请先回到课程中心保存公共课和专业课，系统会按你的课程生成练习入口。" title="还没有可用课程" />
      ) : totalSections === 0 ? (
        <EmptyMockTestState description="管理员还没有为当前课程发布专项练习关卡。" title="还没有专项练习" />
      ) : (
        <SpecialPracticeTable
          courseKey={courseKey}
          currentPage={currentPage}
          guest={!user}
          preview={preview}
          sections={visibleSections}
          totalPages={totalPages}
        />
      )}
    </MockTestPageFrame>
  );
}

function SpecialPracticeTable({
  courseKey,
  guest,
  preview,
  sections,
  currentPage,
  totalPages
}: {
  courseKey: "public_subject" | "major";
  guest: boolean;
  preview?: string;
  sections: PracticeListRow[];
  currentPage: number;
  totalPages: number;
}) {
  return (
    <section className="overflow-hidden rounded-[22px] border border-slate-200/80 bg-white shadow-[0_18px_50px_rgba(15,23,42,0.06)]">
      <div className="overflow-x-auto">
        <div className="min-w-[920px]">
          <div className="grid min-h-[64px] grid-cols-[minmax(300px,1fr)_180px_260px_124px] items-center bg-slate-50/90 px-5 text-sm font-semibold text-slate-500">
            <div>知识点</div>
            <div className="text-center">难度</div>
            <div className="text-center">进度</div>
            <div className="text-right">操作</div>
          </div>

          <div className="py-2">
            {sections.map((section, index) => (
              <SpecialPracticeRow
                key={section.id}
                courseKey={courseKey}
                guest={guest}
                preview={preview}
                section={section}
                toneIndex={index}
              />
            ))}
          </div>
        </div>
      </div>

      {totalPages > 1 && <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 px-5 py-4 text-sm font-medium text-slate-500">
          <nav className="flex items-center gap-2" aria-label="专项练习分页">
            <PageLink courseKey={courseKey} preview={preview} disabled={currentPage <= 1} page={currentPage - 1}>
              上一页
            </PageLink>
            <span className="px-2 font-semibold text-slate-700">
              {currentPage} / {totalPages}
            </span>
            <PageLink courseKey={courseKey} preview={preview} disabled={currentPage >= totalPages} page={currentPage + 1}>
              下一页
            </PageLink>
          </nav>
      </footer>}
    </section>
  );
}

function SpecialPracticeRow({
  courseKey,
  guest,
  preview,
  section,
  toneIndex
}: {
  courseKey: "public_subject" | "major";
  guest: boolean;
  preview?: string;
  section: PracticeListRow;
  toneIndex: number;
}) {
  return (
    <div className="grid min-h-[68px] grid-cols-[minmax(300px,1fr)_180px_260px_124px] items-center border-t border-slate-100 px-5 text-[15px] text-slate-600 transition hover:bg-teal/5">
      <div className="flex min-w-0 items-center gap-2 pr-4">
        <CircleMinus className="shrink-0 text-teal" size={22} strokeWidth={2.5} />
        <div className="min-w-0">
          <span className="block truncate font-semibold text-ink">{section.title}</span>
          {section.scopeType === "chapter" ? (
            <span className="mt-0.5 block truncate text-xs font-medium text-slate-400">{section.courseTitle}</span>
          ) : null}
        </div>
      </div>
      <div className="flex items-center justify-center gap-2">
        {section.difficultyRating == null ? (
          <span className="text-xs font-medium text-slate-400">未设置</span>
        ) : (
          <ChallengeDifficultyStars compact value={section.difficultyRating} />
        )}
      </div>
      <SpecialPracticeProgress guestQuestionCount={guest ? section.questionCount : undefined} questionIds={section.questionIds || []} sectionId={section.id} toneIndex={toneIndex} />
      <div className="text-right">
        {guest ? <GuestLoginButton className="primary-button min-h-11 bg-teal px-4 text-sm" message={preview ? "当前为游客体验，答题请使用自己的学习方案" : "登录后可开始答题"}>开始答题</GuestLoginButton> : <Link
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-teal px-4 text-sm font-semibold text-white transition hover:bg-teal/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/25"
          href={buildPracticeHref(courseKey, section.id)}
        >
          开始答题
        </Link>}
      </div>
    </div>
  );
}

function buildPracticeHref(courseKey: "public_subject" | "major", sectionId: string) {
  return `/mock-tests/special/${sectionId}?course=${courseKey}`;
}

function PageLink({
  courseKey,
  preview,
  page,
  disabled,
  children
}: {
  courseKey: "public_subject" | "major";
  preview?: string;
  page: number;
  disabled: boolean;
  children: ReactNode;
}) {
  return disabled ? (
    <span className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-slate-300">{children}</span>
  ) : (
    <Link
      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-600 transition hover:border-teal/40 hover:text-teal"
      href={withCoursePreview(buildPageHref(courseKey, page), preview)}
    >
      {children}
    </Link>
  );
}

function normalizePage(value: string | undefined, totalPages: number) {
  const parsed = Number.parseInt(String(value || "1"), 10);
  if (!Number.isFinite(parsed) || parsed <= 1) {
    return 1;
  }
  return Math.min(parsed, totalPages);
}

function buildPageHref(courseKey: "public_subject" | "major", page: number) {
  const params = new URLSearchParams({ course: courseKey });
  if (page > 1) {
    params.set("page", String(page));
  }
  return `/mock-tests/special?${params.toString()}`;
}
