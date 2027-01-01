"use client";

import { ArrowDown, ArrowUp, Check, Heart, Loader2, MessageCircle, Send, Trash2, UserCheck, UserPlus, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type Ref } from "react";
import { BuddyEmojiPicker } from "@/components/buddy-emoji-picker";
import { GuestLoginButton } from "@/components/guest-login-reminder";
import { SocialAvatar } from "@/components/social-post-card";
import { useAutoGrowTextarea } from "@/components/use-auto-grow-textarea";
import { BuddyPostDraftControls, BuddyPostDraftPreviews, useBuddyPostDraftExtras } from "@/components/buddy-post-draft-extras";
import { BuddyPostImages } from "@/components/buddy-post-images";
import { BuddyPostText } from "@/components/collapsible-post-text";
import type { BuddyCommentSort, listBuddyPostComments } from "@/lib/buddy-post-comments";
import { getBuddyCommentValidationIssue } from "@/lib/buddy-post-content";
import type { FeedPost } from "@/components/buddy-feed-load-more";
import { buddyPostMutedMessage, defaultBuddyPostPermissions } from "@/lib/buddy-post-rich-content";

type CommentPage = Awaited<ReturnType<typeof listBuddyPostComments>>;
type Comment = CommentPage["items"][number];
type CommentChange = {
  postId: string;
  count?: number;
  added?: Comment;
  removedId?: string;
  like?: { commentId: string; liked: boolean; likeCount: number };
  follow?: { userId: string; following: boolean };
};
const changedEvent = "vibe:buddy-comments-changed";
const dateFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Shanghai", hour12: false });
const quickEmojis = ["😊", "👍", "💪", "🎉", "❤️"];

class CommentRequestError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

function compareComments(left: Comment, right: Comment, sort: BuddyCommentSort) {
  const byTime = Date.parse(left.createdAt) - Date.parse(right.createdAt);
  const byId = left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
  return (byTime || byId) * (sort === "oldest" ? 1 : -1);
}

async function requestData<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const payload = await response.json().catch(() => null) as { ok?: boolean; data?: T; error?: { message?: string; code?: string } } | null;
  if (!response.ok || !payload?.ok || !payload.data) {
    throw new CommentRequestError(payload?.error?.message || "操作失败，请稍后重试。", payload?.error?.code);
  }
  return payload.data;
}

export function BuddyPostComments({ postId, initialCount, guest = false, enabled = true, focusCommentId, defaultOpen = false, canRepost = true, repostedByMe = false, initialMuted = false }: {
  postId: string; initialCount: number; guest?: boolean; enabled?: boolean; focusCommentId?: string; defaultOpen?: boolean; canRepost?: boolean; repostedByMe?: boolean; initialMuted?: boolean;
}) {
  const panelId = useId();
  const headingId = `${panelId}-heading`;
  const [open, setOpen] = useState(defaultOpen);
  const [motion, setMotion] = useState<"opening" | "visible" | "closing">("opening");
  const [sort, setSort] = useState<BuddyCommentSort>("latest");
  const [count, setCount] = useState(initialCount);
  const [items, setItems] = useState<Comment[]>([]);
  const [focused, setFocused] = useState<Comment | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [interacting, setInteracting] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; tone: "error" | "success" } | null>(null);
  const [content, setContent] = useState("");
  const [permissions, setPermissions] = useState({ ...defaultBuddyPostPermissions, isMuted: initialMuted });
  const [publishToCircle, setPublishToCircle] = useState(false);
  const [knownReposted, setKnownReposted] = useState(repostedByMe);
  const [pickerOpen, setPickerOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const focusedCommentRef = useRef<HTMLDivElement>(null);
  const focusOnOpenRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pendingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const endpoint = `/api/buddy-posts/${postId}/comments`;
  const draft = useBuddyPostDraftExtras({ permissions, textareaRef, content, setContent: updateContent, onError: showError, subject: "评论" });
  const validationIssue = getBuddyCommentValidationIssue(content, { hasImages: draft.images.length > 0, canPostLinks: permissions.canPostLinks });
  useAutoGrowTextarea(textareaRef, content, open && enabled && !guest);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  function showError(message: string) {
    setFeedback({ message, tone: "error" });
  }

  function updateContent(value: string) {
    setContent(value);
    const issue = getBuddyCommentValidationIssue(value, { hasImages: draft.images.length > 0, canPostLinks: permissions.canPostLinks });
    if (issue && issue.code !== "BUDDY_COMMENT_EMPTY") showError(issue.message);
    else setFeedback(null);
  }

  useEffect(() => { setCount(initialCount); }, [initialCount]);
  useEffect(() => { setKnownReposted(repostedByMe); }, [repostedByMe]);
  useEffect(() => { setPermissions((current) => ({ ...current, isMuted: initialMuted })); }, [initialMuted]);

  useEffect(() => {
    function update(event: Event) {
      const change = (event as CustomEvent<CommentChange>).detail;
      if (change.follow) {
        const { userId, following } = change.follow;
        const updateFollow = (comment: Comment) => comment.author.id === userId ? { ...comment, followedByMe: following } : comment;
        setItems((current) => current.some((comment) => comment.author.id === userId) ? current.map(updateFollow) : current);
        setFocused((current) => current ? updateFollow(current) : current);
      }
      if (change.postId !== postId) return;
      if (typeof change.count === "number") setCount(change.count);
      if (change.like) {
        const { commentId, liked, likeCount } = change.like;
        const updateLike = (comment: Comment) => comment.id === commentId ? { ...comment, likedByMe: liked, likeCount } : comment;
        setItems((current) => current.some((comment) => comment.id === commentId) ? current.map(updateLike) : current);
        setFocused((current) => current ? updateLike(current) : current);
      }
      if (change.removedId) {
        setItems((current) => current.filter((item) => item.id !== change.removedId));
        setFocused((current) => current?.id === change.removedId ? null : current);
      }
      // In ascending order, a new comment belongs after every older page.
      if (change.added && (sort === "latest" || (loaded && !cursor))) {
        const added = change.added;
        setItems((current) => [added, ...current.filter((item) => item.id !== added.id)].sort((left, right) => compareComments(left, right, sort)));
      }
    }
    window.addEventListener(changedEvent, update);
    return () => window.removeEventListener(changedEvent, update);
  }, [postId, sort, loaded, cursor]);

  useEffect(() => {
    if (!open || !enabled) return;
    focusOnOpenRef.current = true;
    void loadComments();
  }, [open, enabled, postId]);

  useEffect(() => {
    if (!open || !enabled || !dialogRef.current) return;
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    if (!dialog.open) dialog.showModal();
    document.body.style.overflow = "hidden";
    let secondFrame: number | null = null;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        setMotion((current) => current === "opening" ? "visible" : current);
      });
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      if (secondFrame !== null) cancelAnimationFrame(secondFrame);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [open, enabled]);

  useEffect(() => {
    if (open && loaded && focusCommentId && focusOnOpenRef.current && focusedCommentRef.current) {
      focusedCommentRef.current.scrollIntoView({ block: "nearest" });
      focusOnOpenRef.current = false;
    }
  }, [open, loaded, focusCommentId]);

  function finishClose() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    dialogRef.current?.close();
    setOpen(false);
    setMotion("opening");
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  function closeComments() {
    if (closeTimerRef.current !== null) return;
    setPickerOpen(false);
    draft.closeMention();
    setPublishToCircle(false);
    setFeedback(null);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finishClose();
      return;
    }
    setMotion("closing");
    // Keep the native modal active until its exit transition completes.
    // The timer also handles a transition that was interrupted before it started.
    closeTimerRef.current = window.setTimeout(finishClose, 360);
  }

  async function loadComments(next?: string, order: BuddyCommentSort = sort) {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setLoading(true);
    setFeedback(null);
    try {
      const query = new URLSearchParams({ sort: order });
      if (next) query.set("cursor", next);
      if (!next && focusCommentId) query.set("focus", focusCommentId);
      const data = await requestData<CommentPage>(`${endpoint}?${query}`);
      setItems((current) => next ? [...current, ...data.items.filter((item) => !current.some((existing) => existing.id === item.id))] : data.items);
      if (next) {
        setFocused((current) => current && data.items.some((item) => item.id === current.id) ? null : current);
      } else {
        setFocused(data.focused);
      }
      setCount(data.count);
      setPermissions(data.permissions ?? defaultBuddyPostPermissions);
      setCursor(data.nextCursor);
      setLoaded(true);
    } catch (failure) {
      showError(failure instanceof Error ? failure.message : "加载评论失败。");
    } finally {
      pendingRef.current = false;
      setLoading(false);
    }
  }

  function toggleSort() {
    if (pendingRef.current) return;
    const nextSort = sort === "latest" ? "oldest" : "latest";
    setSort(nextSort);
    setItems([]);
    setFocused(null);
    setCursor(null);
    setLoaded(false);
    focusOnOpenRef.current = false;
    listRef.current?.scrollTo({ top: 0 });
    void loadComments(undefined, nextSort);
  }

  function publishChange(change: Omit<CommentChange, "postId">) {
    window.dispatchEvent(new CustomEvent<CommentChange>(changedEvent, { detail: { postId, ...change } }));
  }

  function insertEmoji(emoji: string) {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? content.length;
    const end = textarea?.selectionEnd ?? content.length;
    const next = `${content.slice(0, start)}${emoji}${content.slice(end)}`;
    if (getBuddyCommentValidationIssue(next, { canPostLinks: permissions.canPostLinks, hasImages: draft.images.length > 0 })?.code === "BUDDY_COMMENT_TOO_LONG") {
      showError("评论最多 300 字，请删减后发布。");
      return;
    }
    updateContent(next);
    draft.closeMention();
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current || guest || permissions.isMuted) return;
    if (validationIssue) {
      showError(validationIssue.message);
      return;
    }
    const willRepost = publishToCircle && canRepost;
    const willUpdateRepost = willRepost && knownReposted;
    if (willUpdateRepost && !window.confirm("你已转帖过该动态，确认用本次评论更新原转帖内容吗？")) return;
    pendingRef.current = true;
    setSubmitting(true);
    setFeedback(null);
    try {
      const data = await requestData<{ comment: Comment; count: number; repost: { id: string; repostCount: number } | null; sharedPost?: FeedPost | null }>(endpoint, {
        method: "POST", ...draft.requestBody(false, { publishToCircle: willRepost, allowExistingRepostUpdate: willUpdateRepost })
      });
      publishChange({ count: data.count, added: data.comment });
      if (data.repost) {
        setKnownReposted(true);
        window.dispatchEvent(new CustomEvent("vibe:buddy-repost-changed", { detail: { postId, reposted: true, count: data.repost.repostCount } }));
        if (data.sharedPost) window.dispatchEvent(new CustomEvent<FeedPost>("buddy-post-created", { detail: data.sharedPost }));
      }
      setContent("");
      draft.reset();
      setPickerOpen(false);
      setPublishToCircle(false);
      setFeedback({ tone: "success", message: data.repost ? "评论及转帖已发布到一起上岸。" : "评论已发布。" });
      if (sort === "latest") listRef.current?.scrollTo({ top: 0 });
      else if (!cursor) requestAnimationFrame(() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight }));
    } catch (failure) {
      if (failure instanceof CommentRequestError && failure.code === "BUDDY_COMMENT_REPOST_EXISTS") setKnownReposted(true);
      if (failure instanceof CommentRequestError && failure.code === "BUDDY_POST_MUTED") setPermissions((current) => ({ ...current, isMuted: true }));
      showError(failure instanceof Error ? failure.message : "发送评论失败。");
    } finally {
      pendingRef.current = false;
      setSubmitting(false);
    }
  }

  async function toggleCommentLike(comment: Comment) {
    if (pendingRef.current || guest) return;
    pendingRef.current = true;
    setInteracting(true);
    setFeedback(null);
    const liked = !comment.likedByMe;
    publishChange({ like: { commentId: comment.id, liked, likeCount: Math.max(0, comment.likeCount + (liked ? 1 : -1)) } });
    try {
      const data = await requestData<{ liked: boolean; likeCount: number }>(`${endpoint}/${comment.id}/like`, { method: liked ? "POST" : "DELETE" });
      publishChange({ like: { commentId: comment.id, ...data } });
    } catch (failure) {
      publishChange({ like: { commentId: comment.id, liked: comment.likedByMe, likeCount: comment.likeCount } });
      showError(failure instanceof Error ? failure.message : "点赞评论失败。");
    } finally {
      pendingRef.current = false;
      setInteracting(false);
    }
  }

  async function toggleCommentAuthorFollow(comment: Comment) {
    if (pendingRef.current || guest || !comment.canFollow) return;
    pendingRef.current = true;
    setInteracting(true);
    setFeedback(null);
    const following = !comment.followedByMe;
    const userId = comment.author.id;
    publishChange({ follow: { userId, following } });
    try {
      await requestData(`/api/social/follows/${userId}`, { method: following ? "POST" : "DELETE" });
    } catch (failure) {
      publishChange({ follow: { userId, following: !following } });
      showError(failure instanceof Error ? failure.message : "关注操作失败。");
    } finally {
      pendingRef.current = false;
      setInteracting(false);
    }
  }

  async function remove(commentId: string) {
    if (pendingRef.current || !window.confirm("确定删除这条评论吗？")) return;
    pendingRef.current = true;
    setRemovingId(commentId);
    setFeedback(null);
    try {
      const data = await requestData<{ count: number }>(`${endpoint}/${commentId}`, { method: "DELETE" });
      publishChange({ count: data.count, removedId: commentId });
    } catch (failure) {
      showError(failure instanceof Error ? failure.message : "删除评论失败。");
    } finally {
      pendingRef.current = false;
      setRemovingId(null);
    }
  }

  const busy = loading || submitting || interacting || removingId !== null;

  return (
    <>
      <button ref={triggerRef} aria-controls={panelId} aria-expanded={open} aria-haspopup="dialog" aria-label={`评论 ${count}`} className={`inline-flex min-h-11 min-w-14 items-center gap-2 rounded-full px-2 text-sm font-medium transition disabled:opacity-60 sm:min-w-16 ${open ? "text-teal" : "text-slate-400 hover:text-teal"}`} disabled={!enabled} type="button" onClick={() => setOpen(true)}>
        <MessageCircle size={18} /><span>{count}</span>
      </button>
      {open && enabled && (
        <dialog
          ref={dialogRef}
          id={panelId}
          aria-labelledby={headingId}
          data-motion={motion}
          className="buddy-comment-dialog fixed inset-x-0 bottom-0 top-auto m-0 max-h-none w-full max-w-none overflow-visible border-0 bg-transparent p-0 text-ink backdrop:bg-slate-950/45 backdrop:backdrop-blur-[1px] sm:inset-0 sm:m-auto sm:w-[calc(100%-2rem)] sm:max-w-[720px]"
          onClick={(event) => { if (event.target === event.currentTarget) closeComments(); }}
          onTransitionEnd={(event) => {
            if (event.target === event.currentTarget && event.propertyName === "transform" && motion === "closing" && getComputedStyle(event.currentTarget).opacity === "0") {
              finishClose();
            }
          }}
          onCancel={(event) => {
            event.preventDefault();
            if (pickerOpen) setPickerOpen(false);
            else if (draft.query) draft.closeMention();
            else closeComments();
          }}
        >
          <div className="flex h-[90dvh] flex-col overflow-x-hidden overflow-y-auto rounded-t-[28px] bg-white shadow-2xl sm:h-[min(88dvh,780px)] sm:rounded-[24px]">
            <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-100 px-5 py-3 sm:px-7 sm:py-4">
              <h2 id={headingId} className="flex items-center gap-2.5 text-lg font-bold text-ink sm:text-xl">
                <span className="grid size-9 place-items-center rounded-xl bg-teal/10 text-teal"><MessageCircle aria-hidden="true" size={20} /></span>
                {count} 条评论
              </h2>
              <div className="flex items-center gap-3">
                <button
                  aria-label={`发布时间，${sort === "latest" ? "最新优先，点击切换为最早优先" : "最早优先，点击切换为最新优先"}`}
                  title={sort === "latest" ? "当前最新发布，点击切换为最早发布" : "当前最早发布，点击切换为最新发布"}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full bg-slate-50 px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-teal/10 hover:text-teal focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal disabled:opacity-50 sm:px-3"
                  type="button"
                  disabled={busy}
                  onClick={toggleSort}
                >
                  发布时间
                  <span className="inline-flex" aria-hidden="true"><ArrowUp className={sort === "oldest" ? "text-teal" : "text-slate-300"} size={13} /><ArrowDown className={sort === "latest" ? "text-teal" : "text-slate-300"} size={13} /></span>
                </button>
                <button aria-label="关闭评论" className="grid size-10 shrink-0 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal" type="button" onClick={closeComments}><X size={21} /></button>
              </div>
            </header>

            <div ref={listRef} aria-label="评论列表" aria-busy={loading} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 sm:px-7">
              {!loaded && loading && <div className="grid h-full min-h-32 place-items-center"><p className="flex items-center gap-2 text-sm text-slate-500" role="status"><Loader2 className="animate-spin text-teal" size={18} />正在加载评论…</p></div>}
              {!loaded && !loading && <div className="grid h-full place-items-center"><button type="button" className="secondary-button text-sm" onClick={() => void loadComments()}>重新加载评论</button></div>}
              {loaded && items.length === 0 && (
                <div className="grid h-full min-h-40 place-items-center text-center">
                  <div className="space-y-3"><span className="mx-auto grid size-14 place-items-center rounded-2xl bg-teal/10 text-teal"><MessageCircle size={26} /></span><p className="text-sm text-slate-500">还没有评论，来说些什么吧。</p></div>
                </div>
              )}
              {focused && <section className="mt-3 rounded-2xl bg-teal/5 px-3" aria-label="消息中的评论">
                <p className="pt-3 text-xs font-semibold text-teal">消息中的评论</p>
                <CommentRow comment={focused} rowRef={focusedCommentRef} guest={guest} busy={busy} onRemove={remove} onLike={toggleCommentLike} onFollow={toggleCommentAuthorFollow} />
              </section>}
              {items.map((comment) => <CommentRow key={comment.id} comment={comment} highlighted={comment.id === focusCommentId} rowRef={comment.id === focusCommentId ? focusedCommentRef : undefined} guest={guest} busy={busy} onRemove={remove} onLike={toggleCommentLike} onFollow={toggleCommentAuthorFollow} />)}
              {cursor && <div className="py-4 text-center"><button className="secondary-button min-h-9 rounded-full px-5 text-sm" type="button" disabled={busy} onClick={() => void loadComments(cursor)}>{loading ? "加载中…" : "加载更多评论"}</button></div>}
            </div>

            <footer className="relative shrink-0 border-t border-slate-100 bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-7 sm:py-4">
              {feedback && <p className={`mb-2 rounded-xl px-3 py-2 text-sm ${feedback.tone === "error" ? "bg-coral/10 text-coral" : "bg-teal/10 font-medium text-teal"}`} role={feedback.tone === "error" ? "alert" : "status"}>{feedback.message}</p>}
              {guest ? (
                <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3 sm:p-4">
                  <p className="text-sm font-medium text-slate-500">登录后参与评论</p>
                  <a className="primary-button min-h-10 rounded-xl px-4 text-sm" href={`/login?returnTo=${encodeURIComponent(`/buddy-circle/posts/${postId}`)}`}>登录</a>
                </div>
              ) : permissions.isMuted ? (
                <p className="rounded-xl bg-coral/10 px-4 py-3 text-sm font-medium text-coral" role="status">{buddyPostMutedMessage}</p>
              ) : (
                <form className="rounded-2xl border border-slate-200 bg-slate-50/60 p-2.5 transition focus-within:border-teal/50 sm:p-3" onSubmit={submit}>
                  <textarea
                    ref={textareaRef}
                    aria-label="评论内容"
                    aria-invalid={Boolean(validationIssue && validationIssue.code !== "BUDDY_COMMENT_EMPTY")}
                    className="block min-h-[58px] w-full resize-none overflow-hidden bg-transparent px-2 py-1 text-[15px] leading-6 text-ink outline-none placeholder:text-slate-400"
                    disabled={submitting}
                    placeholder="分享你的想法，互相鼓励…"
                    rows={2}
                    value={content}
                    onChange={(event) => { updateContent(event.target.value); draft.updateMentionQuery(event.target.value, event.target.selectionStart); }}
                    onPaste={draft.onPaste}
                    onDragOver={(event) => { if (event.dataTransfer.types.includes("Files") || !event.dataTransfer.types.includes("text/plain")) event.preventDefault(); }}
                    onDrop={draft.onDrop}
                  />
                  <BuddyPostDraftPreviews draft={draft} disabled={submitting} />
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1 sm:gap-2">
                      <BuddyEmojiPicker placement="top" disabled={submitting} open={pickerOpen} onOpenChange={setPickerOpen} onSelect={insertEmoji} />
                      <BuddyPostDraftControls draft={draft} disabled={submitting} />
                      <span className="h-5 w-px bg-slate-200" aria-hidden="true" />
                      {quickEmojis.map((emoji) => <button key={emoji} aria-label={`插入表情 ${emoji}`} className="grid size-8 place-items-center rounded-lg text-lg transition hover:bg-teal/10 disabled:opacity-50 sm:size-9 sm:text-xl" disabled={submitting} type="button" onClick={() => insertEmoji(emoji)}>{emoji}</button>)}
                    </div>
                    <div className="ml-auto flex items-center gap-2 sm:gap-3">
                      <label className={`inline-flex cursor-pointer select-none items-center gap-1.5 whitespace-nowrap text-xs font-medium text-slate-500 sm:text-sm ${!canRepost || busy ? "opacity-60" : "hover:text-teal"}`}>
                        <input className="peer sr-only" type="checkbox" checked={publishToCircle} disabled={!canRepost || busy} onChange={(event) => { setPublishToCircle(event.target.checked); setFeedback((current) => current?.tone === "success" ? null : current); }} />
                        <span className={`grid size-4 shrink-0 place-items-center rounded-full border transition peer-focus-visible:ring-2 peer-focus-visible:ring-teal/30 ${publishToCircle ? "border-teal bg-teal text-white" : "border-slate-400 bg-white text-transparent"}`}><Check aria-hidden="true" size={12} strokeWidth={3} /></span>
                        同时发布到一起上岸
                      </label>
                      <button className="primary-button min-h-10 rounded-xl px-4 text-sm disabled:opacity-50 sm:px-5" type="submit" disabled={busy || !loaded}>
                        {submitting ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />} 发布
                      </button>
                    </div>
                  </div>
                  {publishToCircle && knownReposted && <p className="px-2 pt-1.5 text-xs text-slate-500">已转帖过该动态，发布时将确认是否更新原转帖。</p>}
                </form>
              )}
            </footer>
          </div>
        </dialog>
      )}
    </>
  );
}

function CommentRow({ comment, rowRef, highlighted = false, guest, busy, onRemove, onLike, onFollow }: {
  comment: Comment; rowRef?: Ref<HTMLDivElement>; highlighted?: boolean; guest: boolean; busy: boolean;
  onRemove: (id: string) => void; onLike: (comment: Comment) => void; onFollow: (comment: Comment) => void;
}) {
  const actionClass = "inline-flex min-h-9 items-center gap-1.5 rounded-full px-2 text-xs font-medium text-slate-400 transition hover:bg-slate-100 hover:text-teal disabled:opacity-50";
  return (
    <div ref={rowRef} className={`flex items-start gap-3 border-b border-slate-100 py-5 last:border-b-0 sm:gap-4 ${highlighted ? "-mx-2 rounded-2xl bg-teal/5 px-2" : ""}`}>
      <SocialAvatar className="!size-9 !text-sm sm:!size-10" href={`/students/${comment.author.id}`} size="sm" user={comment.author} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <a className="break-words text-sm font-bold text-ink transition hover:text-teal" href={`/students/${comment.author.id}`}>{comment.author.nickname}</a>
            {comment.isPostAuthor && <span className="rounded border border-teal/20 bg-teal/5 px-1.5 py-0.5 text-[11px] font-medium leading-none text-teal">作者</span>}
          </div>
          {!guest && comment.canDelete && <button aria-label="删除评论" title="删除评论" className="grid size-8 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-coral/10 hover:text-coral disabled:opacity-50" type="button" disabled={busy} onClick={() => void onRemove(comment.id)}><Trash2 size={16} /></button>}
        </div>
        {comment.content && <p className="mt-1.5 whitespace-pre-wrap break-words text-[15px] leading-7 text-slate-700"><BuddyPostText content={comment.content} mentions={comment.mentions} /></p>}
        {comment.images?.length > 0 && <div className="mt-2 max-w-[360px]"><BuddyPostImages images={comment.images} /></div>}
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <time className="text-xs text-slate-400" dateTime={comment.createdAt}>{dateFormat.format(new Date(comment.createdAt))}</time>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            {guest ? <>
              <GuestLoginButton className={actionClass} label={`点赞评论 ${comment.likeCount}`} message="登录后可点赞评论"><Heart size={16} /><span>{comment.likeCount}</span></GuestLoginButton>
              <GuestLoginButton className={actionClass} label="关注该用户" message="登录后可关注用户"><UserPlus size={16} /></GuestLoginButton>
            </> : <>
              <button aria-label={`${comment.likedByMe ? "取消点赞评论" : "点赞评论"} ${comment.likeCount}`} aria-pressed={comment.likedByMe} title={comment.likedByMe ? "取消点赞" : "点赞"} className={`${actionClass} ${comment.likedByMe ? "!text-pink-500" : "hover:!text-pink-500"}`} type="button" disabled={busy} onClick={() => void onLike(comment)}>
                <Heart size={16} className={comment.likedByMe ? "fill-current" : ""} /><span>{comment.likeCount}</span>
              </button>
              <button aria-label={comment.canFollow ? (comment.followedByMe ? "取消关注该用户" : "关注该用户") : "不能关注自己"} aria-pressed={comment.followedByMe} title={comment.canFollow ? (comment.followedByMe ? "已关注，点击取消关注" : "关注该用户") : "不能关注自己"} className={`${actionClass} ${comment.followedByMe ? "!text-teal" : ""}`} type="button" disabled={busy || !comment.canFollow} onClick={() => void onFollow(comment)}>
                {comment.followedByMe ? <UserCheck size={17} /> : <UserPlus size={17} />}
              </button>
            </>}
          </div>
        </div>
      </div>
    </div>
  );
}
