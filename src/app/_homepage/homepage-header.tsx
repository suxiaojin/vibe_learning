"use client";

import { BookOpenCheck, LogOut } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useStudentTheme } from "@/components/student-theme-scope";
import { indexImageUrl, indexNavItems as navigation, indexThemeColor, type IndexConfig } from "@/lib/index-homepage-config";
import styles from "./homepage.module.css";

export function HomepageHeader({ config, onHomepage = true, account = null }: { config: IndexConfig["header"]; onHomepage?: boolean; account?: { image: string; name: string } | null }) {
  const { config: themeConfig } = useStudentTheme();
  const headerRef = useRef<HTMLElement>(null);
  const [activeId, setActiveId] = useState<string>(onHomepage ? navigation[0].id : "policies");
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let lastY = window.scrollY;
    const updateVisibility = () => {
      const currentY = Math.max(0, window.scrollY);
      const delta = currentY - lastY;
      if (currentY <= 10) {
        setHidden(false);
        lastY = currentY;
      } else if (Math.abs(delta) > 4) {
        setHidden(delta > 0);
        lastY = currentY;
      }
    };
    window.addEventListener("scroll", updateVisibility, { passive: true });
    return () => window.removeEventListener("scroll", updateVisibility);
  }, []);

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
      const activeLine = header.offsetHeight + 24;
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
    <>
    {hidden ? <div className={styles.headerReveal} aria-hidden="true" onPointerEnter={() => setHidden(false)} /> : null}
    <header className={styles.header} ref={headerRef} data-hidden={hidden} data-light-theme={!themeConfig && config.theme === "default"} style={{ backgroundColor: themeConfig ? "var(--theme-brand)" : indexThemeColor(config.theme) }} onPointerEnter={() => setHidden(false)} onFocusCapture={() => setHidden(false)}>
      <div className={`${styles.container} ${styles.headerInner}`}>
        <div className={styles.brand}>
          {config.logo ? <img className={styles.headerLogo} src={indexImageUrl(config.logo)} alt="" width={26} height={26} /> : <BookOpenCheck aria-hidden="true" size={23} />}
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
        {account ? <div className={styles.accountMenu}>
          <Link className={styles.accountAvatar} href="/learn" aria-label="进入闯关页">
            {account.image ? <img src={account.image} alt="" /> : <span aria-hidden="true">{account.name.slice(0, 1).toUpperCase()}</span>}
          </Link>
          <div className={styles.accountMenuPanel}>
            <form action="/api/auth/logout" method="post">
              <button type="submit"><LogOut aria-hidden="true" size={16} />退出登录</button>
            </form>
          </div>
        </div> : <div className={styles.account}>
          <Link href="/login">{config.login}</Link>
          <Link href="/register">{config.register}</Link>
        </div>}
      </div>
    </header>
    </>
  );
}
