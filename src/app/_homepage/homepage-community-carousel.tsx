"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { MessageCircle, NotebookPen, UsersRound } from "lucide-react";
import styles from "./homepage.module.css";

type CommunityScreenshot = { src: string; alt: string };

const placeholders = [
  { title: "备考打卡", icon: NotebookPen },
  { title: "学习交流", icon: MessageCircle },
  { title: "经验分享", icon: UsersRound }
];
const visibleCount = 3;

export function HomepageCommunityCarousel({ title, subtitle, screenshots = [], intervalMs = 7500, guest = false }: {
  title: string;
  subtitle: string;
  screenshots?: CommunityScreenshot[];
  intervalMs?: number;
  guest?: boolean;
}) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [motionAllowed, setMotionAllowed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const screenshotCount = screenshots.length;
  const canRotate = screenshotCount > visibleCount;
  const trackIndex = canRotate ? Math.min(slideIndex, screenshotCount) : 0;
  const atLoopEnd = canRotate && trackIndex === screenshotCount;
  const activeIndex = atLoopEnd ? 0 : trackIndex;
  // Slide forward onto a copy of the first view before resetting the track.
  const trackScreenshots = canRotate ? [...screenshots, ...screenshots.slice(0, visibleCount)] : screenshots;
  const rotating = canRotate && motionAllowed && !hovered && !focused;

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    function updateMotion() {
      setMotionAllowed(!preference.matches);
    }
    updateMotion();
    preference.addEventListener("change", updateMotion);
    return () => preference.removeEventListener("change", updateMotion);
  }, []);

  useEffect(() => {
    if (!rotating || atLoopEnd) return;
    const timer = window.setTimeout(() => setSlideIndex(trackIndex + 1), intervalMs);
    return () => window.clearTimeout(timer);
  }, [atLoopEnd, intervalMs, rotating, trackIndex]);

  useEffect(() => {
    if (!atLoopEnd) return;
    // A canceled or skipped CSS transition may not emit transitionend.
    const timer = window.setTimeout(() => setSlideIndex(0), motionAllowed ? 1000 : 0);
    return () => window.clearTimeout(timer);
  }, [atLoopEnd, motionAllowed]);

  const track = (
    <ul
      className={styles.communityTrack}
      data-at-start={trackIndex === 0}
      aria-label="社区截图"
      style={{ transform: `translateX(calc(${-trackIndex} * (100% + var(--community-gap)) / 3))` }}
      onTransitionEnd={(event) => {
        if (atLoopEnd && event.target === event.currentTarget && event.propertyName === "transform") {
          setSlideIndex(0);
        }
      }}
    >
      {trackScreenshots.length ? trackScreenshots.map(({ src, alt }, index) => (
        <li
          className={styles.communityCard}
          key={`${src}-${index}`}
          aria-hidden={index < trackIndex || index >= trackIndex + visibleCount}
        >
          <Image src={src} alt={alt} fill unoptimized sizes="(max-width: 1304px) 32vw, 402px" />
        </li>
      )) : placeholders.map(({ title, icon: Icon }) => (
        <li className={`${styles.communityCard} ${styles.communityPlaceholder}`} key={title}>
          <span><Icon aria-hidden="true" size={25} strokeWidth={1.7} /></span>
          <span>{title}</span>
        </li>
      ))}
    </ul>
  );

  return (
    <div
      role={canRotate ? "group" : undefined}
      aria-label={canRotate ? "社区截图" : undefined}
      aria-roledescription={canRotate ? "轮播" : undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <div className={styles.sectionHeading}>
        <h2 id="community-title">{title}</h2>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>

      {canRotate ? (
        <p className="sr-only" aria-live={rotating ? "off" : "polite"}>
          从第 {activeIndex + 1} 张开始，共 {screenshotCount} 张。
        </p>
      ) : null}
      {guest && screenshotCount > 0 ? (
        <Link className={`${styles.communityViewport} ${styles.communityLink}`} href="/buddy-circle" aria-label="进入一起上岸" prefetch={false}>
          {track}
        </Link>
      ) : <div className={styles.communityViewport}>{track}</div>}
    </div>
  );
}
