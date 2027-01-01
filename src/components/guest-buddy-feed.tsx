"use client";

import { Heart, MoreHorizontal, Repeat2 } from "lucide-react";
import { useState } from "react";
import { GuestLoginButton } from "@/components/guest-login-reminder";
import { BuddyPostComments } from "@/components/buddy-post-comments";
import { SocialAvatar, SocialPostBody, SocialPostFrame } from "@/components/social-post-card";
import { SocialPostAuthorHeader } from "@/components/social-post-author-header";
import { EmptyState } from "@/components/student-ui";
import type { listGuestBuddyFeed } from "@/lib/buddy-posts";

type GuestFeed = Awaited<ReturnType<typeof listGuestBuddyFeed>>;
type GuestPost = GuestFeed["items"][number];
const dateFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "short", timeStyle: "medium", timeZone: "Asia/Shanghai", hour12: false });
const feedAction = "inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-sm font-medium text-slate-400 hover:bg-teal/5 hover:text-teal focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal";

export function GuestBuddyFeed({ initial, authorId, defaultCommentsOpen, focusCommentId }: { initial: GuestFeed; authorId?: string; defaultCommentsOpen?: boolean; focusCommentId?: string }) {
  const [feed, setFeed] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function loadMore() {
    if (pending || !feed.nextCursor) return;
    setPending(true);
    setError(false);
    try {
      const params = new URLSearchParams({ cursor: feed.nextCursor });
      if (authorId) params.set("authorId", authorId);
      const response = await fetch(`/api/buddy-posts/guest?${params}`, { cache: "no-store" });
      const payload = (await response.json()) as { ok: boolean; data?: GuestFeed };
      if (!response.ok || !payload.ok || !payload.data) throw new Error("Guest feed unavailable");
      const next = payload.data;
      setFeed((previous) => ({
        pinnedItems: previous.pinnedItems,
        items: [...previous.items, ...next.items.filter(({ id }) => !previous.items.some((item) => item.id === id))],
        nextCursor: next.nextCursor
      }));
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  const pinnedIds = new Set(feed.pinnedItems.map((post) => post.id));
  const posts = [...feed.pinnedItems, ...feed.items.filter((post) => !pinnedIds.has(post.id))];

  return (
    <>
      {posts.length === 0 && <EmptyState title={authorId ? "还没有公开帖子" : "暂时没有帖子"} description="最新动态会显示在这里。" />}
      {posts.map((post) => (
        <SocialPostFrame
          key={post.id}
          avatar={<SocialAvatar href={`/students/${post.author.id}`} size="sm" user={post.author} />}
          author={<GuestPostAuthor post={post} />}
          embedded={Boolean(authorId)}
          pinned={pinnedIds.has(post.id)}
          id={authorId ? `post-${post.id}` : undefined}
          actionMenu={<GuestLoginButton className="grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100" label="更多操作" message="登录后可操作动态">
            <MoreHorizontal aria-hidden="true" size={20} />
          </GuestLoginButton>}
          actions={<GuestPostActions post={post} defaultCommentsOpen={defaultCommentsOpen} focusCommentId={focusCommentId} />}
        >
          <SocialPostBody content={post.content} sharePayload={post.sharePayload} images={post.images} mentions={post.mentions} />
          {post.type === "repost" && <div className="mt-3"><GuestPostSource post={post.originalPost} /></div>}
        </SocialPostFrame>
      ))}
      {error && <p className="text-center text-sm text-coral" role="status">加载失败，请重试。</p>}
      {feed.nextCursor && <div className={authorId ? "px-5 py-4 text-center" : "text-center"}>
        <button className="secondary-button" disabled={pending} onClick={() => void loadMore()} type="button">{pending ? "加载中…" : "加载更多"}</button>
      </div>}
    </>
  );
}

function GuestPostAuthor({ post }: { post: GuestPost }) {
  return <SocialPostAuthorHeader author={post.author} dateLabel={dateFormat.format(new Date(post.createdAt))} />;
}

function GuestPostActions({ post, defaultCommentsOpen, focusCommentId }: { post: GuestPost; defaultCommentsOpen?: boolean; focusCommentId?: string }) {
  if (post.type === "repost" && !post.originalPost) return null;
  return <div className="flex flex-wrap gap-3">
    <GuestLoginButton className={feedAction} label={`点赞 ${post.likeCount}`} message="登录后可点赞"><Heart aria-hidden="true" size={16} />{post.likeCount}</GuestLoginButton>
    <BuddyPostComments guest postId={post.id} initialCount={post.commentCount} defaultOpen={defaultCommentsOpen} focusCommentId={focusCommentId} />
    <GuestLoginButton className={feedAction} label={`转发 ${post.repostCount}`} message="登录后可转发"><Repeat2 aria-hidden="true" size={16} />{post.repostCount}</GuestLoginButton>
  </div>;
}

function GuestPostSource({ post }: { post: GuestPost | null }) {
  if (!post) return <div className="rounded-2xl border border-border-soft/80 bg-surface-muted p-4">
    <p className="text-sm font-semibold text-slate-400">原内容不可查看</p>
  </div>;

  return <div className="min-w-0 rounded-2xl border border-border-soft/80 bg-surface-muted p-3 sm:p-4">
    <div className="flex min-w-0 items-start gap-3">
      <SocialAvatar href={`/students/${post.author.id}`} size="sm" user={post.author} />
      <div className="min-w-0 flex-1">
        <GuestPostAuthor post={post} />
        <SocialPostBody compact content={post.content} sharePayload={post.sharePayload} images={post.images} mentions={post.mentions} />
        {post.type === "repost" && <div className="mt-3 border-l-2 border-slate-200 pl-3"><GuestPostSource post={post.originalPost} /></div>}
        <div className="mt-3"><GuestPostActions post={post} /></div>
      </div>
    </div>
  </div>;
}
