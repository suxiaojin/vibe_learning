import { Prisma } from "@prisma/client";
import type { BuddyShareCard, BuddyShareType } from "@/lib/buddy-share-cards";
import { normalizeBuddyShareInput } from "@/lib/buddy-share-cards";
import { BuddyError } from "@/lib/buddies";
import { prisma } from "@/lib/prisma";
import { getMedalLevel, getMedalRule } from "@/lib/rewards";
import { getBlockedUserIds, getFollowingIds } from "@/lib/social";
import { createUserEventNotification } from "@/lib/user-event-notifications";
import { getRegionMajorName } from "@/lib/region-major-name";
import { assertBuddyCommentPostVisible, visibleBuddyCommentsWhere } from "@/lib/buddy-post-comments";
import { containsBuddyPostLink } from "@/lib/buddy-post-content";
import { saveBuddyRepost } from "@/lib/buddy-post-reposts";
import { assertBuddyPostNotMuted, buddyPostExtrasSelect, deleteBuddyPostObjects, getBuddyPostPermissions, saveBuddyPostExtras, serializeBuddyPostExtras, storeBuddyPostImages, type BuddyPostExtrasInput } from "@/lib/buddy-post-extras";
import type { BuddyPostImageDto, BuddyPostMentionDto } from "@/lib/buddy-post-rich-content";

const postStudentProfileSelect = {
  avatarColor: true,
  avatarImage: true,
  bio: true,
  gender: true,
  nickname: true,
  regionId: true,
  major: { select: { name: true, regions: { select: { regionId: true, displayName: true } } } },
  region: { select: { province: true, studySystem: true } }
} satisfies Prisma.StudentProfileSelect;

export type BuddyFeedScope = "discover" | "following";
export type BuddyFeedSort = "latest" | "hot";
export type ProfilePostTab = "posts" | "likes" | "reposts";

export type BuddyFeedFilters = {
  cursor?: string;
  limit?: number;
  majorId?: string;
  province?: string;
  scope?: BuddyFeedScope;
  sort?: BuddyFeedSort;
  studySystem?: string;
};

type BuddyPostWithDetails = Prisma.BuddyPostGetPayload<{ select: ReturnType<typeof postDetailsSelect> }>;

type BuddyPostSourceRecord = NonNullable<BuddyPostWithDetails["originalPost"]>;
type BuddyPostSourceDto = {
  id: string;
  type: "original" | "repost";
  content: string;
  images: BuddyPostImageDto[];
  mentions: BuddyPostMentionDto[];
  deletedAt: Date | null;
  sharePayload: BuddyShareCard | null;
  shareType: BuddyShareType | null;
  author: ReturnType<typeof toPostUser>;
  createdAt: Date;
  likeCount: number;
  commentCount: number;
  repostCount: number;
  likedByMe: boolean;
  repostedByMe: boolean;
  canLike: boolean;
  canRepost: boolean;
  sourceState: "visible" | "deleted";
  originalPost: BuddyPostSourceDto | null;
};

type BuddyPostDto = {
  id: string;
  type: "original" | "repost";
  content: string;
  images: BuddyPostImageDto[];
  mentions: BuddyPostMentionDto[];
  createdAt: Date;
  pinnedAt: Date | null;
  deletedAt: Date | null;
  sharePayload: BuddyShareCard | null;
  shareType: BuddyShareType | null;
  author: ReturnType<typeof toPostUser>;
  likeCount: number;
  commentCount: number;
  repostCount: number;
  likedByMe: boolean;
  repostedByMe: boolean;
  canLike: boolean;
  canRepost: boolean;
  canDelete: boolean;
  sourceState: "visible" | "deleted";
  originalPost: BuddyPostSourceDto | null;
};

type BuddyHotCursor = {
  createdAt: Date;
  hotScore: number;
  id: string;
  rankingAt: Date;
};

type BuddyHotPostRow = {
  createdAt: Date;
  hotScore: number;
  id: string;
};

const buddyHotWindowMs = 30 * 24 * 60 * 60 * 1000;
const buddyHotHalfLifeSeconds = 7 * 24 * 60 * 60;

export async function createBuddyPost(authorId: string, contentInput: string, shareInput?: unknown, extras: BuddyPostExtrasInput = {}) {
  assertBuddyPostNotMuted(await getBuddyPostPermissions(authorId));
  const content = normalizePostContent(contentInput);
  const share = normalizeBuddyShareInput(shareInput);
  if (shareInput && typeof shareInput === "object" && "type" in shareInput && shareInput.type === "ai_study_qa_card" && !share) {
    throw new BuddyError("BUDDY_POST_INVALID_AI_STUDY_SHARE", "分享的问答内容不完整，请重新打开分享预览。");
  }
  if (!content && share?.type !== "ai_study_qa_card" && !extras.files?.length) {
    throw new BuddyError("BUDDY_POST_EMPTY", "动态内容不能为空。");
  }
  if (share) {
    assertPostContentAllowed(JSON.stringify(share));
  }

  const uploaded = await storeBuddyPostImages(authorId, extras.files);
  let post: BuddyPostWithDetails;
  try {
    post = await prisma.$transaction(async (tx) => {
      const created = await tx.buddyPost.create({
        data: { authorId, type: "original", content, imageCount: uploaded.length, sharePayload: share ? share as Prisma.InputJsonValue : undefined, shareType: share?.type },
        select: { id: true }
      });
      await saveBuddyPostExtras(tx, authorId, created.id, content, extras, uploaded);
      return tx.buddyPost.findUniqueOrThrow({ where: { id: created.id }, select: postDetailsSelect(authorId) });
    });
  } catch (error) {
    await deleteBuddyPostObjects(uploaded.map((image) => image.objectKey));
    throw error;
  }
  return toBuddyPostDto(post, authorId);
}

const guestFeedWhere = {
  deletedAt: null,
  author: { role: "student", status: "active" }
} satisfies Prisma.BuddyPostWhereInput;

const guestPostAuthorSelect = {
  id: true,
  username: true,
  role: true,
  status: true,
  studentProfile: { select: postStudentProfileSelect },
  _count: { select: { attempts: true } }
} satisfies Prisma.UserSelect;

const guestPostSelect = {
  id: true,
  type: true,
  content: true,
  ...buddyPostExtrasSelect,
  sharePayload: true,
  createdAt: true,
  deletedAt: true,
  author: { select: guestPostAuthorSelect },
  _count: { select: { likes: { where: { active: true } }, reposts: { where: { deletedAt: null } }, comments: { where: visibleBuddyCommentsWhere() } } }
} satisfies Prisma.BuddyPostSelect;

const guestFeedPostSelect = {
  ...guestPostSelect,
  originalPost: { select: {
    ...guestPostSelect,
    originalPost: { select: { ...guestPostSelect, originalPost: { select: guestPostSelect } } }
  } }
} satisfies Prisma.BuddyPostSelect;

type GuestPostRecord = Prisma.BuddyPostGetPayload<{ select: typeof guestPostSelect }> & { originalPost?: GuestPostRecord | null };

type GuestBuddyPost = {
  id: string;
  type: "original" | "repost";
  content: string;
  images: BuddyPostImageDto[];
  mentions: BuddyPostMentionDto[];
  sharePayload: BuddyShareCard | null;
  createdAt: string;
  author: ReturnType<typeof toPostUser>;
  likeCount: number;
  commentCount: number;
  repostCount: number;
  originalPost: GuestBuddyPost | null;
};

function toGuestBuddyPost(post: GuestPostRecord): GuestBuddyPost {
  const source = post.originalPost;
  return {
    id: post.id,
    type: post.type,
    content: post.content || "",
    ...serializeBuddyPostExtras(post),
    sharePayload: normalizeBuddyShareInput(post.sharePayload),
    createdAt: post.createdAt.toISOString(),
    author: toPostUser(post.author),
    likeCount: post._count.likes,
    commentCount: post._count.comments,
    repostCount: post._count.reposts,
    originalPost: post.type === "repost" && source && !source.deletedAt && source.author.role === "student" && source.author.status === "active"
      ? toGuestBuddyPost(source) : null
  };
}

export async function getGuestBuddyProfile(userId: string) {
  const author = await prisma.user.findFirst({
    where: { id: userId, ...guestFeedWhere.author },
    select: guestPostAuthorSelect
  });
  return author ? toPostUser(author) : null;
}

export async function getBuddyPostDetail(postId: string, viewerId: string) {
  await assertBuddyCommentPostVisible(prisma, postId, viewerId);
  const post = await prisma.buddyPost.findUnique({ where: { id: postId }, select: postDetailsSelect(viewerId) });
  return post ? toBuddyPostDto(post, viewerId) : null;
}

export async function getGuestBuddyPostDetail(postId: string) {
  await assertBuddyCommentPostVisible(prisma, postId);
  const post = await prisma.buddyPost.findUnique({
    where: { id: postId },
    select: {
      ...guestPostSelect,
      originalPost: { select: { ...guestPostSelect, originalPost: { select: guestPostSelect } } }
    }
  });
  return post ? toGuestBuddyPost(post) : null;
}

export async function listGuestBuddyFeed(cursor?: string, authorId?: string) {
  const pageSize = 20;
  const before = cursor ? await prisma.buddyPost.findUnique({
    where: { id: cursor, ...(authorId ? { authorId } : {}) },
    select: { createdAt: true, id: true }
  }) : null;
  if (cursor && !before) return { pinnedItems: [], items: [], nextCursor: null };
  const pinnedRows = !cursor && !authorId ? await prisma.buddyPost.findMany({
    where: { ...guestFeedWhere, pinnedAt: { not: null } },
    orderBy: [{ pinnedAt: "desc" }, { id: "desc" }],
    select: guestFeedPostSelect
  }) : [];
  const pinnedItems = (await filterVisiblePinnedPosts(pinnedRows)).map(toGuestBuddyPost);
  const rows = await prisma.buddyPost.findMany({
    where: {
      ...guestFeedWhere,
      ...(!authorId ? { pinnedAt: null } : {}),
      ...(authorId ? { authorId } : {}),
      ...(before ? { OR: [
        { createdAt: { lt: before.createdAt } },
        { createdAt: before.createdAt, id: { lt: before.id } }
      ] } : {})
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: pageSize + 1,
    select: guestFeedPostSelect
  });
  const items = rows.slice(0, pageSize).map(toGuestBuddyPost);
  return { pinnedItems, items, nextCursor: rows.length > pageSize ? items.at(-1)?.id || null : null };
}

async function filterVisiblePinnedPosts<T extends { id: string }>(posts: T[], viewerId?: string) {
  const visible = await Promise.all(posts.map(async (post) => {
    try {
      await assertBuddyCommentPostVisible(prisma, post.id, viewerId);
      return true;
    } catch (error) {
      if (error instanceof BuddyError && error.code === "BUDDY_COMMENT_POST_UNAVAILABLE") return false;
      throw error;
    }
  }));
  return posts.filter((_, index) => visible[index]);
}

export async function setBuddyPostPinned(studentId: string, postId: string, pinned: boolean) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "buddy_posts" WHERE id = ${postId} AND "authorId" = ${studentId} FOR UPDATE`;
    const post = await tx.buddyPost.findFirst({
      where: { id: postId, authorId: studentId, deletedAt: null, author: { role: "student" } },
      select: { id: true, pinnedAt: true }
    });
    if (!post) throw new BuddyError("BUDDY_POST_NOT_FOUND", "帖子不存在或已删除。", 404);
    if (pinned) await assertBuddyCommentPostVisible(tx, post.id);
    const pinnedAt = pinned ? post.pinnedAt ?? new Date() : null;
    if (Boolean(post.pinnedAt) !== pinned) await tx.buddyPost.update({ where: { id: post.id }, data: { pinnedAt } });
    return { pinnedAt };
  });
}

export async function deleteBuddyPost(authorId: string, postId: string) {
  const result = await prisma.buddyPost.updateMany({
    where: {
      id: postId,
      authorId,
      deletedAt: null
    },
    data: { deletedAt: new Date(), pinnedAt: null }
  });
  if (result.count !== 1) {
    throw new BuddyError("BUDDY_POST_NOT_FOUND", "动态不存在或不能删除。", 404);
  }
}

export async function editBuddyPost(authorId: string, postId: string, contentInput: unknown, extras: BuddyPostExtrasInput = {}) {
  assertBuddyPostNotMuted(await getBuddyPostPermissions(authorId));
  if (typeof contentInput !== "string") throw new BuddyError("BUDDY_POST_INVALID_CONTENT", "帖子仅支持文字和表情。");
  const content = normalizePostContent(contentInput);
  const ownerPost = await prisma.buddyPost.findFirst({ where: { id: postId, authorId, deletedAt: null }, select: { id: true } });
  if (!ownerPost) throw new BuddyError("BUDDY_POST_NOT_FOUND", "动态不存在或不能编辑。", 404);
  const uploaded = await storeBuddyPostImages(authorId, extras.files);
  let removedKeys: string[];
  try {
    removedKeys = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "buddy_posts" WHERE id = ${postId} AND "authorId" = ${authorId} FOR UPDATE`;
      const post = await tx.buddyPost.findFirst({ where: { id: postId, authorId, deletedAt: null }, select: { id: true, type: true, content: true, sharePayload: true } });
      if (!post) throw new BuddyError("BUDDY_POST_NOT_FOUND", "动态不存在或不能编辑。", 404);
      const result = await saveBuddyPostExtras(tx, authorId, postId, content, extras, uploaded, { previousContent: post.content || "" });
      if (!content && post.type === "original" && !post.sharePayload && !result.imageCount) throw new BuddyError("BUDDY_POST_EMPTY", "动态内容不能为空。");
      await tx.buddyPost.update({ where: { id: postId }, data: { content: post.type === "repost" ? content || null : content, imageCount: result.imageCount } });
      return result.removedKeys;
    });
  } catch (error) {
    await deleteBuddyPostObjects(uploaded.map((image) => image.objectKey));
    throw error;
  }
  await deleteBuddyPostObjects(removedKeys);
  return { id: postId, content };
}

export async function listBuddyFeed(userId: string, input?: BuddyFeedFilters) {
  const limit = normalizeLimit(input?.limit);
  const scope = input?.scope === "following" ? "following" : "discover";
  const sort = input?.sort === "hot" ? "hot" : "latest";
  const [followingIds, blockedIds] = await Promise.all([
    getFollowingIds(userId),
    getBlockedUserIds(userId)
  ]);
  if (scope === "following" && followingIds.length === 0) {
    return { pinnedItems: [], items: [], nextCursor: null };
  }
  const where = getFeedWhere(scope, userId, input, followingIds, blockedIds);
  let pinnedItems: BuddyPostDto[] = [];
  if (scope === "discover") {
    where.pinnedAt = null;
    if (!input?.cursor) {
      const pinnedPosts = await prisma.buddyPost.findMany({
        where: { ...getFeedWhere("discover", userId, input, [], blockedIds), pinnedAt: { not: null } },
        orderBy: [{ pinnedAt: "desc" }, { id: "desc" }],
        select: postDetailsSelect(userId)
      });
      pinnedItems = await Promise.all((await filterVisiblePinnedPosts(pinnedPosts, userId)).map((post) => toBuddyPostDto(post, userId)));
    }
  }

  if (sort === "hot") {
    return { pinnedItems, ...await listHotBuddyFeed(userId, limit, input, followingIds, blockedIds, where) };
  }

  const posts = await prisma.buddyPost.findMany({
    where,
    select: postDetailsSelect(userId),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...(input?.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
    take: limit + 1
  });

  const pagePosts = posts.slice(0, limit);
  const items = [];
  for (const post of pagePosts) {
    items.push(await toBuddyPostDto(post, userId));
  }

  return {
    pinnedItems,
    items,
    nextCursor: posts.length > limit ? pagePosts[pagePosts.length - 1]?.id || null : null
  };
}

async function listHotBuddyFeed(
  userId: string,
  limit: number,
  input: BuddyFeedFilters | undefined,
  followingIds: string[],
  blockedIds: string[],
  where: Prisma.BuddyPostWhereInput
) {
  const cursor = input?.cursor ? decodeBuddyHotCursor(input.cursor) : null;
  const rankingAt = cursor?.rankingAt || new Date();
  const windowStart = new Date(rankingAt.getTime() - buddyHotWindowMs);
  const rankingAtIso = rankingAt.toISOString();
  const windowStartIso = windowStart.toISOString();
  const scope = input?.scope === "following" ? "following" : "discover";
  const visibilityConditions: Prisma.Sql[] = [
    Prisma.sql`p."deletedAt" IS NULL`,
    Prisma.sql`p."createdAt" >= CAST(${windowStartIso} AS timestamp)`,
    Prisma.sql`p."createdAt" <= CAST(${rankingAtIso} AS timestamp)`,
    Prisma.sql`author.role = 'student'`,
    Prisma.sql`author.status = 'active'`,
    Prisma.sql`NOT EXISTS (
      SELECT 1
      FROM "social_blocks" author_block
      WHERE author_block."blockerId" = p."authorId"
        AND author_block."blockedId" = ${userId}
    )`
  ];

  if (scope === "following") {
    visibilityConditions.push(Prisma.sql`p."authorId" IN (${Prisma.join(followingIds)})`);
  } else {
    visibilityConditions.push(Prisma.sql`p."pinnedAt" IS NULL`);
    const excludedAuthorIds = Array.from(new Set([...followingIds, ...blockedIds]));
    if (excludedAuthorIds.length > 0) {
      visibilityConditions.push(Prisma.sql`p."authorId" NOT IN (${Prisma.join(excludedAuthorIds)})`);
    }
  }
  if (input?.majorId) {
    visibilityConditions.push(Prisma.sql`profile."majorId" = ${input.majorId}`);
  }
  if (input?.province) {
    visibilityConditions.push(Prisma.sql`region.province = ${input.province}`);
  }
  if (input?.studySystem) {
    visibilityConditions.push(Prisma.sql`region."studySystem" = ${input.studySystem}`);
  }

  const cursorFilter = cursor
    ? Prisma.sql`WHERE (
        ranked."hotScore" < ${cursor.hotScore}
        OR (ranked."hotScore" = ${cursor.hotScore} AND ranked."createdAt" < CAST(${cursor.createdAt.toISOString()} AS timestamp))
        OR (
          ranked."hotScore" = ${cursor.hotScore}
          AND ranked."createdAt" = CAST(${cursor.createdAt.toISOString()} AS timestamp)
          AND ranked.id < ${cursor.id}
        )
      )`
    : Prisma.empty;

  const rows = await prisma.$queryRaw<BuddyHotPostRow[]>(Prisma.sql`
    WITH ranked AS (
      SELECT
        p.id,
        p."createdAt",
        (
          1
          + COUNT(DISTINCT post_like.id) FILTER (
            WHERE post_like.active = TRUE
              AND post_like."createdAt" <= CAST(${rankingAtIso} AS timestamp)
          )
          + 2 * COUNT(DISTINCT repost.id) FILTER (
            WHERE repost."createdAt" <= CAST(${rankingAtIso} AS timestamp)
              AND (repost."deletedAt" IS NULL OR repost."deletedAt" > CAST(${rankingAtIso} AS timestamp))
          )
          + (
            SELECT COUNT(*) FROM "buddy_post_comments" comment
            INNER JOIN "users" commenter ON commenter.id = comment."authorId"
            WHERE comment."postId" = p.id
              AND comment."createdAt" <= CAST(${rankingAtIso} AS timestamp)
              AND (comment."deletedAt" IS NULL OR comment."deletedAt" > CAST(${rankingAtIso} AS timestamp))
              AND commenter.role = 'student' AND commenter.status = 'active'
          )
        ) * POWER(
          0.5::double precision,
          GREATEST(
            0,
            EXTRACT(EPOCH FROM (CAST(${rankingAtIso} AS timestamp) - p."createdAt")) / ${buddyHotHalfLifeSeconds}
          )
        ) AS "hotScore"
      FROM "buddy_posts" p
      INNER JOIN "users" author ON author.id = p."authorId"
      LEFT JOIN "student_profiles" profile ON profile."userId" = author.id
      LEFT JOIN "regions" region ON region.id = profile."regionId"
      LEFT JOIN "buddy_post_likes" post_like ON post_like."postId" = p.id
      LEFT JOIN "buddy_posts" repost ON repost."originalPostId" = p.id
      WHERE ${Prisma.join(visibilityConditions, " AND ")}
      GROUP BY p.id, p."createdAt"
    )
    SELECT ranked.id, ranked."createdAt", ranked."hotScore"
    FROM ranked
    ${cursorFilter}
    ORDER BY ranked."hotScore" DESC, ranked."createdAt" DESC, ranked.id DESC
    LIMIT ${limit + 1}
  `);

  const pageRows = rows.slice(0, limit);
  const postIds = pageRows.map((row) => row.id);
  const posts = postIds.length > 0
    ? await prisma.buddyPost.findMany({
        where: { AND: [where, { id: { in: postIds } }] },
        select: postDetailsSelect(userId)
      })
    : [];
  const postsById = new Map(posts.map((post) => [post.id, post]));
  const items = [];
  for (const row of pageRows) {
    const post = postsById.get(row.id);
    if (post) {
      items.push(await toBuddyPostDto(post, userId));
    }
  }

  return {
    items,
    nextCursor: rows.length > limit && pageRows.length > 0
      ? encodeBuddyHotCursor({
          createdAt: pageRows[pageRows.length - 1].createdAt,
          hotScore: Number(pageRows[pageRows.length - 1].hotScore),
          id: pageRows[pageRows.length - 1].id,
          rankingAt
        })
      : null
  };
}

function encodeBuddyHotCursor(cursor: BuddyHotCursor) {
  return Buffer.from(JSON.stringify({
    v: 1,
    rankingAt: cursor.rankingAt.toISOString(),
    hotScore: cursor.hotScore,
    createdAt: cursor.createdAt.toISOString(),
    id: cursor.id
  })).toString("base64url");
}

function decodeBuddyHotCursor(value: string): BuddyHotCursor {
  try {
    const payload = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as {
      v?: unknown;
      rankingAt?: unknown;
      hotScore?: unknown;
      createdAt?: unknown;
      id?: unknown;
    };
    const rankingAt = new Date(String(payload.rankingAt || ""));
    const createdAt = new Date(String(payload.createdAt || ""));
    const hotScore = Number(payload.hotScore);
    if (
      payload.v !== 1
      || !Number.isFinite(rankingAt.getTime())
      || !Number.isFinite(createdAt.getTime())
      || !Number.isFinite(hotScore)
      || typeof payload.id !== "string"
      || !payload.id
    ) {
      throw new Error("INVALID_CURSOR");
    }
    return { rankingAt, createdAt, hotScore, id: payload.id };
  } catch {
    throw new BuddyError("BUDDY_FEED_CURSOR_INVALID", "信息流游标无效，请刷新页面后重试。", 400);
  }
}

export async function getFollowingFeedUnreadCount(userId: string) {
  const existingReadState = await prisma.buddyFeedReadState.findUnique({
    where: { userId },
    select: { followingReadAt: true }
  });
  if (!existingReadState) {
    const initializedAt = new Date();
    await prisma.buddyFeedReadState.upsert({
      where: { userId },
      create: { userId, followingReadAt: initializedAt, discoveryReadAt: initializedAt },
      update: {}
    });
    return 0;
  }

  const [follows, blockedIds] = await Promise.all([
    prisma.socialFollow.findMany({
      where: {
        followerId: userId,
        following: {
          role: "student",
          status: "active"
        }
      },
      select: {
        followingId: true,
        createdAt: true
      }
    }),
    getBlockedUserIds(userId)
  ]);
  const blockedIdSet = new Set(blockedIds);
  const unreadWindows = follows
    .filter((follow) => !blockedIdSet.has(follow.followingId))
    .map((follow) => ({
      authorId: follow.followingId,
      createdAt: {
        gt: follow.createdAt > existingReadState.followingReadAt
          ? follow.createdAt
          : existingReadState.followingReadAt
      }
    }));
  if (unreadWindows.length === 0) {
    return 0;
  }

  const unreadPosts = await prisma.buddyPost.findMany({
    where: {
      deletedAt: null,
      author: {
        role: "student",
        status: "active",
        blockedUsers: { none: { blockedId: userId } }
      },
      OR: unreadWindows
    },
    select: { id: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 11
  });

  return unreadPosts.length;
}

export async function hasUnreadDiscoveryFeedPosts(userId: string) {
  const existingReadState = await prisma.buddyFeedReadState.findUnique({
    where: { userId },
    select: { discoveryReadAt: true }
  });
  if (!existingReadState) {
    const initializedAt = new Date();
    await prisma.buddyFeedReadState.upsert({
      where: { userId },
      create: { userId, discoveryReadAt: initializedAt },
      update: {}
    });
    return false;
  }

  const [followingIds, blockedIds] = await Promise.all([
    getFollowingIds(userId),
    getBlockedUserIds(userId)
  ]);
  const excludedAuthorIds = Array.from(new Set([...followingIds, ...blockedIds, userId]));
  const unreadPost = await prisma.buddyPost.findFirst({
    where: {
      createdAt: { gt: existingReadState.discoveryReadAt },
      deletedAt: null,
      authorId: { notIn: excludedAuthorIds },
      author: {
        role: "student",
        status: "active",
        blockedUsers: { none: { blockedId: userId } }
      }
    },
    select: { id: true }
  });

  return Boolean(unreadPost);
}

export async function markFollowingFeedRead(userId: string, readThroughAt: Date) {
  if (!Number.isFinite(readThroughAt.getTime())) {
    return;
  }
  const safeReadThroughAt = new Date(Math.min(readThroughAt.getTime(), Date.now()));
  const updateReadState = () => prisma.buddyFeedReadState.updateMany({
    where: {
      userId,
      followingReadAt: { lt: safeReadThroughAt }
    },
    data: { followingReadAt: safeReadThroughAt }
  });

  const updated = await updateReadState();
  if (updated.count > 0) {
    return;
  }
  const existing = await prisma.buddyFeedReadState.findUnique({
    where: { userId },
    select: { userId: true }
  });
  if (existing) {
    return;
  }

  try {
    await prisma.buddyFeedReadState.create({
      data: { userId, followingReadAt: safeReadThroughAt, discoveryReadAt: safeReadThroughAt }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      await updateReadState();
      return;
    }
    throw error;
  }
}

export async function markDiscoveryFeedRead(userId: string, readThroughAt: Date) {
  if (!Number.isFinite(readThroughAt.getTime())) {
    return;
  }
  const safeReadThroughAt = new Date(Math.min(readThroughAt.getTime(), Date.now()));
  const updateReadState = () => prisma.buddyFeedReadState.updateMany({
    where: {
      userId,
      discoveryReadAt: { lt: safeReadThroughAt }
    },
    data: { discoveryReadAt: safeReadThroughAt }
  });

  const updated = await updateReadState();
  if (updated.count > 0) {
    return;
  }
  const existing = await prisma.buddyFeedReadState.findUnique({
    where: { userId },
    select: { userId: true }
  });
  if (existing) {
    return;
  }

  try {
    await prisma.buddyFeedReadState.create({
      data: { userId, discoveryReadAt: safeReadThroughAt }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      await updateReadState();
      return;
    }
    throw error;
  }
}

export async function listProfileBuddyPosts(
  viewerId: string,
  targetId: string,
  input?: { cursor?: string; includeInteractions?: boolean; limit?: number; tab?: ProfilePostTab }
) {
  const limit = normalizeLimit(input?.limit);
  const tab = input?.tab || "posts";
  const where: Prisma.BuddyPostWhereInput = {
    deletedAt: null,
    author: {
      role: "student",
      status: "active"
    }
  };

  if (tab === "posts" && input?.includeInteractions) {
    return listProfileInteractionPosts(viewerId, targetId, limit);
  } else if (tab === "likes") {
    where.likes = { some: { userId: targetId, active: true } };
  } else {
    where.authorId = targetId;
    if (tab === "reposts") {
      where.type = "repost";
    }
  }

  const posts = await prisma.buddyPost.findMany({
    where,
    select: postDetailsSelect(viewerId),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...(input?.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
    take: limit + 1
  });

  const items = [];
  for (const post of posts.slice(0, limit)) {
    items.push(await toBuddyPostDto(post, viewerId));
  }

  return {
    items,
    nextCursor: posts.length > limit ? posts[limit].id : null
  };
}

async function listProfileInteractionPosts(viewerId: string, targetId: string, limit: number) {
  const visiblePostWhere: Prisma.BuddyPostWhereInput = {
    deletedAt: null,
    author: {
      role: "student",
      status: "active"
    }
  };
  const [ownPosts, likedRows] = await Promise.all([
    prisma.buddyPost.findMany({
      where: {
        ...visiblePostWhere,
        authorId: targetId
      },
      select: postDetailsSelect(viewerId),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit
    }),
    prisma.buddyPostLike.findMany({
      where: {
        userId: targetId,
        active: true,
        post: { is: visiblePostWhere }
      },
      include: {
        post: { select: postDetailsSelect(viewerId) }
      },
      orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
      take: limit
    })
  ]);

  const activityByPostId = new Map<string, { activityAt: number; post: BuddyPostWithDetails }>();
  for (const post of ownPosts) {
    activityByPostId.set(post.id, {
      activityAt: post.createdAt.getTime(),
      post
    });
  }
  for (const row of likedRows) {
    const activityAt = Math.max(row.updatedAt.getTime(), row.createdAt.getTime());
    const existing = activityByPostId.get(row.post.id);
    if (!existing || activityAt > existing.activityAt) {
      activityByPostId.set(row.post.id, {
        activityAt,
        post: row.post
      });
    }
  }

  const sortedPosts = Array.from(activityByPostId.values()).sort((left, right) => {
    if (right.activityAt !== left.activityAt) {
      return right.activityAt - left.activityAt;
    }
    return right.post.createdAt.getTime() - left.post.createdAt.getTime();
  });

  const items = [];
  for (const item of sortedPosts.slice(0, limit)) {
    items.push(await toBuddyPostDto(item.post, viewerId));
  }

  return { items, nextCursor: null };
}

export async function likeBuddyPost(userId: string, postId: string) {
  const post = await assertPostInteractable(postId);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.buddyPostLike.findUnique({
      where: {
        postId_userId: { postId, userId }
      }
    });

    if (existing) {
      if (!existing.active) {
        return tx.buddyPostLike.update({
          where: { id: existing.id },
          data: { active: true }
        });
      }
      return existing;
    }

    const like = await tx.buddyPostLike.create({
      data: {
        postId,
        userId,
        active: true
      }
    });
    if (post.authorId !== userId) {
      await createUserEventNotification(tx, {
        recipientId: post.authorId,
        actorId: userId,
        type: "buddy_post_liked",
        postId,
        dedupeKey: `buddy-like:${like.id}:first`
      });
    }
    return like;
  });
}

export async function unlikeBuddyPost(userId: string, postId: string) {
  await prisma.buddyPostLike.updateMany({
    where: { postId, userId, active: true },
    data: { active: false }
  });
}

export async function repostBuddyPost(userId: string, originalPostId: string, contentInput?: string) {
  assertBuddyPostNotMuted(await getBuddyPostPermissions(userId));
  const content = normalizePostContent(contentInput || "") || null;
  const original = await prisma.buddyPost.findFirst({
    where: {
      id: originalPostId,
      deletedAt: null,
      author: {
        role: "student",
        status: "active"
      }
    },
    select: {
      id: true,
      authorId: true,
      type: true,
      originalPost: { select: { deletedAt: true } }
    }
  });
  if (!original || getPostSourceState(original) !== "visible") {
    throw new BuddyError("BUDDY_POST_REPOST_SOURCE_UNAVAILABLE", "原动态不可转帖。", 404);
  }

  try {
    return await prisma.$transaction((tx) => saveBuddyRepost(tx, userId, original, content));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new BuddyError("BUDDY_POST_REPOST_ALREADY_EXISTS", "你已经转帖过这条动态。", 409);
    }
    throw error;
  }
}

export async function unrepostBuddyPost(userId: string, originalPostId: string) {
  const result = await prisma.buddyPost.updateMany({
    where: {
      authorId: userId,
      originalPostId,
      type: "repost",
      deletedAt: null
    },
    data: { deletedAt: new Date(), pinnedAt: null }
  });
  if (result.count !== 1) {
    throw new BuddyError("BUDDY_POST_REPOST_NOT_FOUND", "转帖不存在或已取消。", 404);
  }
}

export async function toBuddyPostDto(post: BuddyPostWithDetails, viewerId: string): Promise<BuddyPostDto> {
  const sourceState = getPostSourceState(post);
  const canInteract = !post.deletedAt && sourceState === "visible";
  const sharePayload = normalizeBuddyShareInput(post.sharePayload);

  return {
    id: post.id,
    type: post.type,
    content: post.content || "",
    ...serializeBuddyPostExtras(post),
    createdAt: post.createdAt,
    pinnedAt: post.pinnedAt,
    deletedAt: post.deletedAt,
    sharePayload,
    shareType: sharePayload?.type || null,
    author: toPostUser(post.author),
    likeCount: post._count.likes,
    commentCount: post._count.comments,
    repostCount: post._count.reposts,
    likedByMe: post.likes.some((like) => like.active),
    repostedByMe: post.reposts.length > 0,
    canLike: canInteract,
    canRepost: canInteract,
    canDelete: post.authorId === viewerId,
    sourceState,
    originalPost: post.originalPost ? await toBuddyPostSourceDto(post.originalPost, viewerId, 2) : null
  };
}

async function toBuddyPostSourceDto(
  source: BuddyPostSourceRecord,
  viewerId: string,
  depth: number
): Promise<BuddyPostSourceDto> {
  const fullSource = source.type === "repost" && depth > 0
    ? await prisma.buddyPost.findUnique({
        where: { id: source.id },
        select: postDetailsSelect(viewerId)
      })
    : null;
  const visibleSource = fullSource || source;
  const sourceState = visibleSource.deletedAt
    ? "deleted"
    : fullSource
      ? getPostSourceState(fullSource)
      : source.type === "original"
        ? "visible"
        : "deleted";
  const canInteract = !visibleSource.deletedAt && sourceState === "visible";
  const sharePayload = normalizeBuddyShareInput(visibleSource.sharePayload);

  return {
    id: visibleSource.id,
    type: visibleSource.type,
    content: visibleSource.content || "",
    ...serializeBuddyPostExtras(visibleSource),
    deletedAt: visibleSource.deletedAt,
    sharePayload,
    shareType: sharePayload?.type || null,
    author: toPostUser(visibleSource.author),
    createdAt: visibleSource.createdAt,
    likeCount: visibleSource._count.likes,
    commentCount: visibleSource._count.comments,
    repostCount: visibleSource._count.reposts,
    likedByMe: visibleSource.likes.some((like) => like.active),
    repostedByMe: visibleSource.reposts.length > 0,
    canLike: canInteract,
    canRepost: canInteract,
    sourceState,
    originalPost: fullSource?.originalPost && depth > 0
      ? await toBuddyPostSourceDto(fullSource.originalPost, viewerId, depth - 1)
      : null
  };
}

function getFeedWhere(
  scope: BuddyFeedScope,
  viewerId: string,
  input?: BuddyFeedFilters,
  followingIds: string[] = [],
  blockedIds: string[] = []
): Prisma.BuddyPostWhereInput {
  const profileWhere: Prisma.StudentProfileWhereInput = {};
  if (input?.majorId) {
    profileWhere.majorId = input.majorId;
  }
  if (input?.province || input?.studySystem) {
    profileWhere.region = {
      is: {
        ...(input.province ? { province: input.province } : {}),
        ...(input.studySystem ? { studySystem: input.studySystem } : {})
      }
    };
  }

  const where: Prisma.BuddyPostWhereInput = {
    deletedAt: null,
    author: {
      role: "student",
      status: "active",
      blockedUsers: { none: { blockedId: viewerId } },
      ...(Object.keys(profileWhere).length > 0 ? { studentProfile: { is: profileWhere } } : {})
    }
  };

  if (scope === "following") {
    where.authorId = { in: followingIds.filter((id) => !blockedIds.includes(id)) };
  } else {
    const excludedAuthorIds = Array.from(new Set([...followingIds, ...blockedIds]));
    if (excludedAuthorIds.length > 0) {
      where.authorId = { notIn: excludedAuthorIds };
    }
  }

  return where;
}

async function assertPostInteractable(postId: string) {
  const post = await prisma.buddyPost.findUnique({
    where: { id: postId },
    select: {
      id: true,
      authorId: true,
      deletedAt: true,
      type: true,
      author: { select: { role: true, status: true } },
      originalPost: { select: { deletedAt: true } }
    }
  });
  if (!post || post.deletedAt || post.author.role !== "student" || post.author.status !== "active") {
    throw new BuddyError("BUDDY_POST_NOT_VISIBLE", "动态不存在或不可见。", 404);
  }
  if (getPostSourceState(post) !== "visible") {
    throw new BuddyError("BUDDY_POST_REPOST_SOURCE_UNAVAILABLE", "该动态当前不可互动。", 409);
  }
  return post;
}

function getPostSourceState(post: {
  type: "original" | "repost";
  originalPost?: { deletedAt: Date | null } | null;
}) {
  if (post.type === "original") {
    return "visible" as const;
  }
  if (!post.originalPost || post.originalPost.deletedAt) {
    return "deleted" as const;
  }
  return "visible" as const;
}

function normalizePostContent(content: string) {
  return String(content || "").replace(/\u0000/g, "").trim();
}

function assertPostContentAllowed(content: string) {
  if (containsBuddyPostLink(content)) {
    throw new BuddyError("BUDDY_POST_LINK_NOT_ALLOWED", "发帖内容不能包含超链接。");
  }
}

function normalizeLimit(limit?: number) {
  return Math.max(1, Math.min(limit || 20, 50));
}

function postDetailsSelect(userId: string) {
  // The payload determines what can be rendered by this version, including when a
  // shared database has share types introduced by a different feature branch.
  const fields = {
    id: true,
    authorId: true,
    type: true,
    content: true,
    ...buddyPostExtrasSelect,
    createdAt: true,
    pinnedAt: true,
    deletedAt: true,
    sharePayload: true,
    author: { select: guestPostAuthorSelect },
    likes: { where: { userId }, select: { active: true, createdAt: true, updatedAt: true } },
    reposts: { where: { authorId: userId, deletedAt: null }, select: { id: true } },
    _count: {
      select: {
        likes: { where: { active: true } },
        reposts: { where: { deletedAt: null } },
        comments: { where: visibleBuddyCommentsWhere(userId) }
      }
    }
  } satisfies Prisma.BuddyPostSelect;
  return { ...fields, originalPost: { select: fields } } satisfies Prisma.BuddyPostSelect;
}

function toPostUser(user: {
  id: string;
  username: string;
  _count: { attempts: number };
  studentProfile?: {
    avatarColor: string | null;
    avatarImage: string | null;
    bio?: string | null;
    gender: "male" | "female" | null;
    regionId?: string | null;
    major?: { name: string; regions: Array<{ regionId: string; displayName: string | null }> } | null;
    nickname: string | null;
    region?: { province: string; studySystem: string } | null;
  } | null;
}) {
  const medalLevel = getMedalLevel(user._count.attempts);
  const medalRule = getMedalRule(medalLevel);

  return {
    id: user.id,
    username: user.username,
    nickname: user.studentProfile?.nickname || user.username,
    avatarImage: user.studentProfile?.avatarImage || "",
    avatarColor: user.studentProfile?.avatarColor || "green",
    gender: user.studentProfile?.gender || null,
    province: user.studentProfile?.region?.province || null,
    studySystem: user.studentProfile?.region?.studySystem || null,
    majorName: getRegionMajorName(user.studentProfile),
    medalLevel,
    medalLabel: medalRule.label
  };
}
