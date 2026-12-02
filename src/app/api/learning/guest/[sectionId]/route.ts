import { z } from "zod";
import { apiError, apiOk } from "@/lib/api-response";
import {
  getGuestAttempts, getGuestChallenge, getPublicGuestAttempt, getPublicGuestQuestion, saveGuestChallenge
} from "@/lib/guest-learning";

type Context = { params: Promise<{ sectionId: string }> };
const quizIdInput = z.string().uuid();
const submissionInput = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("check"),
    sessionId: quizIdInput,
    questionId: z.string().min(1).max(80),
    answer: z.array(z.string().max(10_000)).min(1).max(30)
  }),
  z.object({ action: z.literal("finish"), sessionId: quizIdInput })
]);

export async function GET(request: Request, { params }: Context) {
  const query = new URL(request.url).searchParams;
  const index = Number(query.get("index") || 0);
  const quizId = quizIdInput.safeParse(query.get("sessionId"));
  if (!quizId.success || !Number.isSafeInteger(index) || index < 0) return invalidInput();

  const { sectionId } = await params;
  const access = await getGuestChallenge(sectionId);
  const question = access?.challenge.questions[index];
  if (!access || !question) return unavailable();
  const attempt = access.draft?.id === quizId.data
    ? getGuestAttempts(access.draft).find((item) => item.questionId === question.id) : null;
  return apiOk({
    total: access.challenge.questions.length,
    question: getPublicGuestQuestion(question),
    attempt: attempt && getPublicGuestAttempt(question, attempt)
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request, { params }: Context) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return apiError("请从本站提交答案。", 403, "GUEST_CROSS_SITE");
  }
  const input = submissionInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return invalidInput();
  const body = input.data;
  const answer = body.action === "check" ? body.answer.map((item) => item.trim()).filter(Boolean) : [];
  if (body.action === "check" && !answer.length) return invalidInput();

  const { sectionId } = await params;
  const access = await getGuestChallenge(sectionId);
  if (!access) return unavailable();
  const result = await saveGuestChallenge(
    access, body.sessionId, body.action === "check" ? { questionId: body.questionId, answer } : null
  );
  return result ? apiOk(result) : unavailable();
}

function invalidInput() {
  return apiError("闯关请求格式不正确。", 400, "INVALID_GUEST_CHALLENGE");
}

function unavailable() {
  return apiError("关卡暂不可用，请返回地图后重试。", 404, "GUEST_CHALLENGE_UNAVAILABLE");
}
