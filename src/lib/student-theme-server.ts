import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { classicTheme, defaultThemePlan, presetThemes, resolveStoredStudentThemeConfig, themePlanSchema, type ActiveStudentTheme, type StudentThemeDraft, type StudentThemeReleaseView } from "@/lib/student-theme";

export async function listStudentThemes() {
  const [records, history] = await Promise.all([
    prisma.studentTheme.findMany({ orderBy: { updatedAt: "desc" } }),
    prisma.studentThemeRelease.findMany({ orderBy: { startsAt: "desc" } })
  ]);
  const stored: StudentThemeDraft[] = records.flatMap((record) => {
    const config = resolveStoredStudentThemeConfig(record.config, record.id);
    const plan = themePlanSchema.safeParse(record.plan);
    return config.success ? [{ id: record.id, name: record.name, description: record.description, config: config.data, plan: plan.success ? plan.data : defaultThemePlan, updatedAt: record.updatedAt.toISOString() }] : [];
  });
  const themes = [classicTheme, ...presetThemes.map((preset) => stored.find((item) => item.id === preset.id) ?? preset),
    ...stored.filter((item) => !presetThemes.some((preset) => preset.id === item.id))];
  const releases: StudentThemeReleaseView[] = history.flatMap((record) => {
    const config = resolveStoredStudentThemeConfig(record.config, record.themeId);
    return config.success ? [{
      id: record.id, themeId: record.themeId, name: record.name, config: config.data,
      startsAt: record.startsAt.toISOString(), endsAt: record.endsAt?.toISOString() ?? null,
      cancelledAt: record.cancelledAt?.toISOString() ?? null, cancelledBy: record.cancelledBy, createdAt: record.createdAt.toISOString(), createdBy: record.createdBy
    }] : [];
  });
  return { themes, releases };
}

export const getActiveStudentTheme = cache(async (): Promise<ActiveStudentTheme | null> => {
  const now = new Date();
  try {
    const release = await prisma.studentThemeRelease.findFirst({
      where: { startsAt: { lte: now }, cancelledAt: null, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
      orderBy: [{ startsAt: "desc" }, { createdAt: "desc" }]
    });
    if (!release) return null;
    const config = resolveStoredStudentThemeConfig(release.config, release.themeId);
    if (!config.success) return null;
    return { id: release.themeId, releaseId: release.id, name: release.name, config: config.data };
  } catch (error) {
    console.error("Failed to load student theme, using classic appearance", error);
    return null;
  }
});
