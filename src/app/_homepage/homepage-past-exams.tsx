"use client";

import { useState } from "react";
import { BookOpen, FileText } from "lucide-react";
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

function PaperColumn({ label, papers = [], placeholder, filterable }: {
  label: string;
  papers?: Course["papers"];
  placeholder: string;
  filterable: boolean;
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
              <li className={styles.paperRow} key={id}>
                <span className={styles.paperIcon}><FileText aria-hidden="true" size={18} /></span>
                <span className={styles.paperTitle}>{title}</span>
                {year != null ? <time dateTime={String(year)}>{year} 年</time> : null}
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
      <div className={styles.paperGrid}>
        <PaperColumn
          key={`public:${publicSubject?.id ?? ""}`}
          label="公共课题库"
          papers={region ? publicSubject?.papers : defaultPapers("publicSubjects")}
          filterable={Boolean(publicSubject)}
          placeholder={region ? (publicSubjects.length ? "请选择公共课" : "暂无公共课真题") : regionPlaceholder}
        />
        <PaperColumn
          key={`major:${major?.id ?? ""}`}
          label="专业课题库"
          papers={region ? major?.papers : defaultPapers("majors")}
          filterable={Boolean(major)}
          placeholder={region ? (majors.length ? "请选择专业课" : "暂无专业课真题") : regionPlaceholder}
        />
      </div>
    </>
  );
}
