import { findBuddyPostLinkTokens } from "./buddy-post-content";

export const buddyPostImageLimit = 9;
export const buddyPostImageMaxBytes = 5 * 1024 * 1024;
export const buddyPostMentionLimit = 10;

export const buddyPostMutedMessage = "你当前处于禁言状态，暂无法发帖、转帖、编辑帖子或评论。";

export type BuddyPostPermissions = { canPostImages: boolean; canMentionUsers: boolean; canPostLinks: boolean; isMuted: boolean };
export type BuddyPostImageDto = { id: string; url: string; width: number; height: number };
export type BuddyPostMentionDto = { recipientId: string; username: string; nickname: string };

export const defaultBuddyPostPermissions: BuddyPostPermissions = { canPostImages: false, canMentionUsers: false, canPostLinks: false, isMuted: false };

export function findBuddyPostMentionTokens(content: string) {
  const links = findBuddyPostLinkTokens(content);
  return Array.from(content.matchAll(/@([A-Za-z0-9_-]+)/g))
    .filter((match) => !/[A-Za-z0-9_@.-]/.test(content.charAt((match.index ?? 0) - 1)))
    .filter((match) => !links.some((link) => (match.index ?? 0) >= link.start && (match.index ?? 0) < link.end))
    .map((match) => ({ username: match[1], start: match.index ?? 0, end: (match.index ?? 0) + match[0].length }));
}

export function hasBuddyPostMention(content: string, username: string) {
  return findBuddyPostMentionTokens(content).some((token) => token.username === username);
}
