"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUploadedStudentThemeAssetIds, parseThemeScheduleTime, presetThemes, themeConfigSchema, themePlanSchema, type StudentThemeAssetKind } from "@/lib/student-theme";

type ThemeResult = { ok: boolean; message: string; id?: string };
const draftSchema = z.object({
  id: z.string().max(80),
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(200),
  config: themeConfigSchema,
  plan: themePlanSchema
});

class ThemeActionError extends Error {}

export async function saveStudentTheme(input: unknown, publish = false): Promise<ThemeResult> {
  const admin = await requireAdmin();
  const draft = draftSchema.safeParse(input);
  if (!draft.success) return { ok: false, message: "请填写有效的主题名称、颜色、文案和生效时间。" };
  const { name, description, config, plan } = draft.data;
  const id = draft.data.id || randomUUID();
  const request = publish === true ? plan : null;
  if (id === "classic") return { ok: false, message: "经典默认主题跟随系统原有设置，请复制后编辑。" };
  try {
    await prisma.$transaction(async (tx) => {
      // Serialize scheduling, switching and cancellation to avoid overlapping releases.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(83421376)::text`;
      const current = await tx.studentTheme.findUnique({ where: { id }, select: { id: true } });
      if (draft.data.id && !current && !presetThemes.some((theme) => theme.id === id)) throw new ThemeActionError("主题已不存在，请刷新后重试。");
      const assetIds = getUploadedStudentThemeAssetIds(config);
      if (assetIds.length && await tx.studentThemeAsset.count({ where: { id: { in: assetIds } } }) !== assetIds.length) {
        throw new ThemeActionError("主题素材已不存在，请重新上传。");
      }

      if (request) {
        const now = new Date();
        const startsAt = request.mode === "now" ? now : parseThemeScheduleTime(request.startsAt);
        const endsAt = request.endsAt ? parseThemeScheduleTime(request.endsAt) : null;
        if (!startsAt || (request.mode === "scheduled" && startsAt <= now)) throw new ThemeActionError("定时启用的开始时间必须晚于当前时间。");
        if ((request.endsAt && !endsAt) || (endsAt && endsAt <= startsAt)) throw new ThemeActionError("结束时间必须晚于开始时间。");
        if (request.mode === "now") {
          await tx.studentThemeRelease.updateMany({
            where: { cancelledAt: null, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
            data: { cancelledAt: now, cancelledBy: admin.username }
          });
        }
        const conflict = await tx.studentThemeRelease.findFirst({
          where: {
            cancelledAt: null,
            ...(endsAt ? { startsAt: { lt: endsAt } } : {}),
            OR: [{ endsAt: null }, { endsAt: { gt: startsAt } }]
          },
          select: { name: true }
        });
        if (conflict) throw new ThemeActionError(`与“${conflict.name}”的生效时间重叠，请调整时间或取消原安排。`);
        await tx.studentThemeRelease.create({ data: { themeId: id, name, config, startsAt, endsAt, createdBy: admin.username } });
      }
      await tx.studentTheme.upsert({ where: { id }, create: { id, name, description, config, plan }, update: { name, description, config, plan } });
    });
    revalidatePath("/sxjvbcontrol/settings");
    if (request) revalidatePath("/", "layout");
    return { ok: true, id, message: request ? (request.mode === "now" ? "主题已启用。" : "主题已预约，到时间自动启用。") : "主题草稿已保存。" };
  } catch (error) {
    if (error instanceof ThemeActionError) return { ok: false, message: error.message };
    console.error("Failed to save student theme", error);
    return { ok: false, message: "保存失败，请稍后重试。" };
  }
}

export async function cancelStudentThemeRelease(id: string): Promise<ThemeResult> {
  const admin = await requireAdmin();
  if (!id || id.length > 100) return { ok: false, message: "主题安排无效。" };
  try {
    const changed = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(83421376)::text`;
      const now = new Date();
      return tx.studentThemeRelease.updateMany({
        where: { id, cancelledAt: null, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        data: { cancelledAt: now, cancelledBy: admin.username }
      });
    });
    if (!changed.count) return { ok: false, message: "该安排已结束或取消，请刷新页面。" };
    revalidatePath("/sxjvbcontrol/settings");
    revalidatePath("/", "layout");
    return { ok: true, message: "已取消主题安排。若无其他生效主题，将恢复经典默认。" };
  } catch (error) {
    console.error("Failed to cancel theme release", error);
    return { ok: false, message: "取消失败，请稍后重试。" };
  }
}

export async function uploadStudentThemeAsset(formData: FormData, kind: StudentThemeAssetKind): Promise<ThemeResult> {
  await requireAdmin();
  if (!["background", "login", "nav-icon"].includes(kind)) return { ok: false, message: "无效的主题素材类型。" };
  const isIcon = kind === "nav-icon";
  const maxBytes = isIcon ? 512 * 1024 : 5 * 1024 * 1024;
  const label = kind === "login" ? "登录页图片" : isIcon ? "导航图标" : "背景素材";
  const file = formData.get("image");
  if (!(file instanceof File) || !file.size || file.size > maxBytes) {
    return { ok: false, message: `请选择不超过 ${isIcon ? "512KB" : "5MB"} 的${label}。` };
  }
  try {
    const source = Buffer.from(await file.arrayBuffer());
    const pipeline = sharp(source, { failOn: "error", limitInputPixels: 20_000_000 });
    const meta = await pipeline.metadata();
    const formats = isIcon ? ["png", "webp"] : ["jpeg", "png", "webp"];
    if (!meta.format || !formats.includes(meta.format)) return { ok: false, message: isIcon ? "图标仅支持 PNG、WebP 图片。" : "仅支持 JPG、PNG、WebP 图片。" };
    const normalized = pipeline.rotate();
    if (isIcon) {
      normalized.resize(128, 128, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } });
    } else {
      normalized.resize({ width: kind === "login" ? 1600 : 1920, height: kind === "login" ? 2000 : 1080, fit: "inside", withoutEnlargement: true });
    }
    const image = await normalized.webp({ quality: isIcon ? 90 : 82 }).toBuffer();
    if (image.length > 1024 * 1024) return { ok: false, message: "处理后的图片仍超过 1MB，请压缩后重试。" };
    const id = randomUUID();
    await prisma.studentThemeAsset.create({ data: { id, image } });
    return { ok: true, id, message: `${label}已上传，请保存主题配置。` };
  } catch (error) {
    console.error("Failed to upload theme asset", error);
    return { ok: false, message: "图片无法读取或保存失败。" };
  }
}
