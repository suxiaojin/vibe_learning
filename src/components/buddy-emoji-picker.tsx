"use client";

import { Loader2, SmilePlus } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

type EmojiItem = { emoji: string; label: string };
type EmojibaseItem = { group?: unknown; label?: unknown; order?: unknown; unicode?: unknown };

const emojiDataUrl = "https://cdn.jsdelivr.net/npm/emojibase-data@17.0.0/zh/compact.json";
const fallbackEmojis = ["😀", "😊", "😂", "🥰", "👍", "💪", "👏", "🙌", "🎉", "🔥", "❤️", "✨", "📚", "💯", "🍀", "🌟"];

export function BuddyEmojiPicker({ disabled, open, onOpenChange, onSelect, placement = "bottom" }: {
  disabled?: boolean; open: boolean; onOpenChange: (open: boolean) => void; onSelect: (emoji: string) => void; placement?: "top" | "bottom";
}) {
  const id = useId();
  const pickerRef = useRef<HTMLDivElement>(null);
  const [emojis, setEmojis] = useState<EmojiItem[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !pickerRef.current?.contains(event.target)) onOpenChange(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onOpenChange(false);
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open, onOpenChange]);

  async function loadEmojis() {
    if (status === "loading") return;
    setStatus("loading");
    try {
      const response = await fetch(emojiDataUrl);
      const payload: unknown = await response.json();
      if (!response.ok || !Array.isArray(payload)) throw new Error("EMOJI_LOAD_FAILED");
      const items = (payload as EmojibaseItem[])
        .filter((item) => item.group === 0 || item.group === 1)
        .filter((item) => typeof item.unicode === "string" && typeof item.label === "string")
        .sort((left, right) => Number(left.order || 0) - Number(right.order || 0))
        .slice(0, 160)
        .map((item) => ({ emoji: item.unicode as string, label: item.label as string }));
      if (!items.length) throw new Error("EMOJI_LOAD_FAILED");
      setEmojis(items);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  function togglePicker() {
    onOpenChange(!open);
    if (!open && status !== "ready") void loadEmojis();
  }

  const items = status === "ready" ? emojis : fallbackEmojis.map((emoji) => ({ emoji, label: emoji }));

  return (
    <div ref={pickerRef} className="relative shrink-0">
      <button
        aria-controls={id}
        aria-expanded={open}
        aria-label="添加表情"
        className={`grid size-10 place-items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/30 disabled:opacity-50 ${open ? "bg-teal/10 text-teal" : "text-slate-600 hover:bg-slate-100 hover:text-teal"}`}
        disabled={disabled}
        title="添加表情"
        type="button"
        onClick={togglePicker}
      ><SmilePlus size={22} /></button>
      {open && (
        <div id={id} aria-label="选择表情" className={`absolute left-0 z-40 ${placement === "top" ? "bottom-full mb-2" : "top-full mt-2"} w-72 max-w-[calc(100vw-4rem)] rounded-2xl border border-border-soft bg-white p-3 shadow-popover`} role="dialog">
          <div className="mb-2 flex items-center justify-between px-1">
            <p className="text-sm font-bold text-ink">选择表情</p>
            {status === "loading" && <Loader2 className="animate-spin text-slate-400" size={16} aria-label="正在加载更多表情" />}
            {status === "error" && <button className="text-xs font-semibold text-teal" type="button" onClick={() => void loadEmojis()}>重新加载</button>}
          </div>
          <div className="grid max-h-48 grid-cols-8 gap-1 overflow-y-auto overflow-x-hidden overscroll-contain sm:max-h-64">
            {items.map((item) => (
              <button key={`${item.emoji}-${item.label}`} aria-label={item.label} className="grid aspect-square min-w-0 place-items-center rounded-lg text-xl leading-none transition hover:bg-teal/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/30 sm:text-2xl" title={item.label} type="button" onClick={() => onSelect(item.emoji)}>
                {item.emoji}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
