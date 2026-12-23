import assert from "node:assert/strict";
import { test } from "node:test";
import { Prisma } from "@prisma/client";
import { reservePastExamAiConversation, type PastExamAiReservation } from "../src/lib/past-exam-ai-reservation";
import { InsufficientDiamondBalanceError } from "../src/lib/rewards";

const input: PastExamAiReservation = { userId: "user", questionId: "question", conversationId: "request", purpose: "past_exam_ai_follow_up_pending", userPrompt: "为什么", answer: "", answerSource: "pending", charge: "follow_up" };
const initial: PastExamAiReservation = { ...input, conversationId: "initial-request", purpose: "past_exam_ai_doubt_pending", charge: "initial" };

function fixture({ balance = 10, amount, enabled = true }: { balance?: number; amount?: number; enabled?: boolean } = {}) {
  let committed = { balance, conversations: [] as Array<{ id: string }>, ledger: [] as Array<Record<string, unknown>> };
  async function transaction(data = input) {
    const draft = structuredClone(committed);
    const tx = {
      aiConversation: { create: async ({ data: row }: { data: { id: string } }) => {
        if (draft.conversations.some(({ id }) => id === row.id)) {
          throw new Prisma.PrismaClientKnownRequestError("Duplicate conversation", { code: "P2002", clientVersion: "test" });
        }
        draft.conversations.push(row);
      } },
      diamondTransaction: {
        findUnique: async () => null,
        create: async ({ data: row }: { data: Record<string, unknown> }) => { draft.ledger.push(row); }
      },
      diamondRuleConfig: { findUnique: async ({ where: { key } }: { where: { key: string } }) => (
        amount === undefined && enabled ? null : { key, direction: "consume", amount: amount ?? 5, enabled, version: 3 }
      ) },
      diamondAccount: {
        upsert: async () => ({ id: "account", balance: draft.balance }),
        updateMany: async ({ where, data: d }: { where: { balance: { gte: number } }; data: { balance: { decrement: number } } }) => {
          if (draft.balance < where.balance.gte) return { count: 0 };
          draft.balance -= d.balance.decrement; return { count: 1 };
        },
        findUnique: async () => ({ balance: draft.balance }),
        findUniqueOrThrow: async () => ({ balance: draft.balance })
      }
    } as unknown as Prisma.TransactionClient;
    await reservePastExamAiConversation(tx, data);
    committed = draft;
  }
  return { transaction, state: () => committed };
}
test("enabled rule debits configured amount and records metadata with the conversation", async () => {
  const db = fixture({ amount: 4 }); await db.transaction();
  assert.equal(db.state().balance, 6); assert.equal(db.state().conversations.length, 1);
  const row = db.state().ledger[0]; assert.equal(row.amount, -4); assert.equal(row.balanceAfter, 6);
  assert.equal(row.note, "历年真题：提问"); assert.equal(row.dedupeKey, "past_exam_ai_follow_up:request");
  assert.deepEqual(row.metadata, { conversationId: "request", questionId: "question", promptLength: 3, diamondRuleKey: "past_exam_ai_follow_up", diamondRuleVersion: 3, configuredAmount: 4 });
});
test("insufficient balance rolls back the initial explanation reservation and ledger", async () => {
  const db = fixture({ balance: 4 }); await assert.rejects(db.transaction(initial), InsufficientDiamondBalanceError);
  assert.equal(db.state().balance, 4); assert.equal(db.state().conversations.length, 0); assert.equal(db.state().ledger.length, 0);
});
test("a disabled rule and an already requested explanation create no debit", async () => {
  const disabled = fixture({ enabled: false }); await disabled.transaction(initial);
  assert.equal(disabled.state().balance, 10); assert.equal(disabled.state().ledger.length, 0); assert.equal(disabled.state().conversations.length, 1);
  const retry = fixture(); await retry.transaction({ ...initial, charge: undefined });
  assert.equal(retry.state().balance, 10); assert.equal(retry.state().ledger.length, 0);
});

test("first generated or cached explanation debits five once with the same per-question key", async () => {
  const operations = [initial, { ...initial, answer: "讲解", answerSource: "question_cache", purpose: "past_exam_ai_doubt" }];
  for (const operation of operations) {
    const db = fixture();
    await db.transaction(operation);
    await assert.rejects(db.transaction(operation), { code: "P2002" });
    const { balance, ledger } = db.state();
    assert.equal(balance, 5);
    assert.equal(ledger.length, 1);
    assert.equal(ledger[0].dedupeKey, "past_exam_ai_doubt:user:question");
    assert.equal(ledger[0].note, "历年真题：AI答疑");
    assert.equal(ledger[0].amount, -5);
    assert.deepEqual(ledger[0].metadata, {
      conversationId: "initial-request", questionId: "question",
      answerSource: operation.answerSource === "question_cache" ? "question_cache" : "generated",
      diamondRuleKey: "past_exam_ai_doubt", diamondRuleVersion: 1, configuredAmount: 5
    });
  }
});
