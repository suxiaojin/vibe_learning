import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeWeeklyConfig } from "../src/lib/weekly-config";
import { issueNumber, monday, parseWeek, reportDays, weekKey, weekLabel } from "../src/lib/weekly-dates";
import { weeklyDocument } from "../src/lib/weekly-document";
import type { WeeklySnapshot } from "../src/lib/weekly-reports";
import { compare, weeklyView } from "../src/lib/weekly-view";

const start = new Date("2026-12-14");
const stats = { attempts:0, uniqueQuestions:0, accuracy:null, passed:0, papers:0, special:0, ai:0 };
const snapshot: WeeklySnapshot = {
  current:{...stats}, previous:{...stats}, activeDays:Array(7).fill(false), dailyAttempts:Array(7).fill(0),
  totalAttempts:0, milestone:null, review:{retried:0,corrected:0,sample:null},
  peers:{regionName:null,active:0,sameTopic:0,samePaper:0,following:0},
  nickname:"同学", age:7, number:1, version:1, seconds:Array(7).fill(0), previousSeconds:0
};

test("Shanghai week keys, first partial week, invalid inputs and year boundaries",()=>{
  assert.equal(weekKey(monday(new Date("2026-12-13T15:59:59Z"))),"2026-12-07");
  assert.equal(weekKey(monday(new Date("2026-12-13T16:00:00Z"))),"2026-12-14");
  assert.equal(issueNumber(start,new Date("2026-12-20T15:59:59Z")),1);
  assert.equal(reportDays(start,new Date("2026-12-20T15:59:59Z")),1);
  for(const s of ["2026-12-15","2026-02-30","2026-1-12","bad"]) assert.equal(parseWeek(s),null);
  assert.equal(weekLabel(new Date("2026-12-28")),"2026.12.28 — 2027.01.03");
});

test("empty reports never fabricate progress, peers or study minutes",async()=>{
  const view=weeklyView(start,normalizeWeeklyConfig({}),snapshot,null);
  assert.equal(view.timed,false);
  assert.equal(view.metrics[0][0],"学习天数");
  assert.equal(compare(92.1,83.8,"%",false),"较上周提升 8.3 个百分点");
  assert.equal(compare(null,82,"%",false),"暂无判分记录");
  const response=weeklyDocument(view);
  assert.match(response.headers.get("cache-control")!,/no-store/);
  const html=await response.text();
  assert.equal(html.match(/<section class="scene /g)?.length,6);
  assert.ok(html.includes("没有新的答题记录"));
  assert.ok(!html.includes("小苏") && !html.includes("模拟预览"));
});

test("the student document escapes untrusted profile, cohort and title fields and omits internal question ids",async()=>{
  const data={...snapshot,nickname:"<script>",seconds:[60,3600,0,0,0,0,0],peers:{...snapshot.peers,regionName:"</script><script>alert(1)</script>"},
    review:{retried:1,corrected:1,sample:{title:"<img src=x>",questionId:"private-question-key",
      history:[{at:"2026-12-15T00:00:00Z",correct:false},{at:"2026-12-16T00:00:00Z",correct:true}]}}};
  const v=weeklyView(start,normalizeWeeklyConfig({title:'" & 晨光'}),data,null);
  assert.equal(v.minutes,1);
  assert.equal(v.firstValue,1);
  const source=await weeklyDocument(v).text();
  assert.ok(!source.includes("private-question-key") && !source.includes("<script>") && !source.includes("<img src=x>"));
  assert.equal(JSON.parse(source.match(/id="weeklyData">(.+?)<\/script>/)![1]).nickname,v.nickname);
});
