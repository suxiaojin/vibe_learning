import { prisma } from "@/lib/prisma";
import { z } from "zod";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = z.string().uuid().safeParse((await params).id);
  if (!id.success) return new Response(null, { status: 404 });
  const asset = await prisma.studentThemeAsset.findUnique({ where: { id: id.data }, select: { image: true } });
  if (!asset) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(asset.image), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" }
  });
}
