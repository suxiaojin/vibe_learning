import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeBuddyShareInput } from "../src/lib/buddy-share-cards";
import { weeklyMetrics, weeklyShareCard, weeklyShareRequest } from "../src/lib/weekly-share";
import type { WeeklySnapshot } from "../src/lib/weekly-reports";

const current = { attempts: 326, uniqueQuestions: 153, accuracy: 85, passed: 18, papers: 2, special: 33, ai: 12 };
const data: WeeklySnapshot = {
  version: 1, nickname: "private-name", number: 12, age: 87, previousSeconds: 100,
  activeDays: [true, true, false, true, true, true, true], seconds: [3600, 0, 0, 0, 0, 0, 27360],
  dailyAttempts: [50, 50, 0, 50, 50, 50, 76],
  current, previous: current, totalAttempts: 1000, milestone: null,
  review: { retried: 38, corrected: 32, sample: { questionId: "private-id", title: "private-topic", history: [] } },
  peers: { regionName: "private-location", active: 199, samePaper: 33, sameTopic: 99, following: 12 }
};
const now = new Date("2026-12-20T16:00:00Z");
const start = new Date("2026-12-14T00:00:00Z");
const input = { type: "weekly_report_card", week: "2026-12-14", fields: [3, 1] };

test("weekly poster and post agree on study time or fallback learning days", () => {
  assert.deepEqual(weeklyMetrics(data), [
    ["学习时长", "8 小时 36 分钟"], ["答题次数", "326 次"], ["成功闯关", "18 关"], ["重做答对", "32 道"]
  ]);
  assert.deepEqual(weeklyMetrics({ ...data, seconds: Array(7).fill(0) })[0], ["学习天数", "6 天"]);
  for (const [seconds, text] of [[5, "5 秒"], [65, "1 分钟"], [3600, "1 小时"]] as const) {
    assert.deepEqual(weeklyMetrics({ ...data, seconds: [seconds] })[0], ["学习时长", text]);
  }
});

test("weekly share requires an ended Monday-to-Sunday period and explicit valid fields", () => {
  assert.equal(weeklyShareRequest(input, new Date(+now - 1)), null);
  for (const week of ["2026-12-21", "2026-12-15", "2026-13-01", "2026-12-14T00:00:00Z"]) {
    assert.equal(weeklyShareRequest({ ...input, week }, now), null);
  }
  for (const fields of [undefined, null, "0,1", [true], ["2"], [1, 1], [1.5], [-1], [4], [0, 1, 2, 3, 4]]) {
    assert.equal(weeklyShareRequest({ ...input, fields }, now), null);
  }
  assert.deepEqual(weeklyShareRequest({ ...input, userId: "other", metrics: [["答题次数", "999 次"]], title: "伪造" }, now),
    { weekStart: start, fields: [3, 1] });
});

test("public and repost payloads contain only selected metrics and published artwork", () => {
  const poster = "/api/weekly-reports/media/" + "f".repeat(32);
  const config = { title: "向光而行", poster, draft: { title: "草稿" } };
  const card = weeklyShareCard(data, config, start, input.fields);
  const expected = {
    type: "weekly_report_card", week: input.week, title: config.title, poster,
    metrics: [["答题次数", "326 次"], ["重做答对", "32 道"]]
  };
  assert.deepEqual(card, expected);
  assert.deepEqual(normalizeBuddyShareInput({ ...card, nickname: data.nickname, review: data.review }), expected);
  assert.deepEqual(normalizeBuddyShareInput(weeklyShareCard(data, config, start, [])), { ...expected, metrics: [] });
  assert.equal(normalizeBuddyShareInput({ ...card, metrics: [["private", "private"]] }), null);
  assert.deepEqual(normalizeBuddyShareInput({ ...card, poster: "https://example.invalid/x.png" }),
    { ...expected, poster: "/weekly/morning.webp" });
});
