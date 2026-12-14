"use client";

import { useEffect, useState } from "react";

export function PastExamTypeNavigation({ sections }: { sections: readonly { id: string; label: string }[] }) {
  const [activeId, setActiveId] = useState(sections.at(0)?.id);

  useEffect(() => {
    function updateActiveSection() {
      let current = sections.at(0)?.id;
      for (const { id } of sections) {
        const section = document.getElementById(id);
        if (section && section.getBoundingClientRect().top <= 96) current = id;
      }
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
        // A short final section can keep a link target from reaching the sticky bar.
        const target = sections.find(({ id }) => window.location.hash === `#${id}`);
        const targetTop = target && document.getElementById(target.id)?.getBoundingClientRect().top;
        if (target && targetTop !== undefined && targetTop > 96 && targetTop < window.innerHeight) current = target.id;
        else if (window.scrollY > 0) current = sections.at(-1)?.id;
      }
      setActiveId(current);
    }

    updateActiveSection();
    window.addEventListener("scroll", updateActiveSection, { passive: true });
    window.addEventListener("hashchange", updateActiveSection);
    return () => {
      window.removeEventListener("scroll", updateActiveSection);
      window.removeEventListener("hashchange", updateActiveSection);
    };
  }, [sections]);

  return (
    <nav aria-label="题型导航" className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-7 overflow-x-auto rounded-b-2xl border-b border-slate-100 bg-white px-4 sm:px-8">
      {sections.map(({ id, label }) => (
        <a key={id} href={`#${id}`} aria-current={activeId === id ? "location" : undefined} onClick={() => setActiveId(id)}
          className={`whitespace-nowrap border-b-2 px-1 py-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal/25 ${activeId === id ? "border-teal text-teal" : "border-transparent text-slate-600 hover:border-teal hover:text-teal"}`}>
          {label}
        </a>
      ))}
    </nav>
  );
}
