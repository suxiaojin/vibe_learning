"use client";

import Link from "next/link";
import { useState } from "react";
import { BookOpen, FileText } from "lucide-react";
import { publicPastExamPath } from "@/lib/public-past-exam-path";
import { PastExamLaunch } from "./past-exam-launch";
import type { HomepagePastExamCatalog } from "./homepage-past-exam-data";
import styles from "./homepage.module.css";

type Course = HomepagePastExamCatalog[number]["publicSubjects"][number];
type FilterOption = { id: string; name: string };

function PaperFilter({ label, options, value, onChange }: {
  label: string;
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
      <option value="">{label}</option>
      {options.map(({ id, name }) => (
        <option value={id} key={id}>{name}</option>
      ))}
    </select>
  );
}

function PaperColumn({ label, papers = [], placeholder, pendingId, onOpen }: {
  label: string;
  papers?: Course["papers"];
  placeholder: string;
  pendingId: string | null;
  onOpen: (id: string) => void;
}) {
  return (
    <div role="group" aria-label={label}>
      <h3 className={styles.paperColumnTitle}>{label}</h3>
      <div aria-live="polite">
        {papers.length ? (
          <ul className={styles.paperRows}>
            {papers.map(({ id, title, year }) => (
              <li key={id} className={styles.paperRow}>
                <Link className={styles.paperLink} href={publicPastExamPath(id)} prefetch={false}>
                  <span className={styles.paperIcon}><FileText aria-hidden="true" size={18} /></span>
                  <span className={styles.paperTitle}>{title}</span>
                  {year != null ? <time dateTime={String(year)}>{year} 年</time> : null}
                </Link>
                <button className={styles.paperPractice} type="button" disabled={Boolean(pendingId)} aria-busy={pendingId === id}
                  aria-label={pendingId === id ? `正在打开${title}` : `在线答题：${title}`} onClick={() => onOpen(id)}>
                  {pendingId === id ? "打开中…" : "在线答题"}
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
      <PastExamLaunch>{({ pendingId, openPaper }) => (
        <div className={styles.paperGrid}>
          <PaperColumn
            key={`public:${publicSubject?.id ?? ""}`}
            label="公共课题库"
            papers={region ? publicSubject?.papers : defaultPapers("publicSubjects")}
            pendingId={pendingId}
            onOpen={openPaper}
            placeholder={publicSubject ? "暂无已配置的公共课题库" : region ? (publicSubjects.length ? "请选择公共课" : "暂无公共课真题") : defaultPaperIds.length ? regionPlaceholder : "暂无已配置的公共课题库"}
          />
          <PaperColumn
            key={`major:${major?.id ?? ""}`}
            label="专业课题库"
            papers={region ? major?.papers : defaultPapers("majors")}
            pendingId={pendingId}
            onOpen={openPaper}
            placeholder={major ? "暂无已配置的专业课题库" : region ? (majors.length ? "请选择专业课" : "暂无专业课真题") : defaultPaperIds.length ? regionPlaceholder : "暂无已配置的专业课题库"}
          />
        </div>
      )}</PastExamLaunch>
    </>
  );
}
