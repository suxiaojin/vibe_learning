"use client";

import { Loader2, Send, SmilePlus } from "lucide-react";
import type { FormEvent } from "react";
import { useEffect, useRef, useState } from "react";
import type { FeedPost } from "@/components/buddy-feed-load-more";
import { notifyBuddyPostSent } from "@/components/post-success-toast";
import { SurfaceCard } from "@/components/student-ui";
import { GuestLoginButton } from "@/components/guest-login-reminder";
import { BuddyEmojiPicker } from "@/components/buddy-emoji-picker";
import { BuddyPostDraftControls, BuddyPostDraftPreviews, useBuddyPostDraftExtras } from "@/components/buddy-post-draft-extras";
import { buddyPostMutedMessage, defaultBuddyPostPermissions, type BuddyPostPermissions } from "@/lib/buddy-post-rich-content";

type CreatePostResponse = {
  ok: boolean;
  data?: { post: FeedPost };
  error?: { message?: string };
};

const composerMinHeight = 56;
const composerMaxHeight = 400;
const composerField = "input min-h-14 max-h-[400px] resize-none overflow-y-hidden rounded-2xl border-0 bg-slate-50/90 px-4 py-3 text-[15px] font-medium leading-7 text-ink shadow-none placeholder:text-slate-400";
const composerHint = "仅支持文字和表情，不能包含超链接、图片、视频或音频。";
const sendButton = "primary-button min-h-12 min-w-[92px] rounded-2xl px-5 text-[15px] disabled:cursor-not-allowed disabled:opacity-60";

function resizeComposerTextarea(textarea: HTMLTextAreaElement) {
  textarea.style.height = "0px";
  const contentHeight = textarea.scrollHeight;
  const nextHeight = Math.min(Math.max(contentHeight, composerMinHeight), composerMaxHeight);
  textarea.style.height = `${nextHeight}px`;
  textarea.style.overflowY = contentHeight > composerMaxHeight ? "auto" : "hidden";
}

export function BuddyPostComposer({ guest = false, permissions = defaultBuddyPostPermissions }: { guest?: boolean; permissions?: BuddyPostPermissions }) {
  if (guest) return <SurfaceCard className="space-y-3.5">
    <GuestLoginButton className={`${composerField} w-full text-left text-slate-400`} message="登录后可发帖" wide>有什么想分享？</GuestLoginButton>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <GuestLoginButton className="grid size-10 place-items-center rounded-full text-slate-600 hover:bg-slate-100" label="添加表情" message="登录后可添加表情"><SmilePlus size={22} /></GuestLoginButton>
        <p className="min-w-0 text-[13px] font-medium text-slate-500">{composerHint}</p>
      </div>
      <GuestLoginButton className={sendButton} message="登录后可发帖"><Send size={17} />发帖</GuestLoginButton>
    </div>
  </SurfaceCard>;
  if (permissions.isMuted) return <SurfaceCard><p className="rounded-xl bg-coral/10 px-4 py-3 text-sm font-medium text-coral" role="status">{buddyPostMutedMessage}</p></SurfaceCard>;
  return <SignedInBuddyPostComposer permissions={permissions} />;
}

function SignedInBuddyPostComposer({ permissions }: { permissions: BuddyPostPermissions }) {
  const [content, setContent] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const draft = useBuddyPostDraftExtras({ permissions, textareaRef, content, setContent, onError: setSubmitError });
  const hint = permissions.canPostImages || permissions.canMentionUsers || permissions.canPostLinks ? `支持文字、表情${permissions.canPostImages ? "、图片" : ""}${permissions.canMentionUsers ? "、@ 用户" : ""}${permissions.canPostLinks ? "、超链接。" : "，不能包含超链接。"}` : composerHint;

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }

    resizeComposerTextarea(textarea);
    let observedWidth = Math.round(textarea.getBoundingClientRect().width);
    const resizeObserver = typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(([entry]) => {
        const nextWidth = Math.round(entry.contentRect.width);
        if (nextWidth === observedWidth) {
          return;
        }
        observedWidth = nextWidth;
        resizeComposerTextarea(textarea);
      });
    resizeObserver?.observe(textarea);

    return () => resizeObserver?.disconnect();
  }, []);

  useEffect(() => {
    if (!submitError) {
      return;
    }

    const timeoutId = window.setTimeout(() => setSubmitError(""), 4000);
    return () => window.clearTimeout(timeoutId);
  }, [submitError]);

  useEffect(() => {
    if (textareaRef.current) resizeComposerTextarea(textareaRef.current);
  }, [content]);

  function insertEmoji(emoji: string) {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? content.length;
    const end = textarea?.selectionEnd ?? content.length;
    const nextContent = `${content.slice(0, start)}${emoji}${content.slice(end)}`;
    const nextCursor = start + emoji.length;
    setContent(nextContent);
    draft.closeMention();
    window.requestAnimationFrame(() => {
      if (textarea) {
        resizeComposerTextarea(textarea);
      }
      textarea?.focus();
      textarea?.setSelectionRange(nextCursor, nextCursor);
    });
  }

  async function submitPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    setSubmitting(true);
    setSubmitError("");
    try {
      const response = await fetch("/api/buddy-posts", {
        method: "POST",
        ...draft.requestBody()
      });
      const payload = (await response.json().catch(() => null)) as CreatePostResponse | null;
      if (!response.ok || !payload?.ok || !payload.data?.post) {
        throw new Error(payload?.error?.message || "发布失败，请稍后重试。");
      }

      window.dispatchEvent(new CustomEvent<FeedPost>("buddy-post-created", { detail: payload.data.post }));
      setContent("");
      draft.reset();
      setPickerOpen(false);
      notifyBuddyPostSent();
      window.requestAnimationFrame(() => {
        const textarea = textareaRef.current;
        if (textarea) {
          resizeComposerTextarea(textarea);
          textarea.focus();
        }
      });
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "发布失败，请稍后重试。");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <SurfaceCard>
        <form aria-busy={submitting} className="space-y-3.5" onSubmit={submitPost}>
          <textarea
            ref={textareaRef}
            aria-describedby="buddy-post-content-hint"
            className={composerField}
            disabled={submitting}
            name="content"
            placeholder="有什么想分享？"
            value={content}
            onChange={(event) => {
              setContent(event.target.value);
              draft.updateMentionQuery(event.target.value, event.target.selectionStart);
              resizeComposerTextarea(event.currentTarget);
            }}
            onPaste={draft.onPaste}
            onDragOver={(event) => { if (event.dataTransfer.types.includes("Files") || !event.dataTransfer.types.includes("text/plain")) event.preventDefault(); }}
            onDrop={draft.onDrop}
          />
          <BuddyPostDraftPreviews draft={draft} disabled={submitting} />
          {submitError ? (
            <p className="rounded-xl bg-coral/10 px-3 py-2 text-sm font-semibold text-coral" role="alert">
              {submitError}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <BuddyEmojiPicker disabled={submitting} open={pickerOpen} onOpenChange={setPickerOpen} onSelect={insertEmoji} />
              <BuddyPostDraftControls draft={draft} disabled={submitting} />

              <p id="buddy-post-content-hint" className="min-w-0 text-[13px] font-medium text-slate-500">{hint}</p>
            </div>

            <button
              className={sendButton}
              disabled={submitting}
              type="submit"
            >
              {submitting ? <Loader2 className="animate-spin" size={17} /> : <Send size={17} />}
              {submitting ? "发布中" : "发帖"}
            </button>
          </div>
        </form>
      </SurfaceCard>

    </>
  );
}
