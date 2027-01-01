export function findBuddyPostLinkTokens(content: string) {
  const pattern = /(?:https?:\/\/|www\.)[^\s<>"'，。！？、；：（）【】《》]*|\b[a-z0-9][a-z0-9.-]*\.(?:com|cn|net|org|edu|gov|io|ai|app|dev|top|xyz|site|me|cc|tv)\b(?::\d+)?(?:[/?#][^\s<>"'，。！？、；：（）【】《》]*)?/gi;
  return Array.from(content.matchAll(pattern)).map((match) => {
    const raw = match[0].replace(/[.,!?;:)\]}]+$/, "");
    const start = match.index ?? 0;
    let href: string | null = null;
    try {
      const explicitProtocol = /^https?:\/\//i.test(raw);
      const url = new URL(explicitProtocol ? raw : `https://${raw}`);
      if ((url.protocol === "http:" || url.protocol === "https:") && url.hostname && (explicitProtocol || url.hostname.includes(".")) && !url.username && !url.password) href = url.href;
    } catch { /* Invalid addresses are displayed as plain text. */ }
    return { raw, start, end: start + raw.length, href };
  });
}

export function containsBuddyPostLink(content: string) {
  return findBuddyPostLinkTokens(content).length > 0;
}

export function canUseBuddyPostLinks(content: string, allowed: boolean, previousContent = "") {
  if (allowed) return true;
  const existing = findBuddyPostLinkTokens(previousContent).map((token) => token.raw);
  return findBuddyPostLinkTokens(content).every(({ raw }) => {
    const index = existing.indexOf(raw);
    if (index === -1) return false;
    existing.splice(index, 1);
    return true;
  });
}

export function normalizeBuddyCommentText(content: string) {
  return content.replace(/\u0000/g, "").trim();
}

export function getBuddyCommentValidationIssue(input: unknown, options: { hasImages?: boolean; canPostLinks?: boolean } = {}) {
  if (typeof input !== "string") return { code: "BUDDY_COMMENT_INVALID", message: "评论仅支持文字和表情。" };
  const content = normalizeBuddyCommentText(input);
  if (!content && !options.hasImages) return { code: "BUDDY_COMMENT_EMPTY", message: "请输入评论内容。" };
  if (Array.from(content).length > 300) return { code: "BUDDY_COMMENT_TOO_LONG", message: "评论最多 300 字，请删减后发布。" };
  if (/(?:\b(?:ftp|file|data|mailto|javascript):|<\/?[a-z][^>]*>)/i.test(content)) return { code: "BUDDY_COMMENT_CONTENT_NOT_ALLOWED", message: "评论不能包含非 HTTP(S) 链接或富文本内容。" };
  if (!canUseBuddyPostLinks(content, Boolean(options.canPostLinks))) return { code: "BUDDY_COMMENT_CONTENT_NOT_ALLOWED", message: "你暂未获得超链接发布权限。" };
  return null;
}
