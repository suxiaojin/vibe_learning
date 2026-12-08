export function readCoursePreview(value: unknown) {
  if (typeof value !== "string") return null;
  const match = /^([a-zA-Z0-9_-]{1,80}):(public|major):([a-zA-Z0-9_-]{1,80})$/.exec(value);
  return match ? { key: value, regionId: match[1], kind: match[2] as "public" | "major", ownerId: match[3] } : null;
}

export function withCoursePreview(path: string, preview?: string | null) {
  if (!preview) return path;
  const url = new URL(path, "https://student.invalid");
  url.searchParams.set("preview", preview);
  return url.pathname + url.search + url.hash;
}
