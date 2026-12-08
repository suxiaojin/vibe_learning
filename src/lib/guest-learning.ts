import { createHash, randomBytes, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import type { GuestChallengeQuiz, GuestLearningSession, Prisma } from "@prisma/client";
import { cache } from "react";
import { summarizeChallengeScore } from "@/lib/challenge-score";
import { getFoundationOptions, FoundationSelectionError } from "@/lib/foundation";
import { publicQuestionHtml } from "@/lib/guest-question-html";
import { guestChallengeQuotaCookie, guestLearningCookie, guestLearningCookieOptions, guestLearningLifetimeSeconds, isGuestLearningToken } from "@/lib/guest-session-cookie";
import { readCoursePreview } from "@/lib/course-preview";
import { answersEqual } from "@/lib/learning";
import { normalizeQuestionOptions } from "@/lib/mock-tests";
import { prisma } from "@/lib/prisma";
import { isQuestionBankAutoGradedForOwner } from "@/lib/question-bank-types";
import { getBeijingDate, getDailyActiveReward } from "@/lib/rewards";
import {
  findSyllabusPathSection,
  getGuestLearningGroups,
  getSyllabusChallengeQuestions,
  type SyllabusProgressRecord
} from "@/lib/syllabus-learning";
import type { TrialCourseSelection } from "@/lib/trial-course-selection";

type GuestAttempt = {
  questionId: string;
  selectedAnswer: string[];
  isCorrect: boolean;
  gradingStatus: "auto_graded" | "ungraded";
  answeredAt: string;
};

type GuestChallenge = NonNullable<Awaited<ReturnType<typeof getSyllabusChallengeQuestions>>>;
type ChallengeQuestion = GuestChallenge["questions"][number];

const previewCookiePrefix = "vl_course_preview_";

function previewCookieName(key: string) {
  return previewCookiePrefix + createHash("sha256").update(key).digest("hex").slice(0, 24);
}

export async function readGuestSessionId(preview?: string | null) {
  if (preview && !readCoursePreview(preview)) return null;
  const token = (await cookies()).get(preview ? previewCookieName(preview) : guestLearningCookie)?.value;
  return isGuestLearningToken(token) ? hashToken(token) : null;
}

export async function readGuestPreviewSessionIds() {
  return [...new Set((await cookies()).getAll().filter(({ name, value }) => name.startsWith(previewCookiePrefix) && isGuestLearningToken(value)).map(({ value }) => hashToken(value)))];
}

export async function clearGuestPreviewCookies() {
  const jar = await cookies();
  for (const { name } of jar.getAll()) if (name.startsWith(previewCookiePrefix)) jar.delete(name);
}

export async function clearGuestLearningCookie() {
  (await cookies()).delete(guestLearningCookie);
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function createGuestSession(db: Prisma.TransactionClient, id: string, now: Date) {
  await db.$executeRaw`
    DELETE FROM "guest_learning_sessions" WHERE "id" IN (
      SELECT "id" FROM "guest_learning_sessions"
      WHERE "expiresAt" <= ${now} AND "id" <> ${id}
      ORDER BY "expiresAt" LIMIT 20 FOR UPDATE SKIP LOCKED
    )
  `;
  await db.guestLearningSession.createMany({
    data: { id, expiresAt: new Date(now.getTime() + guestLearningLifetimeSeconds * 1000) },
    skipDuplicates: true
  });
}

export const recordGuestDailyVisit = cache(async () => {
  const id = await readGuestSessionId();
  return id ? recordGuestVisit(id) : null;
});

async function recordGuestVisit(id: string) {
  const now = new Date();
  const occurredOn = getBeijingDate(now);
  const session = await prisma.guestLearningSession.findUnique({
    where: { id },
    select: { expiresAt: true, dailyLogins: { where: { occurredOn }, select: { occurredOn: true } } }
  });
  if (session?.expiresAt && session.expiresAt <= now) return null;
  if (session?.dailyLogins.length) return id;

  return prisma.$transaction(async (db) => {
    if (!session) await createGuestSession(db, id, now);
    if (!await lockGuestLearning(db, id)) return null;

    const mostRecent = await db.guestDailyLogin.findFirst({
      where: { guestSessionId: id },
      orderBy: { occurredOn: "desc" },
      select: { balanceAfter: true, occurredOn: true }
    });
    if (mostRecent && mostRecent.occurredOn >= occurredOn) return id;

    const [{ count }] = await db.$queryRaw<{ count: number }[]>`
      SELECT COALESCE(SUM(jsonb_array_length("attempts")), 0)::int AS "count"
      FROM "guest_challenge_quizzes" WHERE "guestSessionId" = ${id}
    `;
    const reward = await getDailyActiveReward(db, count, now);
    if (reward) {
      await db.guestDailyLogin.create({
        data: { ...reward, guestSessionId: id, balanceAfter: (mostRecent?.balanceAfter ?? 0) + reward.amount }
      });
    }
    return id;
  });
}

export async function startGuestLearning(selection: TrialCourseSelection) {
  const options = await loadGuestFoundationOptions(selection.regionId);
  if (!options?.majors.some((major) => major.id === selection.majorId) ||
      (selection.publicSubjectId && !options.publicSubjects.some((subject) => subject.id === selection.publicSubjectId))) {
    return "unavailable" as const;
  }

  let sessionId = await recordGuestDailyVisit();
  if (!sessionId) {
    const token = randomBytes(32).toString("hex");
    sessionId = await recordGuestVisit(hashToken(token));
    if (!sessionId) return "unavailable" as const;
    (await cookies()).set(guestLearningCookie, token, guestLearningCookieOptions());
  }
  const now = new Date();
  const previous = !selection.publicSubjectId ? await prisma.guestLearningSession.findFirst({
    where: { id: sessionId, regionId: selection.regionId, expiresAt: { gt: now } },
    select: { publicSubjectId: true }
  }) : null;
  const previousSubjectId = options.publicSubjects.find((subject) => subject.id === previous?.publicSubjectId)?.id;
  const data = {
    regionId: selection.regionId,
    majorId: selection.majorId,
    publicSubjectId: selection.publicSubjectId || previousSubjectId || options.publicSubjects[0]?.id || null
  };
  const existing = await prisma.guestLearningSession.updateMany({
    where: {
      id: sessionId,
      expiresAt: { gt: now }
    },
    data
  });
  return existing.count > 0 ? "saved" as const : "unavailable" as const;
}

export async function startCoursePreview(key: string) {
  const selected = readCoursePreview(key);
  if (!selected) return false;
  const options = await loadGuestFoundationOptions(selected.regionId);
  if (!options || !(selected.kind === "major" ? options.majors : options.publicSubjects).some(({ id }) => id === selected.ownerId)) return false;
  const regionId = selected.regionId;
  const majorId = selected.kind === "major" ? selected.ownerId : null;
  const publicSubjectId = selected.kind === "public" ? selected.ownerId : null;
  const currentId = await readGuestSessionId(key);
  const current = currentId && await prisma.guestLearningSession.findFirst({
    where: { id: currentId, expiresAt: { gt: new Date() }, regionId, majorId, publicSubjectId }, select: { id: true }
  });
  if (current) return true;
  const token = randomBytes(32).toString("hex");
  const id = hashToken(token);
  const now = new Date();
  await prisma.$transaction(async (db) => {
    await createGuestSession(db, id, now);
    await db.guestLearningSession.update({ where: { id }, data: { regionId, majorId, publicSubjectId } });
  });
  (await cookies()).set(previewCookieName(key), token, guestLearningCookieOptions());
  return true;
}

export async function getGuestPlanSelection() {
  const id = await readGuestSessionId();
  if (!id) return null;

  const session = await prisma.guestLearningSession.findFirst({
    where: { id, expiresAt: { gt: new Date() } }
  });
  if (!session?.regionId || !session.majorId) return null;
  return { ...session, regionId: session.regionId, majorId: session.majorId };
}

async function loadGuestFoundationOptions(regionId: string) {
  try {
    return await getFoundationOptions(regionId);
  } catch (error) {
    if (error instanceof FoundationSelectionError) return null;
    throw error;
  }
}

export async function getGuestFoundationProfile(preview?: string | null) {
  const selected = preview ? readCoursePreview(preview) : null;
  if (preview && !selected) return null;
  const previewId = selected ? await readGuestSessionId(selected.key) : null;
  const session = selected ? (previewId ? await prisma.guestLearningSession.findFirst({ where: { id: previewId, expiresAt: { gt: new Date() } } }) : null) : await getGuestPlanSelection();
  if (!session?.regionId) return null;
  if (selected && (session.regionId !== selected.regionId || (selected.kind === "major" ? session.majorId : session.publicSubjectId) !== selected.ownerId)) return null;
  const options = await loadGuestFoundationOptions(session.regionId);
  const region = options?.regions.find(({ id }) => id === session.regionId);
  const major = options?.majors.find(({ id }) => id === session.majorId);
  if (!region || (!selected && !major) || (selected?.kind === "major" && !major)) return null;
  const publicSubject = options?.publicSubjects.find(({ id }) => id === session.publicSubjectId) || null;
  if (selected?.kind === "public" && !publicSubject) return null;

  return { session, profile: { regionId: region.id, region, majorId: major?.id ?? null, major: major ?? null, publicSubjectId: publicSubject?.id ?? null, publicSubject } };
}

export async function getGuestLearningPath(knowledgeMap = false, preview?: string | null) {
  const guest = await getGuestFoundationProfile(preview);
  if (!guest) return null;
  const { session, profile } = guest;
  const completedQuizzes = await prisma.guestChallengeQuiz.findMany({
      where: { guestSessionId: session.id, completedAt: { not: null } },
      select: { syllabusItemId: true, score: true, passed: true, completedAt: true },
      orderBy: { completedAt: "asc" }
  });

  const progress = new Map<string, SyllabusProgressRecord>();
  for (const quiz of completedQuizzes) {
    const previous = progress.get(quiz.syllabusItemId);
    progress.set(quiz.syllabusItemId, {
      syllabusItemId: quiz.syllabusItemId,
      status: quiz.passed || previous?.status === "passed" ? "passed" : "unlocked",
      bestScore: Math.max(previous?.bestScore ?? 0, quiz.score ?? 0),
      passedAt: previous?.passedAt || (quiz.passed ? quiz.completedAt : null)
    });
  }
  const groups = await getGuestLearningGroups(profile, progress, knowledgeMap);
  return { session, groups, profile };
}

export async function getGuestChallenge(sectionId: string, preview?: string | null) {
  const path = await getGuestLearningPath(false, preview);
  if (!path) return null;
  const access = findSyllabusPathSection(path.groups, sectionId);
  const versionId = access?.section.challengeVersionId;
  if (!access || access.locked || !versionId) return null;

  const [challenge, draft] = await Promise.all([
    getSyllabusChallengeQuestions(access, versionId, true, true),
    prisma.guestChallengeQuiz.findFirst({
      where: {
        guestSessionId: path.session.id,
        syllabusItemId: sectionId,
        chapterChallengeVersionId: versionId,
        completedAt: null
      }
    })
  ]);
  if (!challenge?.questions.length) return null;
  return { session: path.session, challenge, draft };
}

const guestCourseChallengeLimit = 3;

async function readGuestQuotaId() {
  const token = (await cookies()).get(guestChallengeQuotaCookie)?.value;
  return isGuestLearningToken(token) ? hashToken(token) : null;
}

// Store per-browser reservations in a separate guest session. Empty quiz records here
// are quota markers, never answers or progress, and are not imported on sign-in.
export async function reserveGuestChallenge(access: NonNullable<Awaited<ReturnType<typeof getGuestChallenge>>>) {
  const quotaId = await readGuestQuotaId();
  if (!quotaId) return "unavailable" as const;
  const { challenge } = access;
  const sectionId = challenge.section.id;
  const courseId = challenge.course.id;
  const primaryId = await readGuestSessionId();
  const previousIds = [...new Set([...(primaryId ? [primaryId] : []), ...await readGuestPreviewSessionIds()])].filter((id) => id !== quotaId);
  const now = new Date();

  return prisma.$transaction(async (db) => {
    await db.guestLearningSession.deleteMany({ where: { id: quotaId, expiresAt: { lte: now } } });
    await createGuestSession(db, quotaId, now);
    if (!await lockGuestLearning(db, quotaId)) return "unavailable" as const;

    // Include existing guest attempts, so enabling the limit cannot erase prior access.
    const [markers, previous] = await Promise.all([
      db.guestChallengeQuiz.findMany({ where: { guestSessionId: quotaId }, select: { syllabusItemId: true } }),
      previousIds.length ? db.guestChallengeQuiz.findMany({
        where: { guestSessionId: { in: previousIds }, guestSession: { expiresAt: { gt: now } } },
        select: { syllabusItemId: true, chapterChallengeVersionId: true }, orderBy: { startedAt: "asc" }
      }) : []
    ]);
    const known = new Set(markers.map(({ syllabusItemId }) => syllabusItemId));
    const imported = previous.flatMap((quiz) => {
      if (known.has(quiz.syllabusItemId)) return [];
      known.add(quiz.syllabusItemId);
      return [{ id: randomUUID(), guestSessionId: quotaId, syllabusItemId: quiz.syllabusItemId, chapterChallengeVersionId: quiz.chapterChallengeVersionId, attempts: [] }];
    });
    if (imported.length) await db.guestChallengeQuiz.createMany({ data: imported });
    if (known.has(sectionId)) return "allowed" as const;

    const inCourse = await db.syllabusItem.count({
      where: { id: { in: [...known] }, courseId }
    });
    if (inCourse >= guestCourseChallengeLimit) return "limit" as const;
    await db.guestChallengeQuiz.create({ data: {
      id: randomUUID(), guestSessionId: quotaId, syllabusItemId: sectionId,
      chapterChallengeVersionId: challenge.challengeVersionId, attempts: []
    } });
    return "allowed" as const;
  });
}

export async function hasGuestChallengeReservation(sectionId: string) {
  const quotaId = await readGuestQuotaId();
  if (!quotaId) return false;
  return Boolean(await prisma.guestChallengeQuiz.findFirst({
    where: { guestSessionId: quotaId, syllabusItemId: sectionId, guestSession: { expiresAt: { gt: new Date() } } },
    select: { id: true }
  }));
}

export function getGuestAttempts(quiz: Pick<GuestChallengeQuiz, "attempts"> | null): GuestAttempt[] {
  return (quiz?.attempts as GuestAttempt[] | undefined) ?? [];
}

export function isGuestQuestionScored(challenge: GuestChallenge, question: ChallengeQuestion) {
  return isQuestionBankAutoGradedForOwner(question.type, challenge.group.key, challenge.group.name, question.fillBlankScored);
}

function publicReferenceAnswer(question: ChallengeQuestion) {
  const answer = "answer" in question ? question.answer : null;
  const values = Array.isArray(answer) ? answer : [answer];
  return values.flatMap((value) => {
    if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") return [];
    const text = String(value);
    return [text.includes("<") || /&nbsp;|&#160;|&#x0*a0;/i.test(text) ? publicQuestionHtml(text) : text];
  });
}

export function getPublicGuestQuestion(question: ChallengeQuestion) {
  const { id, type, fillBlankScored, stem, options, source, questionBank } = question;
  return {
    id, type, fillBlankScored, source, questionBank,
    stem: publicQuestionHtml(stem),
    options: normalizeQuestionOptions(options).map(({ key, text }) => ({ key, text: publicQuestionHtml(text) }))
  };
}

export function getPublicGuestAttempt(question: ChallengeQuestion, attempt: GuestAttempt) {
  return { ...attempt, id: attempt.questionId, correctAnswer: publicReferenceAnswer(question) };
}

export async function lockGuestLearning(db: Prisma.TransactionClient, id: string) {
  const [guest] = await db.$queryRaw<GuestLearningSession[]>`
    SELECT * FROM "guest_learning_sessions" WHERE "id" = ${id} AND "expiresAt" > CURRENT_TIMESTAMP FOR UPDATE
  `;
  return guest ?? null;
}

export async function saveGuestChallenge(
  access: NonNullable<Awaited<ReturnType<typeof getGuestChallenge>>>,
  quizId: string,
  submission: { questionId: string; answer: string[] } | null
) {
  const { session, challenge } = access;
  const sectionId = challenge.section.id;
  const question = submission && challenge.questions.find((item) => item.id === submission.questionId);
  if (submission && !question) return null;

  return prisma.$transaction(async (db) => {
    const currentGuest = await lockGuestLearning(db, session.id);
    if (!currentGuest || currentGuest.regionId !== session.regionId || currentGuest.majorId !== session.majorId ||
        currentGuest.publicSubjectId !== session.publicSubjectId) return null;

    const existing = await db.guestChallengeQuiz.findUnique({ where: { id: quizId } });
    if (existing && (existing.guestSessionId !== session.id || existing.syllabusItemId !== sectionId ||
      existing.chapterChallengeVersionId !== challenge.challengeVersionId)) return null;
    if (!existing && await db.guestChallengeQuiz.findFirst({
      where: {
        guestSessionId: session.id,
        syllabusItemId: sectionId,
        chapterChallengeVersionId: challenge.challengeVersionId,
        completedAt: null
      },
      select: { id: true }
    })) return null;

    const attempts = new Map(getGuestAttempts(existing).map((attempt) => [attempt.questionId, attempt]));
    const now = new Date();
    function record(item: ChallengeQuestion, selectedAnswer: string[]) {
      if (attempts.has(item.id)) return;
      const autoGraded = isGuestQuestionScored(challenge, item);
      attempts.set(item.id, {
        questionId: item.id,
        selectedAnswer,
        isCorrect: autoGraded && "answer" in item && answersEqual(selectedAnswer, item.answer),
        gradingStatus: autoGraded ? "auto_graded" : "ungraded",
        answeredAt: now.toISOString()
      });
    }

    const resultPath = `/learn/${sectionId}/result?sessionId=${quizId}`;
    if (!existing?.completedAt) {
      if (question && submission) record(question, submission.answer);
      else challenge.questions.forEach((item) => record(item, []));

      const currentAttempts = challenge.questions.flatMap((item) => {
        const attempt = attempts.get(item.id);
        return attempt ? [attempt] : [];
      });
      const complete = currentAttempts.length === challenge.questions.length;
      const scored = currentAttempts.filter((attempt) => attempt.gradingStatus === "auto_graded");
      const correctCount = scored.filter((attempt) => attempt.isCorrect).length;
      const completion = complete ? {
        ...summarizeChallengeScore(correctCount, scored.length),
        correctCount,
        totalCount: scored.length,
        completedAt: now
      } : {};
      const changes = { attempts: currentAttempts, ...completion };
      await db.guestChallengeQuiz.upsert({
        where: { id: quizId },
        create: {
          ...changes, id: quizId, guestSessionId: session.id, startedAt: now,
          syllabusItemId: sectionId, chapterChallengeVersionId: challenge.challengeVersionId
        },
        update: changes
      });
      if (!question) return { resultPath };
      const attempt = getPublicGuestAttempt(question, attempts.get(question.id)!);
      return { ...attempt, correct: attempt.isCorrect, attemptId: attempt.id, resultPath: complete ? resultPath : null };
    }

    if (!question) return { resultPath };
    const recorded = attempts.get(question.id);
    if (!recorded) return null;
    const attempt = getPublicGuestAttempt(question, recorded);
    return { ...attempt, correct: attempt.isCorrect, attemptId: attempt.id, resultPath };
  });
}
