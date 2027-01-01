import type { Prisma } from "@prisma/client";
import { BuddyError } from "@/lib/buddies";
import { createUserEventNotification } from "@/lib/user-event-notifications";
import { hasBuddyPostMention } from "@/lib/buddy-post-rich-content";
import { assertBuddyPostLinksAllowed } from "@/lib/buddy-post-extras";

export async function saveBuddyRepost(tx: Prisma.TransactionClient, userId: string, original: { id: string; authorId: string }, content: string | null, allowExistingUpdate = true) {
  if (content) await assertBuddyPostLinksAllowed(tx, userId, content);
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`buddy-repost:${userId}:${original.id}`}, 0))::text`;
  const existing = await tx.buddyPost.findUnique({
    where: { authorId_originalPostId: { authorId: userId, originalPostId: original.id } },
    select: { id: true, deletedAt: true }
  });
  if (existing && !existing.deletedAt && !allowExistingUpdate) {
    throw new BuddyError("BUDDY_COMMENT_REPOST_EXISTS", "你已经转帖过该动态，确认更新原转帖后再发布。", 409);
  }

  const now = new Date();
  const repost = existing
    ? await tx.buddyPost.update({ where: { id: existing.id }, data: { content, deletedAt: null, createdAt: now } })
    : await tx.buddyPost.create({ data: { authorId: userId, type: "repost", content, originalPostId: original.id } });

  if (existing) {
    const mentions = await tx.buddyPostMention.findMany({ where: { postId: repost.id, active: true }, select: { recipientId: true, username: true } });
    const removed = mentions.filter((mention) => !hasBuddyPostMention(content || "", mention.username));
    if (removed.length) await tx.buddyPostMention.updateMany({ where: { postId: repost.id, recipientId: { in: removed.map((mention) => mention.recipientId) } }, data: { active: false } });
  }

  if ((!existing || existing.deletedAt) && original.authorId !== userId) {
    await createUserEventNotification(tx, {
      recipientId: original.authorId,
      actorId: userId,
      type: "buddy_post_reposted",
      postId: repost.id,
      dedupeKey: `buddy-repost:${repost.id}:${now.getTime()}`
    });
  }
  return repost;
}
