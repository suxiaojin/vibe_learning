import assert from "node:assert/strict";
import { test } from "node:test";
import { isStudyPath, splitStudyPulse, studySecondsSince, STUDY_IDLE_MS, STUDY_MAX_SECONDS } from "../src/lib/study-activity";

test("activity is limited to authenticated learning paths", () => {
  for (const path of [
    "/learn/section1", "/learn/section1/guide", "/learn/section1/result",
    "/course-center/english-past-exams/paper1", "/course-center/math-past-exams/paper1",
    "/mock-tests/special/quiz1", "/mock-tests/special/past/paper1",
    "/study-buddy/project1", "/study-buddy/materials/book1"
  ]) assert.equal(isStudyPath(path), true, path);
  for (const path of [
    "/", "/me", "/learn", "/learn/stages", "/learn/guest", "/learn/guest/test", "/learn/guest/test/result",
    "/learn/guest/guide", "/learn/id?preview=x", "/course-center", "/course-center/math-past-exams",
    "/study-buddy", "/study-buddy/materials", "/past-exams/guest/paper", "/mock-tests/special", "/mock-tests/special/past",
    "/sxjvbcontrol/ai-study-projects/book1/preview", "/mock-tests/special/paper/extra", "/api/learning/activity"
  ]) assert.equal(isStudyPath(path), false, path);
});

test("activity drops partial seconds and limits idle time, clock regressions and long sleeps", () => {
  assert.equal(studySecondsSince(0, 0, 999), 0);
  assert.equal(studySecondsSince(0, 0, 25_250), 25);
  assert.equal(studySecondsSince(25_000, 32_000, 50_350), 25);
  assert.equal(studySecondsSince(75_000, 0, 100_000), 15);
  assert.equal(studySecondsSince(STUDY_IDLE_MS, 0, 500_000), 0);
  assert.equal(studySecondsSince(40_000, 40_000, 30_000), 0);
  assert.equal(studySecondsSince(0, 0, 3_600_000), STUDY_MAX_SECONDS);
});

test("local midnight splits one receipt into adjacent Shanghai dates without losing seconds", () => {
  const first = new Date("2026-12-20T15:59:54.001Z");
  const next = new Date("2026-12-20T16:00:04.750Z");
  const midnight = new Date("2026-12-20T16:00:00Z");
  const sunday = new Date("2026-12-20T00:00:00Z");
  const monday = new Date("2026-12-21T00:00:00Z");
  assert.deepEqual(splitStudyPulse(0, first), [
    { date: sunday, until: new Date("2026-12-20T15:59:54Z"), seconds: 0 }
  ]);
  assert.deepEqual(splitStudyPulse(10, next), [
    { date: sunday, until: midnight, seconds: 6 },
    { date: monday, until: new Date("2026-12-20T16:00:04Z"), seconds: 4 }
  ]);
  assert.deepEqual(splitStudyPulse(10, midnight), [
    { date: sunday, until: midnight, seconds: 10 },
    { date: monday, until: midnight, seconds: 0 }
  ]);
  assert.deepEqual(splitStudyPulse(25, new Date("2026-12-31T16:00:25Z")), [
    { date: new Date("2027-01-01T00:00:00Z"), until: new Date("2026-12-31T16:00:25Z"), seconds: 25 }
  ]);
});

test("invalid or oversized heartbeats are rejected", () => {
  for (const seconds of [-1, 0.5, STUDY_MAX_SECONDS + 1, NaN, Infinity]) {
    assert.throws(() => splitStudyPulse(seconds, new Date()), RangeError);
  }
});
