"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, MessageCircle, NotebookPen, Pause, Play, UsersRound } from "lucide-react";
import styles from "./homepage.module.css";

type CommunityScreenshot = { src: string; alt: string };

const placeholders = [
  { title: "备考打卡", icon: NotebookPen },
  { title: "学习交流", icon: MessageCircle },
  { title: "经验分享", icon: UsersRound }
];
const visibleCount = 3;

function moveBy(index: number, direction: number, length: number) {
  const next = index + direction;
  return { index: (next + length) % length, wrapped: next < 0 || next >= length };
}

export function HomepageCommunityCarousel({ title, subtitle, screenshots = [], intervalMs = 7500 }: {
  title: string;
  subtitle: string;
  screenshots?: CommunityScreenshot[];
  intervalMs?: number;
}) {
  const [position, setPosition] = useState({ index: 0, wrapped: false });
  const [playing, setPlaying] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const screenshotCount = screenshots.length;
  const canRotate = screenshotCount > visibleCount;
  const activeIndex = canRotate ? position.index % screenshotCount : 0;
  // Repeat the first two images so the last position still shows three cards.
  const trackScreenshots = canRotate ? [...screenshots, ...screenshots.slice(0, visibleCount - 1)] : screenshots;
  const rotating = canRotate && playing && !hovered && !focused;

  useEffect(() => {
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(
      () => setPosition(moveBy(activeIndex, 1, screenshotCount)),
      intervalMs
    );
    return () => window.clearTimeout(timer);
  }, [activeIndex, intervalMs, rotating, screenshotCount]);

  function move(direction: number) {
    setPosition(moveBy(activeIndex, direction, screenshotCount));
  }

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
      <div className={`${styles.sectionHeading} ${styles.communityHeading}`}>
        <h2 id="community-title">{title}</h2>
        {subtitle ? <p>{subtitle}</p> : null}
        {canRotate ? (
          <div className={styles.communityControls}>
            <button type="button" aria-label={playing ? "暂停社区截图轮播" : "播放社区截图轮播"} onClick={() => setPlaying(!playing)}>
              {playing ? <Pause aria-hidden="true" size={16} /> : <Play aria-hidden="true" size={16} />}
            </button>
            <button type="button" aria-label="上一张社区截图" onClick={() => move(-1)}>
              <ChevronLeft aria-hidden="true" size={19} />
            </button>
            <button type="button" aria-label="下一张社区截图" onClick={() => move(1)}>
              <ChevronRight aria-hidden="true" size={19} />
            </button>
          </div>
        ) : null}
      </div>

      {canRotate ? (
        <p className="sr-only" aria-live={rotating ? "off" : "polite"}>
          从第 {activeIndex + 1} 张开始，共 {screenshotCount} 张。
        </p>
      ) : null}
      <div className={styles.communityViewport}>
        <ul
          className={styles.communityTrack}
          data-wrapped={position.wrapped}
          aria-label="社区截图"
          style={{ transform: `translateX(calc(${-activeIndex} * (100% + var(--community-gap)) / 3))` }}
        >
          {trackScreenshots.length ? trackScreenshots.map(({ src, alt }, index) => (
            <li
              className={styles.communityCard}
              key={`${src}-${index}`}
              aria-hidden={index < activeIndex || index >= activeIndex + visibleCount}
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
      </div>
    </div>
  );
}
