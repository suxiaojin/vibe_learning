"use client";

import { BookOpenCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { indexNavItems as navigation, indexThemeColor, type IndexConfig } from "@/lib/index-homepage-config";
import styles from "./homepage.module.css";

export function HomepageHeader({ config, onHomepage = true }: { config: IndexConfig["header"]; onHomepage?: boolean }) {
  const headerRef = useRef<HTMLElement>(null);
  const [activeId, setActiveId] = useState<string>(onHomepage ? navigation[0].id : "policies");

  useEffect(() => {
    if (!onHomepage) return;
    const header = headerRef.current;
    const page = header?.parentElement;
    if (!header || !page) return;

    const targets = navigation.flatMap(({ id }) => {
      const element = document.getElementById(id);
      return element ? [{ id, element }] : [];
    });
    const scrollRoot = document.scrollingElement ?? document.documentElement;
    let frame = 0;

    const updateActiveSection = () => {
      const activeLine = header.getBoundingClientRect().bottom + 24;
      const atBottom = scrollRoot.scrollTop > 0 &&
        scrollRoot.scrollTop + scrollRoot.clientHeight >= scrollRoot.scrollHeight - 2;
      const current = atBottom ? targets.at(-1) : targets.findLast(({ element }) =>
        element.getBoundingClientRect().top <= activeLine
      );
      setActiveId(current?.id ?? navigation[0].id);
    };

    function scheduleUpdate() {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        updateActiveSection();
      });
    }

    const observer = new ResizeObserver(() => {
      page.style.setProperty("--homepage-header-height", `${header.offsetHeight}px`);
      scheduleUpdate();
    });
    observer.observe(header);
    targets.forEach(({ element }) => observer.observe(element));
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    updateActiveSection();

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      window.cancelAnimationFrame(frame);
      page.style.removeProperty("--homepage-header-height");
    };
  }, [onHomepage]);

  return (
    <header className={styles.header} ref={headerRef} data-light-theme={config.theme === "default"} style={{ backgroundColor: indexThemeColor(config.theme) }}>
      <div className={`${styles.container} ${styles.headerInner}`}>
        <div className={styles.brand}>
          <BookOpenCheck aria-hidden="true" size={23} />
          <span>{config.brand}</span>
        </div>
        <nav aria-label="首页栏目" className={styles.nav}>
          <ul>
            {navigation.map(({ id }, index) => (
              <li key={id}>
                <a href={`${onHomepage ? "" : "/index"}#${id}`} aria-current={id === activeId ? "location" : undefined}>{config.nav[index]}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.account}>
          <Link href="/login">{config.login}</Link>
          <Link href="/register">{config.register}</Link>
        </div>
      </div>
    </header>
  );
}
