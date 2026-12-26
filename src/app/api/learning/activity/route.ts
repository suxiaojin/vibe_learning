import { z } from "zod";
import { getStudentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isStudyPath, splitStudyPulse, STUDY_MAX_SECONDS } from "@/lib/study-activity";

const pulse = z.object({
  userId: z.string().min(1).max(128),
  path: z.string().refine(isStudyPath),
  seconds: z.number().int().min(0).max(STUDY_MAX_SECONDS)
}).strict();

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if ((site && site !== "same-origin") || request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return new Response(null, { status: 403 });
  }
  if (Number(request.headers.get("content-length")) > 1024) return new Response(null, { status: 413 });
  const user = await getStudentSession();
  if (!user) return new Response(null, { status: 401 });
  const input = pulse.safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });
  // An old tab may still be open when another student signs in.
  if (input.data.userId !== user.id) return new Response(null, { status: 403 });

  const ranges = splitStudyPulse(input.data.seconds, new Date());
  // Each account has one server clock per date. PostgreSQL locks that row
  // before applying LEAST, so concurrent tabs cannot claim overlapping time.
  // Start at zero, except for the small portion of a pulse crossing midnight.
  const writes = ranges.map(({ date, until, seconds }, i) => prisma.$executeRaw`
    INSERT INTO "study_activity_days" AS d ("userId", "date", "activeSeconds", "lastPingAt")
    VALUES (${user.id}, (${date}::timestamptz AT TIME ZONE 'UTC')::date,
            ${i === 0 ? 0 : seconds}::int, ${until}::timestamptz AT TIME ZONE 'UTC')
    ON CONFLICT ("userId", "date") DO UPDATE SET
      "activeSeconds" = LEAST(86400, d."activeSeconds" + LEAST(${seconds}::int,
        EXTRACT(EPOCH FROM (EXCLUDED."lastPingAt" - d."lastPingAt"))::int)),
      "lastPingAt" = EXCLUDED."lastPingAt"
    WHERE ${seconds}::int > 0 AND EXCLUDED."lastPingAt" > d."lastPingAt"
  `);
  if (writes.length === 1) await writes[0];
  else await prisma.$transaction(writes);
  return new Response(null, { status: 204 });
}
