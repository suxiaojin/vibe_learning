import type { NextRequest } from "next/server";
import { parseHomepageMediaRange } from "@/lib/homepage-media";
import { prisma } from "@/lib/prisma";

type Context = { params: Promise<{ id: string }> };

// Files are immutable and may be reused by published cards. No student data is stored here.
async function serve(request: NextRequest, { params }: Context, headOnly: boolean) {
  const { id } = await params;
  if (!/^[0-9a-f]{32}$/.test(id)) return new Response(null, { status: 404 });
  const [file] = await prisma.$queryRaw<{ contentType: string; size: number }[]>`
    SELECT "contentType", octet_length("body") AS "size" FROM "weekly_report_media" WHERE id = ${id}
  `;
  if (!file || !["image/webp", "audio/mpeg"].includes(file.contentType)) return new Response(null, { status: 404 });

  const etag = `"${id}"`;
  const headers = new Headers({
    "Content-Type": file.contentType,
    "Cache-Control": "public, max-age=31536000, immutable",
    "ETag": etag,
    "X-Content-Type-Options": "nosniff"
  });
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });

  let start = 0, end = file.size - 1, status = 200;
  if (file.contentType === "audio/mpeg") {
    headers.set("Accept-Ranges", "bytes");
    const range = request.headers.get("range");
    const ifRange = request.headers.get("if-range");
    if (range && !headOnly && (!ifRange || ifRange === etag)) {
      const parsed = parseHomepageMediaRange(range, file.size);
      if (!parsed) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${file.size}` } });
      ({ start, end } = parsed);
      headers.set("Content-Range", `bytes ${start}-${end}/${file.size}`);
      status = 206;
    }
  }
  const length = end - start + 1;
  headers.set("Content-Length", String(length));
  if (headOnly) return new Response(null, { headers });
  const [row] = await prisma.$queryRaw<{ body: Uint8Array }[]>`
    SELECT substring("body" FROM ${start + 1}::int FOR ${length}::int) AS body
    FROM "weekly_report_media" WHERE id = ${id}
  `;
  return row ? new Response(new Uint8Array(row.body), { headers, status }) : new Response(null, { status: 404 });
}

export async function GET(request: NextRequest, context: Context) {
  return serve(request, context, false);
}

export async function HEAD(request: NextRequest, context: Context) {
  return serve(request, context, true);
}
