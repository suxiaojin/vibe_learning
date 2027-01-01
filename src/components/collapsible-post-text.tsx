"use client";

import { ArrowRight, ChevronDown, ChevronUp, Link2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { findBuddyPostMentionTokens, type BuddyPostMentionDto } from "@/lib/buddy-post-rich-content";
import { findBuddyPostLinkTokens } from "@/lib/buddy-post-content";

export function CollapsiblePostText({
  compact = false,
  content,
  mentions = [],
  expandText,
  expandIcon = "down",
  collapseText,
  previewLines
}: {
  compact?: boolean;
  content: string;
  mentions?: BuddyPostMentionDto[];
  expandText?: string;
  expandIcon?: "down" | "right";
  collapseText?: string;
  previewLines?: 2;
}) {
  const [expanded, setExpanded] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const paragraphRef = useRef<HTMLParagraphElement>(null);
  const restoreAfterCollapseRef = useRef(false);
  const paragraphId = useId();

  useEffect(() => {
    setExpanded(false);
  }, [content]);

  useEffect(() => {
    if (expanded) {
      return;
    }
    const paragraph = paragraphRef.current;
    if (!paragraph) {
      return;
    }

    const measureOverflow = () => {
      setHasOverflow(paragraph.scrollHeight - paragraph.clientHeight > 1);
    };
    const frameId = window.requestAnimationFrame(measureOverflow);
    const resizeObserver = typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(measureOverflow);
    resizeObserver?.observe(paragraph);

    return () => {
      window.cancelAnimationFrame(frameId);
      resizeObserver?.disconnect();
    };
  }, [content, expanded]);

  useEffect(() => {
    if (!expanded && restoreAfterCollapseRef.current) {
      restoreAfterCollapseRef.current = false;
      containerRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [expanded]);

  function toggleExpanded() {
    if (expanded) {
      restoreAfterCollapseRef.current = true;
    }
    setExpanded((current) => !current);
  }

  const expandLabel = expandText || (compact ? "展开原文" : "阅读全文");
  const collapseLabel = collapseText || (compact ? "收起原文" : "收起");

  return (
    <div ref={containerRef}>
      <p
        className={cn(
          "whitespace-pre-wrap break-words font-medium leading-7 text-ink/85",
          compact ? "text-sm" : "text-[15px]",
          !expanded && (previewLines === 2 ? "line-clamp-2" : compact ? "line-clamp-3" : "line-clamp-5 sm:line-clamp-4")
        )}
        id={paragraphId}
        ref={paragraphRef}
      >
        <BuddyPostText content={content} mentions={mentions} />
      </p>
      {hasOverflow ? (
        <button
          aria-controls={paragraphId}
          aria-expanded={expanded}
          className="-ml-2 mt-0.5 inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-teal transition-colors hover:bg-teal/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/30"
          onClick={toggleExpanded}
          type="button"
        >
          {expanded ? collapseLabel : expandLabel}
          {expanded ? <ChevronUp aria-hidden="true" size={15} /> : expandIcon === "right" ? <ArrowRight aria-hidden="true" size={15} /> : <ChevronDown aria-hidden="true" size={15} />}
        </button>
      ) : null}
    </div>
  );
}

export function BuddyPostText({ content, mentions = [] }: { content: string; mentions?: BuddyPostMentionDto[] }) {
  const parts = [];
  const tokens = [
    ...findBuddyPostMentionTokens(content).flatMap((token) => {
      const mention = mentions.find((item) => item.username === token.username);
      return mention ? [{ start: token.start, end: token.end, element: <a key={`${token.start}-${mention.recipientId}`} className="font-semibold text-teal hover:underline" href={`/students/${mention.recipientId}`} title={`@${mention.username}`}>@{mention.nickname}</a> }] : [];
    }),
    ...findBuddyPostLinkTokens(content).flatMap((token) => token.href ? [{
      start: token.start,
      end: token.end,
      element: (
        <a
          key={`link-${token.start}`}
          className="inline-flex max-w-full items-center gap-1 align-baseline font-medium text-teal hover:underline focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal"
          href={token.href}
          title={token.href}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Link2 aria-hidden="true" className="size-4 shrink-0" />
          <span className="min-w-0 break-all whitespace-normal">网页链接 · {new URL(token.href).host}</span>
        </a>
      )
    }] : [])
  ].sort((a, b) => a.start - b.start);
  let end = 0;
  for (const token of tokens) {
    if (token.start < end) continue;
    parts.push(content.slice(end, token.start));
    parts.push(token.element);
    end = token.end;
  }
  parts.push(content.slice(end));
  return <>{parts}</>;
}
