import type { Prisma } from "@prisma/client";
import { consumeDiamondsByRule } from "@/lib/rewards";

export type PastExamAiReservation = {
  answer: string; answerSource: string; conversationId: string; purpose: string;
  questionId: string; userId: string; userPrompt: string;
  charge?: "initial" | "follow_up";
};

export async function reservePastExamAiConversation(tx: Prisma.TransactionClient, input: PastExamAiReservation) {
  await tx.aiConversation.create({ data: {
    id: input.conversationId, userId: input.userId, questionId: input.questionId,
    purpose: input.purpose, modelName: null, answerSource: input.answerSource,
    messages: [
      { role: "user", content: input.userPrompt },
      { role: "assistant", content: input.answer, source: input.answerSource }
    ]
  } });
  const { conversationId, questionId, userId } = input;
  if (input.charge === "initial") {
    await consumeDiamondsByRule(tx, {
      userId,
      ruleKey: "past_exam_ai_doubt",
      dedupeKey: `past_exam_ai_doubt:${userId}:${questionId}`,
      note: "历年真题：AI答疑",
      metadata: {
        conversationId,
        questionId,
        answerSource: input.answerSource === "question_cache" ? "question_cache" : "generated"
      }
    });
  } else if (input.charge === "follow_up") {
    await consumeDiamondsByRule(tx, {
      userId: input.userId,
      ruleKey: "past_exam_ai_follow_up",
      dedupeKey: `past_exam_ai_follow_up:${input.conversationId}`,
      note: "历年真题：提问",
      metadata: { conversationId: input.conversationId, questionId: input.questionId, promptLength: input.userPrompt.length }
    });
  }
}
