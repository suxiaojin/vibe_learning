import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { assertBuddyCommentPostVisible } from "@/lib/buddy-post-comments";
import { downloadAiStudyObject } from "@/lib/ai-study-storage";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ imageId: string }> }) {
  const { imageId } = await params;
  const image = await prisma.buddyPostImage.findUnique({ where: { id: imageId }, select: { postId: true, objectKey: true } });
  if (!image) return new NextResponse("Not found", { status: 404 });
  const user = await getCurrentUser();
  try {
    await assertBuddyCommentPostVisible(prisma, image.postId, user?.id);
    const object = await downloadAiStudyObject(image.objectKey);
    return new NextResponse(new Uint8Array(object.body), { headers: { "Cache-Control": "private, no-store", "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
