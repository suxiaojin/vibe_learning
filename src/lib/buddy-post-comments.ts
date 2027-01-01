import { Prisma } from "@prisma/client";
import { BuddyError } from "@/lib/buddies";
import { getBuddyCommentValidationIssue, normalizeBuddyCommentText } from "@/lib/buddy-post-content";
import { saveBuddyRepost } from "@/lib/buddy-post-reposts";
import { prisma } from "@/lib/prisma";
import { createUserEventNotification } from "@/lib/user-event-notifications";
import { assertBuddyPostNotMuted, buddyCommentExtrasSelect, deleteBuddyPostObjects, getBuddyPostPermissions, resolveBuddyMentionTargets, saveBuddyPostExtras, serializeBuddyPostExtras, storeBuddyPostImages, type BuddyPostExtrasInput, type StoredImage } from "@/lib/buddy-post-extras";
import { defaultBuddyPostPermissions, hasBuddyPostMention } from "@/lib/buddy-post-rich-content";

const pageSize = 10;
const commentsPerMinute = 5;

export type BuddyCommentSort = "latest" | "oldest";

function commentSelect(viewerId?: string) {
  return {
    id: true,
    content: true,
    ...buddyCommentExtrasSelect,
    createdAt: true,
    author: { select: {
      id: true,
      username: true,
      studentProfile: { select: { nickname: true, avatarColor: true, avatarImage: true } },
      followers: { where: { followerId: viewerId || "" }, select: { id: true }, take: 1 }
    } },
    likes: { where: { userId: viewerId || "", active: true }, select: { id: true }, take: 1 },
    _count: { select: { likes: { where: { active: true } } } }
  } satisfies Prisma.BuddyPostCommentSelect;
}

type CommentRecord = Prisma.BuddyPostCommentGetPayload<{ select: ReturnType<typeof commentSelect> }>;

function visibleStudentWhere(viewerId?: string): Prisma.UserWhereInput {
  return {
    role: "student",
    status: "active",
    ...(viewerId ? {
      blockedUsers: { none: { blockedId: viewerId } },
      blockedBy: { none: { blockerId: viewerId } }
    } : {})
  };
}

export function visibleBuddyCommentsWhere(viewerId?: string): Prisma.BuddyPostCommentWhereInput {
  return { deletedAt: null, author: visibleStudentWhere(viewerId) };
}

// Referenced reposts must also be visible before comments can be read or created.
export async function assertBuddyCommentPostVisible(db: Prisma.TransactionClient, postId: string, viewerId?: string) {
  const visited = new Set<string>();
  let currentId: string | null = postId;
  let authorId = "";

  while (currentId) {
    if (visited.has(currentId)) throw new BuddyError("BUDDY_COMMENT_POST_UNAVAILABLE", "该动态当前不可查看。", 404);
    visited.add(currentId);
    const post: { id: string; authorId: string; type: "original" | "repost"; originalPostId: string | null } | null = await db.buddyPost.findFirst({
      where: { id: currentId, deletedAt: null, author: visibleStudentWhere(viewerId) },
      select: { id: true, authorId: true, type: true, originalPostId: true }
    });
    if (!post || (post.type === "repost" && !post.originalPostId)) {
      throw new BuddyError("BUDDY_COMMENT_POST_UNAVAILABLE", "该动态当前不可查看。", 404);
    }
    if (currentId === postId) authorId = post.authorId;
    currentId = post.type === "repost" ? post.originalPostId : null;
  }
  return { authorId };
}

function serializeComment(comment: CommentRecord, postAuthorId: string, viewerId?: string) {
  return {
    id: comment.id,
    content: comment.content,
    ...serializeBuddyPostExtras(comment, true),
    createdAt: comment.createdAt.toISOString(),
    author: {
      id: comment.author.id,
      nickname: comment.author.studentProfile?.nickname || comment.author.username,
      avatarColor: comment.author.studentProfile?.avatarColor || "green",
      avatarImage: comment.author.studentProfile?.avatarImage || null
    },
    isPostAuthor: comment.author.id === postAuthorId,
    likeCount: comment._count.likes,
    likedByMe: comment.likes.length > 0,
    followedByMe: comment.author.followers.length > 0,
    canFollow: Boolean(viewerId && viewerId !== comment.author.id),
    canDelete: Boolean(viewerId && (viewerId === comment.author.id || viewerId === postAuthorId))
  };
}

export async function listBuddyPostComments(postId: string, viewerId?: string, cursor?: string, focus?: string, sort: BuddyCommentSort = "latest") {
  const post = await assertBuddyCommentPostVisible(prisma, postId, viewerId);
  const where: Prisma.BuddyPostCommentWhereInput = { postId, ...visibleBuddyCommentsWhere(viewerId) };
  const before = cursor ? await prisma.buddyPostComment.findFirst({
    where: { id: cursor, postId }, select: { id: true, createdAt: true }
  }) : null;
  if (cursor && !before) throw new BuddyError("BUDDY_COMMENT_CURSOR_INVALID", "评论列表已更新，请重新加载。", 400);

  const direction = sort === "oldest" ? "asc" : "desc";
  const comparison = sort === "oldest" ? "gt" : "lt";

  const [rows, count, focused] = await Promise.all([
    prisma.buddyPostComment.findMany({
      where: {
        ...where,
        ...(before ? { OR: [
          { createdAt: { [comparison]: before.createdAt } },
          { createdAt: before.createdAt, id: { [comparison]: before.id } }
        ] } : {})
      },
      orderBy: [{ createdAt: direction }, { id: direction }],
      take: pageSize + 1,
      select: commentSelect(viewerId)
    }),
    prisma.buddyPostComment.count({ where }),
    !cursor && focus ? prisma.buddyPostComment.findFirst({ where: { ...where, id: focus }, select: commentSelect(viewerId) }) : null
  ]);
  const items = rows.slice(0, pageSize).map((comment) => serializeComment(comment, post.authorId, viewerId));
  return {
    items,
    count,
    permissions: viewerId ? await getBuddyPostPermissions(viewerId) : defaultBuddyPostPermissions,
    nextCursor: rows.length > pageSize ? items[items.length - 1].id : null,
    focused: focused && !items.some((item) => item.id === focused.id) ? serializeComment(focused, post.authorId, viewerId) : null
  };
}

function normalizeComment(input: unknown, hasImages: boolean, canPostLinks: boolean) {
  const issue = getBuddyCommentValidationIssue(input, { hasImages, canPostLinks });
  if (issue) throw new BuddyError(issue.code, issue.message);
  return normalizeBuddyCommentText(input as string);
}

export async function createBuddyPostComment(authorId: string, postId: string, input: unknown, options?: { publishToCircle?: boolean; allowExistingRepostUpdate?: boolean; extras?: BuddyPostExtrasInput }) {
  const extras = options?.extras ?? {};
  const permissions = await getBuddyPostPermissions(authorId);
  assertBuddyPostNotMuted(permissions);
  const content = normalizeComment(input, Boolean(extras.files?.length), permissions.canPostLinks);
  const mentionIds = extras.mentionIds ?? [];
  if (mentionIds.length && !permissions.canMentionUsers) throw new BuddyError("BUDDY_POST_MENTION_FORBIDDEN", "你暂未获得 @ 用户权限。", 403);
  await assertBuddyCommentPostVisible(prisma, postId, authorId);
  const uploaded = await storeBuddyPostImages(authorId, extras.files, true);
  let repostUploaded: StoredImage[] = [];
  let result;
  try {
    if (options?.publishToCircle) repostUploaded = await storeBuddyPostImages(authorId, extras.files);
    result = await prisma.$transaction(async (tx) => {
    // Serialize rate-limit checks for a user, including simultaneous requests to different posts.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`buddy-comment:${authorId}`}, 0))::text`;
    await tx.$queryRaw`SELECT id FROM "buddy_posts" WHERE id = ${postId} FOR SHARE`;
    const post = await assertBuddyCommentPostVisible(tx, postId, authorId);
    const recent = await tx.buddyPostComment.count({ where: {
      authorId, createdAt: { gte: new Date(Date.now() - 60_000) }
    } });
    if (recent >= commentsPerMinute) {
      throw new BuddyError("BUDDY_COMMENT_RATE_LIMITED", "评论太频繁，请稍后再试。", 429);
    }

    await tx.$queryRaw`SELECT id FROM "users" WHERE id = ${authorId} FOR SHARE`;
    const currentPermissions = await getBuddyPostPermissions(authorId, tx);
    assertBuddyPostNotMuted(currentPermissions);
    normalizeComment(content, Boolean(uploaded.length), currentPermissions.canPostLinks);
    if (uploaded.length && !currentPermissions.canPostImages) throw new BuddyError("BUDDY_POST_IMAGE_FORBIDDEN", "你暂未获得图片发布权限。", 403);
    if (mentionIds.length && !currentPermissions.canMentionUsers) throw new BuddyError("BUDDY_POST_MENTION_FORBIDDEN", "你暂未获得 @ 用户权限。", 403);
    const targets = await resolveBuddyMentionTargets(tx, authorId, mentionIds);
    if (targets.some((target) => !hasBuddyPostMention(content, target.username))) throw new BuddyError("BUDDY_POST_MENTION_INVALID", "@ 用户与评论文字不匹配，请重新选择。");

    const created = await tx.buddyPostComment.create({
      data: { postId, authorId, content }, select: { id: true }
    });
    if (uploaded.length) await tx.buddyPostCommentImage.createMany({ data: uploaded.map((image, position) => ({ ...image, commentId: created.id, position })) });
    for (const target of targets) {
      await tx.buddyPostCommentMention.create({ data: { commentId: created.id, recipientId: target.id, username: target.username, nickname: target.studentProfile?.nickname || target.username } });
      await createUserEventNotification(tx, { recipientId: target.id, actorId: authorId, type: "buddy_comment_mentioned", postId, commentId: created.id, dedupeKey: `buddy-comment-mention:${created.id}:${target.id}` });
    }
    if (post.authorId !== authorId && !mentionIds.includes(post.authorId)) {
      await createUserEventNotification(tx, {
        recipientId: post.authorId,
        actorId: authorId,
        type: "buddy_post_commented",
        postId,
        commentId: created.id,
        dedupeKey: `buddy-comment:${created.id}`
      });
    }
    const repost = options?.publishToCircle ? await saveBuddyRepost(
      tx, authorId, { id: postId, authorId: post.authorId }, content || null, options.allowExistingRepostUpdate === true
    ) : null;
    const repostExtras = repost ? await saveBuddyPostExtras(tx, authorId, repost.id, content, { keepImageIds: [], mentionIds }, repostUploaded, { suppressMentionNotifications: true }) : null;
    if (repost && repostExtras) await tx.buddyPost.update({ where: { id: repost.id }, data: { imageCount: repostExtras.imageCount } });
    const comment = await tx.buddyPostComment.findUniqueOrThrow({ where: { id: created.id }, select: commentSelect(authorId) });
    const count = await tx.buddyPostComment.count({ where: { postId, ...visibleBuddyCommentsWhere(authorId) } });
    return {
      comment: serializeComment(comment, post.authorId, authorId),
      count,
      repost: repost ? { id: repost.id, repostCount: await tx.buddyPost.count({ where: { originalPostId: postId, deletedAt: null } }) } : null,
      removedKeys: repostExtras?.removedKeys ?? []
    };
    });
  } catch (error) {
    await deleteBuddyPostObjects([...uploaded, ...repostUploaded].map((image) => image.objectKey));
    throw error;
  }
  await deleteBuddyPostObjects(result.removedKeys);
  const { removedKeys, ...response } = result;
  return response;
}

export async function setBuddyPostCommentLike(userId: string, postId: string, commentId: string, active: boolean) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`buddy-comment-like:${commentId}:${userId}`}, 0))::text`;
    await tx.$queryRaw`SELECT id FROM "buddy_posts" WHERE id = ${postId} FOR SHARE`;
    await assertBuddyCommentPostVisible(tx, postId, userId);
    await tx.$queryRaw`SELECT id FROM "buddy_post_comments" WHERE id = ${commentId} AND "postId" = ${postId} FOR SHARE`;
    const comment = await tx.buddyPostComment.findFirst({
      where: { id: commentId, postId, ...visibleBuddyCommentsWhere(userId) }, select: { id: true, authorId: true }
    });
    if (!comment) throw new BuddyError("BUDDY_COMMENT_NOT_FOUND", "评论不存在或不可互动。", 404);

    if (active) {
      const where = { commentId_userId: { commentId, userId } };
      const existing = await tx.buddyPostCommentLike.findUnique({ where, select: { id: true } });
      const like = await tx.buddyPostCommentLike.upsert({
        where,
        create: { commentId, userId, active: true },
        update: { active: true }
      });
      if (!existing && comment.authorId !== userId) {
        await createUserEventNotification(tx, {
          recipientId: comment.authorId,
          actorId: userId,
          type: "buddy_post_comment_liked",
          postId,
          commentId,
          dedupeKey: `buddy-comment-like:${like.id}:first`
        });
      }
    } else {
      await tx.buddyPostCommentLike.updateMany({ where: { commentId, userId, active: true }, data: { active: false } });
    }
    const likeCount = await tx.buddyPostCommentLike.count({ where: { commentId, active: true } });
    return { liked: active, likeCount };
  });
}

export async function deleteBuddyPostComment(actorId: string, commentId: string, postId?: string, admin = false) {
  return prisma.$transaction(async (tx) => {
    const comment = await tx.buddyPostComment.findFirst({
      where: { id: commentId, ...(postId ? { postId } : {}) },
      select: { id: true, postId: true, authorId: true, post: { select: { authorId: true } } }
    });
    if (!comment) throw new BuddyError("BUDDY_COMMENT_NOT_FOUND", "评论不存在。", 404);
    if (!admin && actorId !== comment.authorId && actorId !== comment.post.authorId) {
      throw new BuddyError("BUDDY_COMMENT_FORBIDDEN", "没有权限删除这条评论。", 403);
    }

    const updated = await tx.buddyPostComment.updateMany({
      where: { id: comment.id, deletedAt: null }, data: { deletedAt: new Date(), deletedById: actorId }
    });
    if (updated.count) await tx.userEventNotification.deleteMany({ where: { commentId: comment.id } });
    const count = await tx.buddyPostComment.count({ where: { postId: comment.postId, ...visibleBuddyCommentsWhere(admin ? undefined : actorId) } });
    return { count };
  });
}

export async function deleteBuddyPostCommentFromNotification(recipientId: string, notificationId: string) {
  const notification = await prisma.userEventNotification.findFirst({
    where: { id: notificationId, recipientId, type: { in: ["buddy_post_commented", "buddy_comment_mentioned"] } },
    select: {
      postId: true,
      commentId: true,
      post: { select: { authorId: true } },
      comment: { select: { postId: true } }
    }
  });
  if (!notification?.commentId || !notification.postId || !notification.comment) {
    throw new BuddyError("BUDDY_COMMENT_NOTIFICATION_NOT_FOUND", "该评论已不存在或无法删除。", 404);
  }
  if (notification.post?.authorId !== recipientId || notification.comment.postId !== notification.postId) {
    throw new BuddyError("BUDDY_COMMENT_FORBIDDEN", "没有权限删除这条评论。", 403);
  }
  await deleteBuddyPostComment(recipientId, notification.commentId, notification.postId);
  return { postId: notification.postId };
}
