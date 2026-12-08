"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import styles from "./homepage.module.css";

export function HomepageCarousel({ slides, intervalMs }: { slides: { src: string; alt: string }[]; intervalMs: number }) {
  const [selectedIndex, setActiveIndex] = useState(0);
  const [motionAllowed, setMotionAllowed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const activeIndex = selectedIndex % slides.length;
  const canRotate = slides.length > 1;
  const rotating = canRotate && motionAllowed && !hovered && !focused;

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setMotionAllowed(!preference.matches);
    updatePreference();
    preference.addEventListener("change", updatePreference);
    return () => preference.removeEventListener("change", updatePreference);
  }, []);

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(
      () => setActiveIndex((index) => (index + 1) % slides.length),
      intervalMs
    );
    return () => window.clearTimeout(timer);
  }, [activeIndex, intervalMs, rotating, slides.length]);

  function select(index: number) {
    setActiveIndex((index + slides.length) % slides.length);
  }

  return (
    <section
      className={styles.hero}
      aria-label="备考首页轮播"
      aria-roledescription="轮播"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={(event) => setFocused(event.target.matches(":focus-visible"))}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <div className={styles.heroImages} aria-live={rotating ? "off" : "polite"}>
        {slides.map(({ src, alt }, index) => (
          <div className={styles.slide} key={`${src}-${index}`} aria-hidden={index !== activeIndex}>
            <Image src={src} alt={alt} fill unoptimized priority={index === 0} loading={index === 0 ? undefined : "eager"} />
          </div>
        ))}
      </div>
      {canRotate ? <>
      <button className={`${styles.heroArrow} ${styles.previous}`} aria-label="上一张轮播图" type="button" onClick={() => select(activeIndex - 1)}>
        <ChevronLeft aria-hidden="true" size={22} />
      </button>
      <button className={`${styles.heroArrow} ${styles.next}`} aria-label="下一张轮播图" type="button" onClick={() => select(activeIndex + 1)}>
        <ChevronRight aria-hidden="true" size={22} />
      </button>
      <div className={styles.pagination}>
        {slides.map(({ src }, index) => (
          <button key={`${src}-${index}`} type="button" className={styles.dot} aria-label={`显示第 ${index + 1} 张`} aria-current={index === activeIndex} onClick={() => select(index)} />
        ))}
      </div>
      </> : null}
    </section>
  );
}
