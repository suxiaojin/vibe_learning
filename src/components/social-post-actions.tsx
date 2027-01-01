"use client";

import { Heart, Repeat2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { notifyBuddyPostSent } from "@/components/post-success-toast";
import { cn } from "@/lib/utils";
import { BuddyPostComments } from "@/components/buddy-post-comments";
import { buddyPostMutedMessage } from "@/lib/buddy-post-rich-content";

export function SocialPostActions({
  canLike,
  canRepost,
  muted = false,
  initialCommentCount,
  initialLikeCount,
  initialLiked,
  initialRepostCount,
  initialReposted,
  postId,
  repostSource,
  defaultCommentsOpen = false,
  focusCommentId
}: {
  canLike: boolean;
  canRepost: boolean;
  muted?: boolean;
  initialCommentCount: number;
  initialLikeCount: number;
  initialLiked: boolean;
  initialRepostCount: number;
  initialReposted: boolean;
  postId: string;
  defaultCommentsOpen?: boolean;
  focusCommentId?: string;
  repostSource?: {
    authorName: string;
    content: string;
    createdAtLabel: string;
    username: string;
  };
}) {
  const [liked, setLiked] = useState(initialLiked);
  const [likeCount, setLikeCount] = useState(initialLikeCount);
  const [reposted, setReposted] = useState(initialReposted);
  const [repostCount, setRepostCount] = useState(initialRepostCount);
  const [repostContent, setRepostContent] = useState("");
  const [repostOpen, setRepostOpen] = useState(false);
  const [repostError, setRepostError] = useState("");
  const [busy, setBusy] = useState<"like" | "repost" | null>(null);

  useEffect(() => {
    function updateRepost(event: Event) {
      const change = (event as CustomEvent<{ postId: string; reposted: boolean; count: number }>).detail;
      if (change.postId !== postId) return;
      setReposted(change.reposted);
      setRepostCount(change.count);
    }
    window.addEventListener("vibe:buddy-repost-changed", updateRepost);
    return () => window.removeEventListener("vibe:buddy-repost-changed", updateRepost);
  }, [postId]);

  async function toggleLike() {
    if (busy || (!canLike && !liked)) {
      return;
    }
    const nextLiked = !liked;
    setBusy("like");
    setLiked(nextLiked);
    setLikeCount((count) => Math.max(0, count + (nextLiked ? 1 : -1)));
    try {
      const response = await fetch(`/api/buddy-posts/${postId}/like`, {
        method: nextLiked ? "POST" : "DELETE"
      });
      if (!response.ok) {
        throw new Error("LIKE_FAILED");
      }
    } catch {
      setLiked(liked);
      setLikeCount(likeCount);
    } finally {
      setBusy(null);
    }
  }

  async function submitRepost() {
    if (busy || !canRepost || muted) {
      return;
    }
    setBusy("repost");
    setRepostError("");
    try {
      const response = await fetch(`/api/buddy-posts/${postId}/repost`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: repostContent })
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
        throw new Error(payload?.error?.message || "转帖失败，请稍后重试。");
      }
      window.dispatchEvent(new CustomEvent("vibe:buddy-repost-changed", { detail: { postId, reposted: true, count: repostCount + (reposted ? 0 : 1) } }));
      setRepostContent("");
      setRepostOpen(false);
      notifyBuddyPostSent();
    } catch (error) {
      setReposted(reposted);
      setRepostCount(repostCount);
      setRepostError(error instanceof Error ? error.message : "转帖失败，请稍后重试。");
    } finally {
      setBusy(null);
    }
  }

  async function cancelRepost() {
    if (busy || !reposted) {
      return;
    }
    setBusy("repost");
    setReposted(false);
    setRepostCount((count) => Math.max(0, count - 1));
    try {
      const response = await fetch(`/api/buddy-posts/${postId}/repost`, {
        method: "DELETE"
      });
      if (!response.ok) {
        throw new Error("UNREPOST_FAILED");
      }
      window.dispatchEvent(new CustomEvent("vibe:buddy-repost-changed", { detail: { postId, reposted: false, count: Math.max(0, repostCount - 1) } }));
    } catch {
      setReposted(true);
      setRepostCount(repostCount);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 sm:gap-6">
      <button
        aria-label={liked ? "取消点赞" : "点赞"}
        className={cn(
          "inline-flex min-h-11 min-w-14 items-center gap-2 rounded-full px-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60 sm:min-w-16",
          liked ? "text-pink-500" : "text-slate-400 hover:text-pink-500"
        )}
        disabled={busy === "like" || (!canLike && !liked)}
        type="button"
        onClick={toggleLike}
      >
        <Heart className={liked ? "fill-current" : ""} size={18} />
        <span>{likeCount}</span>
      </button>

      <BuddyPostComments postId={postId} enabled={canLike} canRepost={canRepost} repostedByMe={reposted} initialCount={initialCommentCount} defaultOpen={defaultCommentsOpen} focusCommentId={focusCommentId} initialMuted={muted} />

      {typeof repostSource !== "undefined" ? (
        reposted ? (
          <button
            aria-label="取消转帖"
            className="inline-flex min-h-11 min-w-14 items-center gap-2 rounded-full px-2 text-sm font-medium text-teal transition hover:text-slate-400 disabled:cursor-not-allowed disabled:opacity-60 sm:min-w-16"
            disabled={busy === "repost"}
            type="button"
            onClick={cancelRepost}
          >
            <Repeat2 size={18} />
            <span>{repostCount}</span>
          </button>
        ) : (
          <>
            <button
              aria-label="转帖"
              title={muted ? buddyPostMutedMessage : "转帖"}
              className="inline-flex min-h-11 min-w-14 items-center gap-2 rounded-full px-2 text-sm font-medium text-slate-400 transition hover:text-teal disabled:cursor-not-allowed disabled:opacity-60 sm:min-w-16"
              disabled={busy === "repost" || !canRepost || muted}
              type="button"
              onClick={() => { setRepostError(""); setRepostOpen(true); }}
            >
              <Repeat2 size={18} />
              <span>{repostCount}</span>
            </button>

            {repostOpen ? (
              <div className="fixed inset-0 z-50 grid place-items-start justify-center overflow-y-auto bg-ink/40 px-3 py-6 sm:px-4 sm:py-12">
                <div className="relative w-full max-w-2xl rounded-2xl bg-white p-4 shadow-popover sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <button
                      aria-label="关闭转帖"
                      className="grid size-11 place-items-center rounded-full text-ink transition hover:bg-slate-100"
                      type="button"
                      onClick={() => setRepostOpen(false)}
                    >
                      <X size={22} />
                    </button>
                    <button
                      className="min-h-11 rounded-full bg-ink px-6 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-400"
                      disabled={busy === "repost" || muted}
                      type="button"
                      onClick={submitRepost}
                    >
                      发帖
                    </button>
                  </div>
                  <textarea
                    className="mt-4 min-h-44 w-full resize-y border-0 text-base font-medium leading-8 text-ink outline-none placeholder:text-slate-400 sm:mt-5 sm:min-h-56 sm:text-lg"
                    maxLength={300}
                    placeholder="添加转帖文字"
                    value={repostContent}
                    onChange={(event) => setRepostContent(event.target.value)}
                  />
                  {repostError && <p className="rounded-xl bg-coral/10 p-3 text-sm text-coral" role="alert">{repostError}</p>}
                  <div className="mt-4 rounded-2xl border border-border-soft/80 bg-surface-muted p-4">
                    <p className="text-sm font-semibold text-ink">{repostSource.authorName}</p>
                    <p className="mt-1 text-xs font-medium text-slate-400">@{repostSource.username} · {repostSource.createdAtLabel}</p>
                    <p className="mt-3 whitespace-pre-wrap text-sm font-medium leading-7 text-slate-700">{repostSource.content}</p>
                  </div>
                </div>
              </div>
            ) : null}
          </>
        )
      ) : null}
    </div>
  );
}
