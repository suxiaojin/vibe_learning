import { NextResponse } from "next/server";
import { getCurrentAdmin, getCurrentUser } from "@/lib/auth";
import { assertBuddyCommentPostVisible, visibleBuddyCommentsWhere } from "@/lib/buddy-post-comments";
import { downloadAiStudyObject } from "@/lib/ai-study-storage";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ imageId: string }> }) {
  const { imageId } = await params;
  const admin = new URL(request.url).searchParams.get("admin") === "1" && Boolean(await getCurrentAdmin());
  const user = admin ? null : await getCurrentUser();
  try {
    const image = await prisma.buddyPostCommentImage.findFirst({ where: { id: imageId, ...(admin ? {} : { comment: visibleBuddyCommentsWhere(user?.id) }) }, select: { objectKey: true, comment: { select: { postId: true } } } });
    if (!image) return new NextResponse("Not found", { status: 404 });
    if (!admin) await assertBuddyCommentPostVisible(prisma, image.comment.postId, user?.id);
    const object = await downloadAiStudyObject(image.objectKey);
    return new NextResponse(new Uint8Array(object.body), { headers: { "Cache-Control": "private, no-store", "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
