export function containsBuddyPostLink(content: string) {
  return /(?:https?:\/\/|www\.|\b[a-z0-9][a-z0-9-]*\.(?:com|cn|net|org|edu|gov|io|ai|app|dev|top|xyz|site|me|cc|tv)\b)/i.test(content);
}

export function normalizeBuddyCommentText(content: string) {
  return content.replace(/\u0000/g, "").trim();
}

export function getBuddyCommentValidationIssue(input: unknown) {
  if (typeof input !== "string") return { code: "BUDDY_COMMENT_INVALID", message: "评论仅支持文字和表情。" };
  const content = normalizeBuddyCommentText(input);
  if (!content) return { code: "BUDDY_COMMENT_EMPTY", message: "请输入评论内容。" };
  if (Array.from(content).length > 300) return { code: "BUDDY_COMMENT_TOO_LONG", message: "评论最多 300 字，请删减后发布。" };
  if (containsBuddyPostLink(content) || /(?:\b(?:ftp|file|data|mailto|javascript):|<\/?[a-z][^>]*>)/i.test(content)) {
    return { code: "BUDDY_COMMENT_CONTENT_NOT_ALLOWED", message: "评论仅支持文字和表情，不能包含超链接或富文本内容。" };
  }
  return null;
}
