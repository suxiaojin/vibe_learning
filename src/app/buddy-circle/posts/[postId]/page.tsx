import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GuestBuddyFeed } from "@/components/guest-buddy-feed";
import { SocialPostActions } from "@/components/social-post-actions";
import { SocialPostCard, type SocialPostNode } from "@/components/social-post-card";
import { StudentPageShell } from "@/components/student-page-shell";
import { getCurrentUser } from "@/lib/auth";
import { getBuddyPostDetail, getGuestBuddyPostDetail } from "@/lib/buddy-posts";
import { formatBuddyError } from "@/lib/buddies";

export const dynamic = "force-dynamic";
const dateFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Shanghai", hour12: false });

function dateLabel(value: Date | string) {
  return dateFormat.format(new Date(value));
}

export default async function BuddyPostDetailPage({ params, searchParams }: {
  params: Promise<{ postId: string }>; searchParams: Promise<{ commentId?: string; view?: string }>;
}) {
  const { postId } = await params;
  const { commentId, view } = await searchParams;
  const user = await getCurrentUser();
  const post = user ? await getBuddyPostDetail(postId, user.id).catch(handleVisibilityError) : null;
  const guestPost = user ? null : await getGuestBuddyPostDetail(postId).catch(handleVisibilityError);
  if (!post && !guestPost) notFound();

  return (
    <StudentPageShell active="buddy-circle" maxWidthClassName="max-w-3xl">
      <div className="space-y-4">
        <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-slate-500 hover:text-teal" href="/buddy-circle"><ArrowLeft size={17} />返回一起上岸</Link>
        {post ? <SocialPostCard
          id={`post-${post.id}`}
          getDateLabel={dateLabel}
          post={post as SocialPostNode}
          renderActions={(target) => <SocialPostActions
            canLike={target.canLike}
            canRepost={target.canRepost}
            muted={Boolean(user?.buddyMutedAt)}
            initialLikeCount={target.likeCount}
            initialCommentCount={target.commentCount}
            initialLiked={target.likedByMe}
            initialRepostCount={target.repostCount}
            initialReposted={target.repostedByMe}
            postId={target.id}
            defaultCommentsOpen={target.id === postId && (view !== "post" || Boolean(commentId))}
            focusCommentId={target.id === postId ? commentId : undefined}
            repostSource={target.canRepost ? {
              authorName: target.author.nickname,
              content: target.content || target.originalPost?.content || "",
              createdAtLabel: dateLabel(target.createdAt),
              username: target.author.username
            } : undefined}
          />}
        /> : guestPost && <GuestBuddyFeed initial={{ pinnedItems: [], items: [guestPost], nextCursor: null }} defaultCommentsOpen={view !== "post" || Boolean(commentId)} focusCommentId={commentId} />}
      </div>
    </StudentPageShell>
  );
}

function handleVisibilityError(error: unknown): never {
  if (formatBuddyError(error)?.status === 404) notFound();
  throw error;
}
