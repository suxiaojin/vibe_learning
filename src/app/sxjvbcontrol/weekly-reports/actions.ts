"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  normalizeWeeklyConfig, readWeeklyDraft, weeklyAdminPath, weeklyImages, weeklyMediaPath, type WeeklyImage
} from "@/lib/weekly-config";
import { parseWeek } from "@/lib/weekly-dates";
import { WeeklyUploadError, weeklyUpload } from "./media";
import { publicationTime } from "./publication";

function refresh(key: string) {
  for (const path of [weeklyAdminPath, `${weeklyAdminPath}/${key}`, `/weekly-reports/${key}`, "/weekly-reports", "/me"]) {
    revalidatePath(path);
  }
}

const conflict = "本期已在其他页面更新。请保留当前输入，再打开最新版本。";

export async function saveWeeklyIssue(key: string, version: string | null, _error: string, form: FormData) {
  await requireAdmin();
  const weekStart = parseWeek(key);
  if (!weekStart) notFound();

  const current = await prisma.weeklyReportIssue.findUnique({ where: { weekStart } });
  if ((current?.updatedAt.toISOString() ?? null) !== version) return conflict;
  const mode = form.get("intent");
  const now = new Date();
  const keepDraft = mode === "draft" || mode === "preview";
  let publishedAt = current?.publishedAt ?? null;
  if (mode === "publish") {
    publishedAt = publicationTime(weekStart, now, null);
    if (!publishedAt) return "这一周还没有结束，请改为定时发布。";
  } else if (mode === "schedule") {
    if (publishedAt && publishedAt <= now) return "本期已经发布。如需重新定时，请先撤下。";
    publishedAt = publicationTime(weekStart, now, String(form.get("schedule") ?? ""));
    if (!publishedAt) return "请选择将来的北京时间，且不得早于本期结束后的周一零时。";
  } else if (!keepDraft) return "请选择保存方式。";

  const previous = readWeeklyDraft(current?.config);
  const fields = {
    title: String(form.get("title") ?? "").trim(),
    opening: String(form.get("opening") ?? "").trim(),
    closing: String(form.get("closing") ?? "").trim()
  };
  const clean = normalizeWeeklyConfig(fields);
  if (clean.title !== fields.title || clean.opening !== fields.opening || clean.closing !== fields.closing) {
    return "主题请填写 2 至 8 字，开场语和结束语各 1 至 28 字。请勿使用尖括号或控制字符。";
  }
  const musicMode = form.get("musicMode");
  if (musicMode !== "silent" && musicMode !== "custom" && musicMode !== "default") return "请选择背景音乐模式。";

  const values = { ...previous, ...fields, musicMode };
  if (previous.poster === previous.morning) values.poster = "";
  const uploads: Awaited<ReturnType<typeof weeklyUpload>>[] = [];
  try {
    for (const name of Object.keys(weeklyImages) as WeeklyImage[]) {
      const file = form.get(name);
      if (form.has(`reset-${name}`)) {
        values[name] = "";
      } else if (file instanceof File && file.size) {
        const image = await weeklyUpload(file, "image", weeklyImages[name]);
        uploads.push(image);
        values[name] = weeklyMediaPath + image.id;
      }
    }
    if (musicMode === "custom") {
      const file = form.get("music");
      if (file instanceof File && file.size) {
        const audio = await weeklyUpload(file, "audio", "背景音乐");
        uploads.push(audio);
        values.musicUrl = weeklyMediaPath + audio.id;
      }
      if (!values.musicUrl) return "选择自定义配乐后，请上传 MP3。";
    }
  } catch (error) {
    if (error instanceof WeeklyUploadError) return error.message;
    throw error;
  }

  const next = normalizeWeeklyConfig(values);
  const config = keepDraft && current?.publishedAt
    ? { ...normalizeWeeklyConfig(current.config), draft: next }
    : next;
  const saved = await prisma.$transaction(async tx => {
    // The automatic Monday issue and concurrent editors must never overwrite one another.
    const result = current
      ? await tx.weeklyReportIssue.updateMany({
          where: { id: current.id, updatedAt: current.updatedAt },
          data: { config, publishedAt }
        })
      : await tx.weeklyReportIssue.createMany({ data: [{ weekStart, config, publishedAt }], skipDuplicates: true });
    if (result.count && uploads.length) await tx.weeklyReportMedia.createMany({ data: uploads });
    return result.count;
  }, { timeout: 20000 });
  if (!saved) return conflict;

  refresh(key);
  if (mode === "preview") redirect(`${weeklyAdminPath}/preview/${key}`);
  redirect(`${weeklyAdminPath}/${key}?notice=${mode}`);
}

export async function withdrawWeeklyIssue(key: string, version: string) {
  await requireAdmin();
  const weekStart = parseWeek(key);
  if (!weekStart) notFound();
  const update = await prisma.weeklyReportIssue.updateMany({
    where: { weekStart, updatedAt: new Date(version), publishedAt: { not: null } },
    data: { publishedAt: null }
  });
  refresh(key);
  redirect(`${weeklyAdminPath}/${key}?${update.count ? "notice=withdrawn" : "error=conflict"}`);
}
