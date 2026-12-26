import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { beijingMinute, publicationTime } from "../src/app/sxjvbcontrol/weekly-reports/publication";
import { isWeeklyMp3, weeklyUpload, WeeklyUploadError } from "../src/app/sxjvbcontrol/weekly-reports/media";
import { normalizeWeeklyConfig, readWeeklyDraft, weeklyMediaPath } from "../src/lib/weekly-config";

test("draft previews stay separate from the live weekly configuration", () => {
  const img = weeklyMediaPath + "1".repeat(32);
  const config = { title: "好好学习", morning: img, draft: { title: "迎接明天", musicUrl: img, musicMode: "custom" } };
  const live = normalizeWeeklyConfig(config);
  assert.equal(live.title, "好好学习");
  assert.equal(live.poster, img);
  assert.equal(live.musicUrl, "");
  assert.equal(readWeeklyDraft(config).musicMode, "custom");
  assert.equal(readWeeklyDraft(config).title, "迎接明天");
  assert.equal("draft" in live, false);
});

test("weekly assets only accept bundled or generated same-origin paths", () => {
  const defaults = normalizeWeeklyConfig({});
  for (const candidate of ["data:image/svg+xml", "javascript:void(0)", "//example.org/page", "/api/admin", weeklyMediaPath + "../images"]) {
    assert.deepEqual(normalizeWeeklyConfig({
      title: "<a>", opening: "1".repeat(29), closing: "bad\nline", morning: candidate, poster: candidate, musicUrl: candidate, musicMode: "custom"
    }), defaults);
  }
  assert.equal(normalizeWeeklyConfig({ musicMode: "silent" }).musicMode, "silent");
});

test("publishing never exposes unfinished weeks, including New Year", () => {
  const week = new Date("2026-12-28T00:00:00Z");
  const release = new Date("2027-01-03T16:00:00Z");
  const before = new Date(+release - 1);
  assert.equal(beijingMinute(release), "2027-01-04T00:00");
  assert.equal(publicationTime(week, before, null), null);
  assert.equal(publicationTime(week, release, null), release);
  assert.equal(publicationTime(week, before, "2027-01-03T23:59"), null);
  assert.deepEqual(publicationTime(week, before, "2027-01-04T00:00"), release);
  assert.equal(publicationTime(week, release, "2027-01-04T00:00"), null);
  assert.equal(publicationTime(week, release, "2027-02-29T01:00"), null);
});

test("only decodable raster uploads are accepted as images and re-encoded to WebP", async () => {
  const svg = new File(["<svg xmlns='http://www.w3.org/2000/svg' width='3' height='3'/>"], "fake.png", { type: "image/png" });
  await assert.rejects(weeklyUpload(svg, "image", "测试"), WeeklyUploadError);
  const png = await sharp({ create: { width: 3, height: 3, channels: 3, background: "yellow" } }).png().toBuffer();
  const file = await weeklyUpload(new File([new Uint8Array(png)], "test.png"), "image", "测试");
  assert.equal(file.contentType, "image/webp");
  assert.equal((await sharp(file.body).metadata()).format, "webp");
  assert.match(file.id, /^[a-f0-9]{32}$/);
});

test("MP3 upload requires consecutive complete frames and respects the size limit", async () => {
  const frame = Buffer.alloc(417);
  frame.set([0xff, 0xfb, 0x90, 0]);
  const mp3 = Buffer.concat([frame, frame, frame]);
  assert.equal(isWeeklyMp3(mp3), true);
  assert.equal(isWeeklyMp3(mp3.subarray(0, -1)), false);
  assert.equal(isWeeklyMp3(Buffer.from("ID3")), false);
  await assert.rejects(weeklyUpload(new File(["<html>"], "fake.mp3"), "audio", "测试"), WeeklyUploadError);
  await assert.rejects(weeklyUpload(new File([new Uint8Array(8 * 1024 * 1024 + 1)], "big.mp3"), "audio", "测试"), WeeklyUploadError);
});
