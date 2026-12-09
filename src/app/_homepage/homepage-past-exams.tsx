"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BookOpen, FileText } from "lucide-react";
import { ProjectPurchaseFeedback } from "@/components/ai-study/project-purchase-feedback";
import { usePastExamPurchase } from "@/app/mock-tests/special/use-past-exam-purchase";
import type { PastExamEntry, PastExamOffer } from "@/lib/past-exam-purchase";
import type { HomepagePastExamCatalog } from "./homepage-past-exam-data";
import styles from "./homepage.module.css";

type Course = HomepagePastExamCatalog[number]["publicSubjects"][number];
type FilterOption = { id: string; name: string };

function PaperFilter({ label, emptyLabel = label, options, value, onChange }: {
  label: string;
  emptyLabel?: string;
  options: FilterOption[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <select
      aria-label={label}
      className={styles.paperFilter}
      data-placeholder={!value}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={!options.length}
    >
      <option value="">{emptyLabel}</option>
      {options.map(({ id, name }) => (
        <option value={id} key={id}>{name}</option>
      ))}
    </select>
  );
}

function PaperColumn({ label, papers = [], placeholder, filterable, pendingId, onOpen }: {
  label: string;
  papers?: Course["papers"];
  placeholder: string;
  filterable: boolean;
  pendingId: string | null;
  onOpen: (id: string) => void;
}) {
  const [paperId, setPaperId] = useState("");
  const showFilter = filterable && papers.length > 1;
  const selectedPaper = showFilter ? papers.find(({ id }) => id === paperId) : undefined;
  const visiblePapers = selectedPaper ? [selectedPaper] : papers;

  return (
    <div role="group" aria-label={label}>
      <h3 className={styles.paperColumnTitle}>{label}</h3>
      {showFilter ? (
        <div className={styles.paperColumnFilter}>
          <PaperFilter
            label={`筛选${label}`}
            emptyLabel="全部题库"
            options={papers.map(({ id, title, year }) => ({ id, name: year == null ? title : `${title}（${year} 年）` }))}
            value={selectedPaper?.id ?? ""}
            onChange={setPaperId}
          />
        </div>
      ) : null}
      <div aria-live="polite">
        {visiblePapers.length ? (
          <ul className={styles.paperRows}>
            {visiblePapers.map(({ id, title, year }) => (
              <li key={id}>
                <button className={styles.paperRow} type="button" disabled={Boolean(pendingId)} onClick={() => onOpen(id)}>
                  <span className={styles.paperIcon}><FileText aria-hidden="true" size={18} /></span>
                  <span className={styles.paperTitle}>{title}{pendingId === id ? "（打开中…）" : ""}</span>
                  {year != null ? <time dateTime={String(year)}>{year} 年</time> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : <p className={styles.paperEmpty}><BookOpen aria-hidden="true" size={20} />{placeholder}</p>}
      </div>
    </div>
  );
}

export function HomepagePastExams({ catalog, defaultPaperIds }: { catalog: HomepagePastExamCatalog; defaultPaperIds: string[] }) {
  const router = useRouter();
  const noticeRef = useRef<HTMLDialogElement>(null);
  const [notice, setNotice] = useState<"login" | "mismatch" | "account-unavailable" | "error" | null>(null);
  const [errorText, setErrorText] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [accountPaper, setAccountPaper] = useState<{ offer: PastExamOffer; courseKey: "major" | "public_subject"; entry?: PastExamEntry } | null>(null);
  const [regionId, setRegionId] = useState("");
  const [publicSubjectId, setPublicSubjectId] = useState("");
  const [majorId, setMajorId] = useState("");

  const region = catalog.find(({ id }) => id === regionId);
  const publicSubjects = region?.publicSubjects ?? [];
  const majors = region?.majors ?? [];
  const publicSubject = publicSubjects.find(({ id }) => id === publicSubjectId);
  const major = majors.find(({ id }) => id === majorId);
  const regionPlaceholder = catalog.length ? "请先选择区域" : "暂无相关真题";
  const featured = new Set(defaultPaperIds);
  const defaultPapers = (column: "publicSubjects" | "majors") => catalog.flatMap((entry) =>
    entry[column].flatMap(({ papers }) => papers.filter(({ id }) => featured.has(id)))
  );

  useEffect(() => {
    if (notice && !noticeRef.current?.open) noticeRef.current?.showModal();
    if (!notice && noticeRef.current?.open) noticeRef.current.close();
  }, [notice]);

  async function openPaper(id: string) {
    if (pendingId) return;
    setPendingId(id);
    try {
      const response = await fetch(`/api/homepage/past-exams/${encodeURIComponent(id)}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message || "题库暂不可用，请稍后重试。");
      if (payload.data.action === "guest") router.push(`/past-exams/guest/${encodeURIComponent(id)}`);
      else if (payload.data.action === "login" || payload.data.action === "mismatch" || payload.data.action === "account-unavailable") setNotice(payload.data.action);
      else if (payload.data.action === "account" && payload.data.offer) setAccountPaper(payload.data);
      else throw new Error("题库暂不可用，请稍后重试。");
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "题库暂不可用，请稍后重试。");
      setNotice("error");
    } finally { setPendingId(null); }
  }

  function changeRegion(id: string) {
    setRegionId(id);
    setPublicSubjectId("");
    setMajorId("");
  }

  return (
    <>
      <div className={styles.paperFilters} role="group" aria-label="真题筛选">
        <PaperFilter label="区域" options={catalog} value={region?.id ?? ""} onChange={changeRegion} />
        <PaperFilter label="公共课" options={publicSubjects} value={publicSubject?.id ?? ""} onChange={setPublicSubjectId} />
        <PaperFilter label="专业课" options={majors} value={major?.id ?? ""} onChange={setMajorId} />
      </div>
      <div className={styles.paperGrid}>
        <PaperColumn
          key={`public:${publicSubject?.id ?? ""}`}
          label="公共课题库"
          papers={region ? publicSubject?.papers : defaultPapers("publicSubjects")}
          filterable={Boolean(publicSubject)}
          pendingId={pendingId}
          onOpen={openPaper}
          placeholder={region ? (publicSubjects.length ? "请选择公共课" : "暂无公共课真题") : regionPlaceholder}
        />
        <PaperColumn
          key={`major:${major?.id ?? ""}`}
          label="专业课题库"
          papers={region ? major?.papers : defaultPapers("majors")}
          filterable={Boolean(major)}
          pendingId={pendingId}
          onOpen={openPaper}
          placeholder={region ? (majors.length ? "请选择专业课" : "暂无专业课真题") : regionPlaceholder}
        />
      </div>
      <dialog ref={noticeRef} onClose={() => setNotice(null)} onClick={(event) => { if (event.target === event.currentTarget) noticeRef.current?.close(); }}
        className="m-auto w-[calc(100%_-_2rem)] max-w-md rounded-xl border border-slate-200 bg-white p-6 text-ink shadow-xl backdrop:bg-black/40" aria-labelledby="homepage-paper-notice-title">
        <h2 id="homepage-paper-notice-title" className="text-lg font-bold">{notice === "login" ? "登录后打开题库" : notice === "mismatch" ? "题库不属于当前学习方案" : "题库暂不可用"}</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">{notice === "login" ? "该题库需要您先登录才能打开" : notice === "mismatch" ? "该题库不属于您的当前学习方案，请前往课程中心查看。" : notice === "account-unavailable" ? "该题库暂未在课程中心开放，请前往课程中心查看。" : errorText}</p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" className="secondary-button px-4" onClick={() => noticeRef.current?.close()}>取消</button>
          {notice === "login" ? <>
            <Link className="secondary-button px-4" href="/register?returnTo=%2Fcourse-center%3Fsetup%3D1">注册</Link>
            <Link className="primary-button px-4" href="/login?returnTo=%2Fcourse-center%3Fsetup%3D1">登录</Link>
          </> : notice === "mismatch" || notice === "account-unavailable" ? <Link className="primary-button px-4" href="/course-center">课程中心</Link> : null}
        </div>
      </dialog>
      {accountPaper ? <AccountPaperLaunch {...accountPaper} onClose={() => setAccountPaper(null)} /> : null}
    </>
  );
}

function AccountPaperLaunch({ offer, courseKey, entry, onClose }: {
  offer: PastExamOffer; courseKey: "major" | "public_subject"; entry?: PastExamEntry; onClose: () => void;
}) {
  const started = useRef(false);
  const purchase = usePastExamPurchase(offer, courseKey, entry);
  useEffect(() => {
    if (!started.current) { started.current = true; purchase.open(); }
  }, []);
  return <ProjectPurchaseFeedback {...purchase.dialogProps} onClose={() => { purchase.dialogProps.onClose(); onClose(); }} />;
}
