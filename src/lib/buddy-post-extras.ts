import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import sharp from "sharp";
import { BuddyError } from "@/lib/buddies";
import { deleteAiStudyObject, uploadAiStudyObject } from "@/lib/ai-study-storage";
import { detectAvatarContentType } from "@/lib/avatar-storage";
import { buddyPostImageLimit, buddyPostImageMaxBytes, buddyPostMentionLimit, buddyPostMutedMessage, hasBuddyPostMention, type BuddyPostPermissions } from "@/lib/buddy-post-rich-content";
import { prisma } from "@/lib/prisma";
import { createUserEventNotification } from "@/lib/user-event-notifications";
import { canUseBuddyPostLinks } from "@/lib/buddy-post-content";

export type BuddyPostExtrasInput = { files?: File[]; keepImageIds?: string[]; mentionIds?: string[] };
export type StoredImage = { id: string; objectKey: string; width: number; height: number };

export const buddyPostExtrasSelect = {
  images: { orderBy: { position: "asc" as const }, select: { id: true, width: true, height: true } },
  mentions: { where: { active: true }, select: { recipientId: true, username: true, nickname: true } }
} satisfies Prisma.BuddyPostSelect;

export const buddyCommentExtrasSelect = {
  images: buddyPostExtrasSelect.images,
  mentions: { select: buddyPostExtrasSelect.mentions.select }
} satisfies Prisma.BuddyPostCommentSelect;

export function serializeBuddyPostExtras(post: { images: { id: string; width: number; height: number }[]; mentions: { recipientId: string; username: string; nickname: string }[] }, comment = false) {
  return {
    images: post.images.map((image) => ({ ...image, url: `/api/buddy-posts/${comment ? "comment-images" : "images"}/${image.id}` })),
    mentions: post.mentions
  };
}

export async function getBuddyPostPermissions(userId: string, db: Prisma.TransactionClient = prisma) {
  const user = await db.user.findFirst({ where: { id: userId, role: "student", status: "active" }, select: { buddyPostImageAllowed: true, buddyPostMentionAllowed: true, buddyPostLinkAllowed: true, buddyMutedAt: true } });
  return { canPostImages: Boolean(user?.buddyPostImageAllowed), canMentionUsers: Boolean(user?.buddyPostMentionAllowed), canPostLinks: Boolean(user?.buddyPostLinkAllowed), isMuted: Boolean(user?.buddyMutedAt) };
}

export function assertBuddyPostNotMuted(permissions: BuddyPostPermissions) {
  if (permissions.isMuted) throw new BuddyError("BUDDY_POST_MUTED", buddyPostMutedMessage, 403);
}

export async function setBuddyPostMuted(studentId: string, muted: boolean) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "users" WHERE id = ${studentId} FOR UPDATE`;
    const user = await tx.user.findFirst({ where: { id: studentId, role: "student" }, select: { buddyMutedAt: true } });
    if (!user) throw new BuddyError("SOCIAL_PROFILE_NOT_FOUND", "用户不存在。", 404);
    const buddyMutedAt = muted ? user.buddyMutedAt ?? new Date() : null;
    if (Boolean(user.buddyMutedAt) !== muted) await tx.user.update({ where: { id: studentId }, data: { buddyMutedAt } });
    return { buddyMutedAt };
  });
}

export async function assertBuddyPostLinksAllowed(tx: Prisma.TransactionClient, authorId: string, content: string, previousContent = "") {
  await tx.$queryRaw`SELECT id FROM "users" WHERE id = ${authorId} FOR SHARE`;
  const permissions = await getBuddyPostPermissions(authorId, tx);
  assertBuddyPostNotMuted(permissions);
  if (!canUseBuddyPostLinks(content, permissions.canPostLinks, previousContent)) throw new BuddyError("BUDDY_POST_LINK_NOT_ALLOWED", "你暂未获得超链接发布权限。", 403);
}

export async function resolveBuddyMentionTargets(tx: Prisma.TransactionClient, authorId: string, ids: string[]) {
  const targets = ids.length ? await tx.user.findMany({ where: { id: { in: ids, not: authorId }, role: "student", status: "active", blockedUsers: { none: { blockedId: authorId } }, blockedBy: { none: { blockerId: authorId } } }, select: { id: true, username: true, studentProfile: { select: { nickname: true } } } }) : [];
  if (targets.length !== ids.length) throw new BuddyError("BUDDY_POST_MENTION_INVALID", "部分 @ 用户不存在或不可提及。");
  return targets;
}

export async function searchBuddyPostMentions(userId: string, input: string) {
  if (!(await getBuddyPostPermissions(userId)).canMentionUsers) throw new BuddyError("BUDDY_POST_MENTION_FORBIDDEN", "你暂未获得 @ 用户权限。", 403);
  const keyword = input.trim().slice(0, 60);
  if (!keyword) return [];
  const users = await prisma.user.findMany({
    where: {
      id: { not: userId }, role: "student", status: "active",
      blockedUsers: { none: { blockedId: userId } }, blockedBy: { none: { blockerId: userId } },
      OR: [{ username: { contains: keyword, mode: "insensitive" } }, { studentProfile: { nickname: { contains: keyword, mode: "insensitive" } } }]
    },
    select: { id: true, username: true, studentProfile: { select: { nickname: true, avatarImage: true } } },
    orderBy: [{ username: "asc" }], take: 10
  });
  return users.filter((user) => /^[A-Za-z0-9_-]+$/.test(user.username)).map((user) => ({ recipientId: user.id, username: user.username, nickname: user.studentProfile?.nickname || user.username, avatarImage: user.studentProfile?.avatarImage || null }));
}

function parseIdList(value: unknown, limit: number) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > limit || value.some((id) => typeof id !== "string" || !id || id.length > 128) || new Set(value).size !== value.length) {
    throw new BuddyError("BUDDY_POST_INVALID_EXTRAS", "帖子图片或 @ 用户信息无效。");
  }
  return value as string[];
}

export async function readBuddyPostRequest(request: Request, comment = false) {
  let body: Record<string, unknown>;
  let files: File[] | undefined;
  try {
    if (request.headers.get("content-type")?.includes("multipart/form-data")) {
      const form = await request.formData();
      const json = (key: string) => form.has(key) ? JSON.parse(String(form.get(key))) : undefined;
      body = { content: form.get("content"), share: json("share"), keepImageIds: json("keepImageIds"), mentionIds: json("mentionIds"), publishToCircle: json("publishToCircle"), allowExistingRepostUpdate: json("allowExistingRepostUpdate") };
      files = form.getAll("images").map((file) => { if (typeof file === "string") throw new Error("Invalid image"); return file; });
    } else {
      const input: unknown = await request.json();
      if (!input || typeof input !== "object" || Array.isArray(input) || "images" in input) throw new Error("Invalid body");
      body = input as Record<string, unknown>;
    }
  } catch {
    throw new BuddyError(comment ? "BUDDY_COMMENT_INVALID" : "BUDDY_POST_INVALID_CONTENT", comment ? "评论内容无效。" : "帖子内容无效。");
  }
  if (typeof body.content !== "string") throw new BuddyError(comment ? "BUDDY_COMMENT_INVALID" : "BUDDY_POST_INVALID_CONTENT", comment ? "评论内容无效。" : "帖子内容无效。");
  const extras: BuddyPostExtrasInput = { files, keepImageIds: parseIdList(body.keepImageIds, buddyPostImageLimit), mentionIds: parseIdList(body.mentionIds, buddyPostMentionLimit) };
  if (comment && (body.keepImageIds !== undefined || (body.publishToCircle !== undefined && typeof body.publishToCircle !== "boolean") || (body.allowExistingRepostUpdate !== undefined && typeof body.allowExistingRepostUpdate !== "boolean"))) throw new BuddyError("BUDDY_COMMENT_INVALID", "评论发布选项无效。");
  return { content: body.content, share: body.share, extras, publishToCircle: body.publishToCircle === true, allowExistingRepostUpdate: body.allowExistingRepostUpdate === true };
}

export async function deleteBuddyPostObjects(keys: string[]) {
  await Promise.allSettled(keys.map((key) => deleteAiStudyObject(key)));
}

export async function storeBuddyPostImages(authorId: string, files: File[] = [], comment = false) {
  if (!files.length) return [];
  const permissions = await getBuddyPostPermissions(authorId);
  assertBuddyPostNotMuted(permissions);
  if (!permissions.canPostImages) throw new BuddyError("BUDDY_POST_IMAGE_FORBIDDEN", "你暂未获得图片发布权限。", 403);
  if (files.length > buddyPostImageLimit) throw new BuddyError("BUDDY_POST_IMAGE_LIMIT", `每条${comment ? "评论" : "帖子"}最多上传 9 张图片。`);
  const stored: StoredImage[] = [];
  try {
    for (const file of files) {
      if (file.size > buddyPostImageMaxBytes || file.size <= 0) throw new BuddyError("BUDDY_POST_IMAGE_SIZE", "每张图片大小不能超过 5MB。");
      const body = Buffer.from(await file.arrayBuffer());
      if (!detectAvatarContentType(body)) throw new BuddyError("BUDDY_POST_IMAGE_TYPE", "图片仅支持 JPG、PNG、WebP。");
      let output: { data: Buffer; info: { width: number; height: number } };
      try {
        output = await sharp(body, { failOn: "error", limitInputPixels: 24_000_000 }).rotate().resize(1800, 1800, { fit: "inside", withoutEnlargement: true }).webp({ quality: 85 }).toBuffer({ resolveWithObject: true });
      } catch {
        throw new BuddyError("BUDDY_POST_IMAGE_INVALID", "图片无法读取，请重新选择。");
      }
      const id = randomUUID();
      const objectKey = `${comment ? "buddy-comments" : "buddy-posts"}/${authorId}/${id}.webp`;
      await uploadAiStudyObject({ key: objectKey, body: output.data, contentType: "image/webp" });
      stored.push({ id, objectKey, width: output.info.width, height: output.info.height });
    }
    return stored;
  } catch (error) {
    await deleteBuddyPostObjects(stored.map((image) => image.objectKey));
    throw error;
  }
}

export async function saveBuddyPostExtras(tx: Prisma.TransactionClient, authorId: string, postId: string, content: string, extras: BuddyPostExtrasInput, uploaded: StoredImage[], options: { previousContent?: string; suppressMentionNotifications?: boolean } = {}) {
  // Serialize against permission changes and guarantee all new capabilities are still authorized at commit.
  await tx.$queryRaw`SELECT id FROM "users" WHERE id = ${authorId} FOR SHARE`;
  const permissions = await getBuddyPostPermissions(authorId, tx);
  assertBuddyPostNotMuted(permissions);
  if (!canUseBuddyPostLinks(content, permissions.canPostLinks, options.previousContent)) throw new BuddyError("BUDDY_POST_LINK_NOT_ALLOWED", "你暂未获得超链接发布权限。", 403);
  if (uploaded.length && !permissions.canPostImages) throw new BuddyError("BUDDY_POST_IMAGE_FORBIDDEN", "你暂未获得图片发布权限。", 403);
  const existing = await tx.buddyPostImage.findMany({ where: { postId }, orderBy: { position: "asc" } });
  const keepIds = extras.keepImageIds ?? existing.map((image) => image.id);
  if (keepIds.some((id) => !existing.some((image) => image.id === id))) throw new BuddyError("BUDDY_POST_IMAGE_INVALID", "帖子图片信息无效，请刷新后重试。");
  if (keepIds.length + uploaded.length > buddyPostImageLimit) throw new BuddyError("BUDDY_POST_IMAGE_LIMIT", "每条帖子最多上传 9 张图片。");
  const removed = existing.filter((image) => !keepIds.includes(image.id));
  if (removed.length) await tx.buddyPostImage.deleteMany({ where: { postId, id: { in: removed.map((image) => image.id) } } });
  for (const [position, id] of keepIds.entries()) {
    if (existing.find((image) => image.id === id)?.position !== position) await tx.buddyPostImage.update({ where: { id }, data: { position } });
  }
  if (uploaded.length) await tx.buddyPostImage.createMany({ data: uploaded.map((image, index) => ({ ...image, postId, position: keepIds.length + index })) });

  const history = await tx.buddyPostMention.findMany({ where: { postId } });
  const selectedIds = extras.mentionIds ?? history.filter((mention) => mention.active && hasBuddyPostMention(content, mention.username)).map((mention) => mention.recipientId);
  const newIds = selectedIds.filter((id) => !history.some((mention) => mention.recipientId === id && mention.active));
  if (newIds.length && !permissions.canMentionUsers) throw new BuddyError("BUDDY_POST_MENTION_FORBIDDEN", "你暂未获得 @ 用户权限。", 403);
  const targets = await resolveBuddyMentionTargets(tx, authorId, newIds);
  for (const id of selectedIds) {
    const active = history.find((mention) => mention.active && mention.recipientId === id);
    const target = targets.find((user) => user.id === id);
    const username = active?.username ?? target?.username;
    if (!username || !hasBuddyPostMention(content, username)) throw new BuddyError("BUDDY_POST_MENTION_INVALID", "@ 用户与帖子文字不匹配，请重新选择。");
  }
  await tx.buddyPostMention.updateMany({ where: { postId, active: true, recipientId: { notIn: selectedIds } }, data: { active: false } });
  for (const target of targets) {
    const data = { username: target.username, nickname: target.studentProfile?.nickname || target.username, active: true };
    await tx.buddyPostMention.upsert({ where: { postId_recipientId: { postId, recipientId: target.id } }, create: { postId, recipientId: target.id, ...data }, update: data });
    if (!options.suppressMentionNotifications && !history.some((mention) => mention.recipientId === target.id)) {
      await createUserEventNotification(tx, { recipientId: target.id, actorId: authorId, type: "buddy_post_mentioned", postId, dedupeKey: `buddy-mention:${postId}:${target.id}` });
    }
  }
  return { imageCount: keepIds.length + uploaded.length, removedKeys: removed.map((image) => image.objectKey) };
}
