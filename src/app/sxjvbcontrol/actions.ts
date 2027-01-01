"use server";

import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { extname } from "node:path";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ContentStatus, Difficulty, QuestionType, RegionStatus, ShareCopyContext, SyllabusRequirement } from "@prisma/client";
import type { Prisma } from "@prisma/client";
import {
  aiModuleDefinitions,
  deleteCustomAiServer,
  saveAiModuleRoutes,
  saveCustomAiServer,
  type AiModuleKey
} from "@/lib/ai-server-settings";
import { requireAdmin } from "@/lib/auth";
import { normalizeAdminModuleHref } from "@/lib/admin-modules";
import { formatBuddyError } from "@/lib/buddies";
import { setBuddyPostPinned } from "@/lib/buddy-posts";
import { setBuddyPostMuted } from "@/lib/buddy-post-extras";
import { deleteStudentAccountByAdmin, StudentDeletionError } from "@/lib/admin-student-deletion";
import { getDiamondRuleDefinition, maxDiamondRuleAmount } from "@/lib/diamond-rules";
import { isHenanThreeYearEnglish } from "@/lib/henan-english-past-exams";
import { henanMathPastExamHref, isHenanThreeYearMath } from "@/lib/henan-math-past-exams";
import { createNotificationEvent } from "@/lib/notification-dispatch";
import { prisma } from "@/lib/prisma";
import { projectDiamondPriceSchema } from "@/lib/project-diamond-price";
import { buildQuestionBankKnowledgeCopyMapping, preserveQuestionBankKnowledgeLinks } from "@/lib/question-bank-copy";
import { revalidatePastExamLists } from "@/lib/past-exam-new-badge";
import { pastExamOrderBy } from "@/lib/question-bank-paper-order";
import type { QuestionBankOwnerType } from "@/lib/question-bank-catalog";
import { deleteAiStudyObject } from "@/lib/ai-study-storage";
import { getBeijingDate } from "@/lib/rewards";
import { storeCourseCenterMajorIcon, storeStudentNavIcon, StudentNavIconUploadError } from "@/lib/student-nav-icon-storage";
import { studentNavIconSlots, type StudentNavIconKey } from "@/lib/student-nav-icons";
import {
  isQuestionBankChoiceQuestionType,
  isQuestionBankEditableQuestionType,
  isQuestionBankRichAnswerQuestionType,
  parseQuestionBankQuestionTypeConfig,
  type QuestionBankEditableQuestionType
} from "@/lib/question-bank-types";
import { isShareCopyContext } from "@/lib/share-copy";
import { normalizeStudyBuddyHeroEffect } from "@/lib/study-buddy-title-effects";
import { isStudentLearningFontFamily, isStudentLearningFontSize } from "@/lib/student-learning-typography";
import { getSystemSettings, systemSettingsDefaults, systemSettingsId } from "@/lib/system-settings";

type QuestionOption = {
  key: string;
  text: string;
};

const optionKeys = ["A", "B", "C", "D"] as const;
const alphabetOptionKeys = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const loginHeroUploadDir = "uploads/system-settings";
const maxLoginHeroImageSize = 5 * 1024 * 1024;
const maxBrowserTabIconSize = 512 * 1024;
const maxStudyBuddyHeroImageSize = 5 * 1024 * 1024;
const maxDiamondRechargeQrCodeSize = 2 * 1024 * 1024;
const maxProfileHomepageBackgroundImageSize = 2 * 1024 * 1024;
const imageMimeExtensions: Record<string, string> = {
  "image/gif": ".gif",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp"
};

function getStatus(formData: FormData) {
  return String(formData.get("status") || "draft") as ContentStatus;
}

function getShareCopyContext(formData: FormData) {
  const context = String(formData.get("context") || "");
  if (!isShareCopyContext(context)) {
    throw new Error("Invalid share copy context");
  }
  return context as ShareCopyContext;
}

function shareCopySettingsPath(context?: ShareCopyContext) {
  const query = new URLSearchParams({ tab: "share-copy" });
  if (context) {
    query.set("context", context);
  }
  query.set("notice", "share-copy-saved");
  return `/sxjvbcontrol/settings?${query.toString()}`;
}

function diamondRuleSettingsPath(kind: "notice" | "error", value: string) {
  const query = new URLSearchParams({ tab: "diamonds", [kind]: value });
  return `/sxjvbcontrol/settings?${query.toString()}`;
}

function adminConfigurationSettingsPath(kind: "notice" | "error", value: string) {
  const query = new URLSearchParams({ tab: "admin", [kind]: value });
  return `/sxjvbcontrol/settings?${query.toString()}`;
}

function aiServerConfigurationSettingsPath(kind: "notice" | "error", value: string) {
  const query = new URLSearchParams({ [kind]: value });
  return `/sxjvbcontrol/prompt-settings/ai-server?${query.toString()}`;
}

function getSyllabusRequirement(formData: FormData) {
  const value = String(formData.get("requirement") || "");
  return value ? (value as SyllabusRequirement) : null;
}

function getRegionStatus(formData: FormData) {
  return String(formData.get("status") || "active") as RegionStatus;
}

function getRegionIds(formData: FormData) {
  return formData
    .getAll("regionIds")
    .map((item) => String(item).trim())
    .filter(Boolean);
}

async function nextRegionSortOrder() {
  const latest = await prisma.region.findFirst({
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true }
  });
  return (latest?.sortOrder ?? 0) + 1;
}

async function nextPublicSubjectSortOrder() {
  const latest = await prisma.publicSubject.findFirst({
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true }
  });
  return (latest?.sortOrder ?? 0) + 1;
}

async function nextMajorSortOrder() {
  const latest = await prisma.major.findFirst({
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true }
  });
  return (latest?.sortOrder ?? 0) + 1;
}

async function nextAdminModuleSortOrder() {
  const latest = await prisma.adminModule.findFirst({
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true }
  });
  return (latest?.sortOrder ?? 0) + 1;
}

async function nextQuestionBankOwnerSortOrder() {
  const [latestSubject, latestMajor] = await Promise.all([
    prisma.publicSubject.findFirst({
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true }
    }),
    prisma.major.findFirst({
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true }
    })
  ]);
  return Math.max(latestSubject?.sortOrder ?? 0, latestMajor?.sortOrder ?? 0) + 1;
}

async function nextMajorCourseSortOrder(regionId: string, majorId: string) {
  const latest = await prisma.learningCourse.findFirst({
    where: { regionId, majorId, courseType: "major" },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true }
  });
  return (latest?.sortOrder ?? 0) + 1;
}

async function nextPublicSubjectCourseSortOrder(regionId: string, publicSubjectId: string) {
  const latest = await prisma.learningCourse.findFirst({
    where: { regionId, publicSubjectId, courseType: "public_subject" },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true }
  });
  return (latest?.sortOrder ?? 0) + 1;
}

async function nextSyllabusItemSortOrder(courseId: string, parentId: string | null) {
  const latest = await prisma.syllabusItem.findFirst({
    where: { courseId, parentId, checkpointScope: null },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true }
  });
  return (latest?.sortOrder ?? 0) + 1;
}

async function nextSyllabusItemCode(courseId: string, parentId: string | null) {
  const [parent, siblings] = await Promise.all([
    parentId
      ? prisma.syllabusItem.findFirstOrThrow({
          where: { id: parentId, courseId, checkpointScope: null },
          select: { code: true }
        })
      : Promise.resolve(null),
    prisma.syllabusItem.findMany({
      where: { courseId, parentId, checkpointScope: null },
      select: { code: true, sortOrder: true }
    })
  ]);
  const maxIndex = siblings.reduce((max, item) => {
    const lastSegment = item.code?.split(".").at(-1);
    const value = Number(lastSegment || item.sortOrder || 0);
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, 0);
  const nextIndex = maxIndex + 1;
  return parent?.code ? `${parent.code}.${nextIndex}` : String(nextIndex);
}

async function nextCourseChapterSortOrder(courseId: string) {
  const latest = await prisma.chapter.findFirst({
    where: { courseId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true }
  });
  return (latest?.sortOrder ?? 0) + 1;
}

async function nextKnowledgePointSortOrder(chapterId: string, syllabusItemId?: string | null) {
  const latest = await prisma.knowledgePoint.findFirst({
    where: syllabusItemId ? { syllabusItemId } : { chapterId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true }
  });
  return (latest?.sortOrder ?? 0) + 1;
}

async function nextExamPaperQuestionSortOrder(paperId: string) {
  const latest = await prisma.examPaperQuestion.findFirst({
    where: { paperId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true }
  });
  return (latest?.sortOrder ?? 0) + 1;
}

async function deleteMajorWithContent(majorId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.learningCourse.deleteMany({
      where: {
        majorId,
        courseType: "major"
      }
    });
    await tx.major.delete({
      where: { id: majorId }
    });
  });
}

function buildRegionName(province: string, studySystem: string) {
  return `${province}${studySystem}`.trim();
}

function buildModuleKey(label: string) {
  const base = label.trim().toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-").replace(/^-+|-+$/g, "");
  return `${base || "module"}-${Date.now().toString(36)}`;
}

function getAdminStudentsReturnTo(formData: FormData) {
  const returnTo = String(formData.get("returnTo") || "/sxjvbcontrol/students");
  return returnTo.startsWith("/sxjvbcontrol/students") ? returnTo : "/sxjvbcontrol/students";
}

function appendAdminStudentsMessage(path: string, key: "notice" | "error", message: string) {
  const [base, query = ""] = path.split("?");
  const params = new URLSearchParams(query);
  params.set(key, message);
  return `${base}?${params.toString()}`;
}

function getRequiredSettingText(formData: FormData, key: keyof typeof systemSettingsDefaults) {
  const value = String(formData.get(key) || "").trim();
  return value || String(systemSettingsDefaults[key]);
}

function getStudyBuddyHeroEffect(formData: FormData) {
  const value = String(formData.get("studyBuddyHeroEffect") || "").trim();
  return normalizeStudyBuddyHeroEffect(value);
}

function getStudyBuddyHeroTypeSpeedMs(formData: FormData) {
  const value = Number(formData.get("studyBuddyHeroTypeSpeedMs"));
  if (!Number.isFinite(value)) {
    return systemSettingsDefaults.studyBuddyHeroTypeSpeedMs;
  }
  return Math.min(300, Math.max(40, Math.round(value)));
}

async function saveLoginHeroImage(file: File) {
  if (!imageMimeExtensions[file.type]) {
    redirect("/sxjvbcontrol/settings?error=invalid-image-type");
  }

  if (file.size > maxLoginHeroImageSize) {
    redirect("/sxjvbcontrol/settings?error=image-too-large");
  }

  const extension = imageMimeExtensions[file.type] || extname(file.name).toLowerCase() || ".png";
  const fileName = `login-hero-${Date.now()}-${randomUUID().slice(0, 8)}${extension}`;
  const publicDir = `${process.cwd()}/public/${loginHeroUploadDir}`;
  await mkdir(publicDir, { recursive: true });
  await writeFile(`${publicDir}/${fileName}`, Buffer.from(await file.arrayBuffer()));
  return `/${loginHeroUploadDir}/${fileName}`;
}

async function saveStudyBuddyHeroImage(file: File) {
  if (file.type !== "image/webp") {
    redirect("/sxjvbcontrol/settings?tab=study-buddy&error=invalid-study-buddy-hero-image-type");
  }

  if (file.size > maxStudyBuddyHeroImageSize) {
    redirect("/sxjvbcontrol/settings?tab=study-buddy&error=study-buddy-hero-image-too-large");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  return `data:image/webp;base64,${buffer.toString("base64")}`;
}

async function saveDiamondRechargeQrCode(file: File) {
  const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  if (!allowedTypes.has(file.type)) {
    redirect(adminConfigurationSettingsPath("error", "invalid-diamond-recharge-qr-type"));
  }

  if (file.size > maxDiamondRechargeQrCodeSize) {
    redirect(adminConfigurationSettingsPath("error", "diamond-recharge-qr-too-large"));
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  return `data:${file.type};base64,${buffer.toString("base64")}`;
}

async function saveProfileHomepageBackgroundImage(file: File) {
  const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  if (!allowedTypes.has(file.type)) {
    redirect(adminConfigurationSettingsPath("error", "invalid-profile-homepage-background-type"));
  }

  if (file.size > maxProfileHomepageBackgroundImageSize) {
    redirect(adminConfigurationSettingsPath("error", "profile-homepage-background-too-large"));
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  return `data:${file.type};base64,${buffer.toString("base64")}`;
}

async function saveBrowserTabIcon(file: File) {
  if (file.size > maxBrowserTabIconSize) {
    redirect(adminConfigurationSettingsPath("error", "browser-tab-icon-too-large"));
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const isPng = buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isIco = buffer.length >= 6 && buffer[0] === 0 && buffer[1] === 0 && buffer[2] === 1 && buffer[3] === 0;

  if (!isPng && !isIco) {
    redirect(adminConfigurationSettingsPath("error", "invalid-browser-tab-icon-type"));
  }

  const contentType = isPng ? "image/png" : "image/x-icon";
  return `data:${contentType};base64,${buffer.toString("base64")}`;
}

async function updateSystemSettingsPatch(data: Partial<typeof systemSettingsDefaults>) {
  await prisma.systemSetting.upsert({
    where: { id: systemSettingsId },
    update: data,
    create: {
      ...systemSettingsDefaults,
      ...data,
      id: systemSettingsId
    }
  });
}

export async function updateStudentLearningTypographySettings(formData: FormData) {
  await requireAdmin();
  const fontFamily = String(formData.get("studentLearningFontFamily") || "");
  const fontSize = String(formData.get("studentLearningFontSize") || "");

  if (!isStudentLearningFontFamily(fontFamily) || !isStudentLearningFontSize(fontSize)) {
    redirect(adminConfigurationSettingsPath("error", "invalid-student-learning-typography"));
  }

  await updateSystemSettingsPatch({
    studentLearningFontFamily: fontFamily,
    studentLearningFontSize: fontSize
  });
  revalidatePath("/sxjvbcontrol/settings");
  revalidatePath("/", "layout");
  redirect(adminConfigurationSettingsPath("notice", "student-learning-typography-saved"));
}

async function getCurrentStudyBuddyHeroImageUrl() {
  const settings = await prisma.systemSetting.findUnique({
    where: { id: systemSettingsId },
    select: { studyBuddyHeroImageUrl: true }
  });

  return settings?.studyBuddyHeroImageUrl || systemSettingsDefaults.studyBuddyHeroImageUrl;
}

function getQuestionType(formData: FormData) {
  return String(formData.get("type") || "single_choice") as QuestionType;
}

function buildQuestionOptions(formData: FormData): QuestionOption[] {
  return optionKeys
    .map((key) => ({
      key,
      text: String(formData.get(`option${key}`) || "").trim()
    }))
    .filter((option) => option.text.length > 0);
}

function buildQuestionAnswer(formData: FormData, type: QuestionType) {
  const selected = formData
    .getAll("answer")
    .map((item) => String(item).trim())
    .filter(Boolean);

  if (selected.length === 0) {
    return ["A"];
  }

  return type === "multiple_choice" ? selected.sort() : [selected[0]];
}

export async function createRegion(formData: FormData) {
  await requireAdmin();
  const province = String(formData.get("province") || "").trim();
  const studySystem = String(formData.get("studySystem") || "").trim();
  await prisma.region.create({
    data: {
      name: buildRegionName(province, studySystem),
      province,
      studySystem,
      description: String(formData.get("description") || "").trim() || null,
      sortOrder: await nextRegionSortOrder(),
      status: getRegionStatus(formData)
    }
  });
  revalidatePath("/sxjvbcontrol/regions");
  redirect("/sxjvbcontrol/regions");
}

export async function updateRegion(formData: FormData) {
  await requireAdmin();
  const province = String(formData.get("province") || "").trim();
  const studySystem = String(formData.get("studySystem") || "").trim();
  await prisma.region.update({
    where: { id: String(formData.get("id")) },
    data: {
      name: buildRegionName(province, studySystem),
      province,
      studySystem,
      description: String(formData.get("description") || "").trim() || null,
      status: getRegionStatus(formData)
    }
  });
  revalidatePath("/sxjvbcontrol/regions");
  redirect("/sxjvbcontrol/regions");
}

export async function toggleRegionStatus(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const region = await prisma.region.findUniqueOrThrow({
    where: { id },
    select: { status: true }
  });
  await prisma.region.update({
    where: { id },
    data: { status: region.status === "active" ? "inactive" : "active" }
  });
  revalidatePath("/sxjvbcontrol/regions");
}

export async function createAdminModule(formData: FormData) {
  await requireAdmin();
  const label = String(formData.get("label") || "").trim();
  const sortOrderValue = String(formData.get("sortOrder") || "").trim();
  await prisma.adminModule.create({
    data: {
      key: buildModuleKey(label),
      label,
      href: normalizeAdminModuleHref(String(formData.get("href") || "").trim() || "/sxjvbcontrol/regions"),
      icon: String(formData.get("icon") || "settings").trim(),
      status: getStatus(formData),
      sortOrder: sortOrderValue ? Number(sortOrderValue) : await nextAdminModuleSortOrder()
    }
  });
  revalidatePath("/sxjvbcontrol/module-config");
  revalidatePath("/sxjvbcontrol", "layout");
}

export async function updateAdminModule(formData: FormData) {
  await requireAdmin();
  await prisma.adminModule.update({
    where: { id: String(formData.get("id") || "") },
    data: {
      label: String(formData.get("label") || "").trim(),
      href: normalizeAdminModuleHref(String(formData.get("href") || "").trim() || "/sxjvbcontrol/regions"),
      icon: String(formData.get("icon") || "settings").trim(),
      status: getStatus(formData),
      sortOrder: Number(formData.get("sortOrder") || 0)
    }
  });
  revalidatePath("/sxjvbcontrol/module-config");
  revalidatePath("/sxjvbcontrol", "layout");
}

export async function updateSystemSettings(formData: FormData) {
  await requireAdmin();
  let loginHeroImageUrl = getRequiredSettingText(formData, "loginHeroImageUrl");
  const loginHeroImageFile = formData.get("loginHeroImageFile");

  if (loginHeroImageFile instanceof File && loginHeroImageFile.size > 0) {
    loginHeroImageUrl = await saveLoginHeroImage(loginHeroImageFile);
  }

  const data = {
    loginHeroImageUrl,
    loginMarketingIcon: getRequiredSettingText(formData, "loginMarketingIcon"),
    loginMarketingTitle: getRequiredSettingText(formData, "loginMarketingTitle"),
    loginMarketingDescription: getRequiredSettingText(formData, "loginMarketingDescription"),
    loginWelcomeTitle: getRequiredSettingText(formData, "loginWelcomeTitle"),
    customerServiceEmail: getRequiredSettingText(formData, "customerServiceEmail")
  };

  await updateSystemSettingsPatch(data);

  revalidatePath("/sxjvbcontrol/settings");
  revalidatePath("/login");
  revalidatePath("/register");
  revalidatePath("/user-agreement");
  revalidatePath("/privacy-policy");
  revalidatePath("/platform-agreement");
  revalidatePath("/help");
  revalidatePath("/forgot-password");
  revalidatePath("/study-buddy");
  if (formData.get("returnTab") === "agreements") {
    redirect("/sxjvbcontrol/settings?tab=agreements&notice=saved");
  }
  redirect("/sxjvbcontrol/settings?notice=saved");
}

export async function updateAdminPassword(formData: FormData) {
  const operator = await requireAdmin();
  const currentPassword = String(formData.get("currentPassword") || "");
  const newPassword = String(formData.get("newPassword") || "");
  const confirmPassword = String(formData.get("confirmPassword") || "");

  if (!currentPassword || !newPassword || !confirmPassword) {
    redirect(adminConfigurationSettingsPath("error", "admin-password-required"));
  }
  if (newPassword.length < 8) {
    redirect(adminConfigurationSettingsPath("error", "admin-password-too-short"));
  }
  if (Buffer.byteLength(newPassword, "utf8") > 72) {
    redirect(adminConfigurationSettingsPath("error", "admin-password-too-long"));
  }
  if (newPassword !== confirmPassword) {
    redirect(adminConfigurationSettingsPath("error", "admin-password-mismatch"));
  }

  const targetAdmin = await prisma.user.findUnique({
    where: { username: "admin" },
    select: { id: true, passwordHash: true, role: true }
  });

  if (!targetAdmin || targetAdmin.role !== "admin") {
    redirect(adminConfigurationSettingsPath("error", "admin-account-not-found"));
  }
  if (!(await bcrypt.compare(currentPassword, targetAdmin.passwordHash))) {
    redirect(adminConfigurationSettingsPath("error", "admin-current-password-invalid"));
  }
  if (await bcrypt.compare(newPassword, targetAdmin.passwordHash)) {
    redirect(adminConfigurationSettingsPath("error", "admin-password-unchanged"));
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: targetAdmin.id },
      data: { passwordHash }
    }),
    prisma.passwordChangeLog.create({
      data: {
        userId: targetAdmin.id,
        actorUserId: operator.id,
        source: "admin_reset",
        note: "系统设置修改 admin 登录密码"
      }
    })
  ]);

  revalidatePath("/sxjvbcontrol/settings");
  redirect(adminConfigurationSettingsPath("notice", "admin-password-saved"));
}

export async function saveAiServerProfileSettings(formData: FormData) {
  await requireAdmin();
  const result = await saveCustomAiServer({
    id: String(formData.get("serverId") || "").trim() || undefined,
    name: String(formData.get("name") || ""),
    baseUrl: String(formData.get("baseUrl") || ""),
    model: String(formData.get("model") || ""),
    apiKey: String(formData.get("apiKey") || ""),
    clearApiKey: formData.get("clearApiKey") === "true",
    enabled: formData.get("enabled") === "true"
  });
  if (!result.ok) {
    redirect(aiServerConfigurationSettingsPath("error", result.error));
  }

  revalidatePath("/sxjvbcontrol/prompt-settings/ai-server");
  redirect(aiServerConfigurationSettingsPath("notice", "ai-server-profile-saved"));
}

export async function deleteAiServerProfileSettings(formData: FormData) {
  await requireAdmin();
  const result = await deleteCustomAiServer(String(formData.get("serverId") || "").trim());
  if (!result.ok) {
    redirect(aiServerConfigurationSettingsPath("error", result.error));
  }

  revalidatePath("/sxjvbcontrol/prompt-settings/ai-server");
  redirect(aiServerConfigurationSettingsPath("notice", "ai-server-profile-deleted"));
}

export async function updateAiModuleRouteSettings(formData: FormData) {
  await requireAdmin();
  const routes = Object.fromEntries(
    aiModuleDefinitions.map((module) => [
      module.key,
      formData.getAll(`route_${module.key}`).map((serverId) => String(serverId).trim()).filter(Boolean)
    ])
  ) as Record<AiModuleKey, string[]>;
  const result = await saveAiModuleRoutes(routes);
  if (!result.ok) {
    redirect(aiServerConfigurationSettingsPath("error", result.error));
  }

  revalidatePath("/sxjvbcontrol/prompt-settings/ai-server");
  redirect(aiServerConfigurationSettingsPath("notice", "ai-module-routes-saved"));
}

export async function updateStudyBuddyHeroImageSettings(formData: FormData) {
  await requireAdmin();
  let studyBuddyHeroImageUrl = await getCurrentStudyBuddyHeroImageUrl();
  const studyBuddyHeroImageAddress = String(formData.get("studyBuddyHeroImageAddress") || "").trim();
  const studyBuddyHeroImageFile = formData.get("studyBuddyHeroImageFile");

  if (studyBuddyHeroImageAddress) {
    studyBuddyHeroImageUrl = studyBuddyHeroImageAddress;
  }

  if (studyBuddyHeroImageFile instanceof File && studyBuddyHeroImageFile.size > 0) {
    studyBuddyHeroImageUrl = await saveStudyBuddyHeroImage(studyBuddyHeroImageFile);
  }

  await updateSystemSettingsPatch({ studyBuddyHeroImageUrl });
  revalidatePath("/sxjvbcontrol/settings");
  revalidatePath("/study-buddy");
  redirect("/sxjvbcontrol/settings?tab=study-buddy&notice=study-buddy-hero-image-saved");
}

export async function updateDiamondRechargeQrSettings(formData: FormData) {
  await requireAdmin();
  const diamondRechargeQrCodeFile = formData.get("diamondRechargeQrCodeFile");

  if (!(diamondRechargeQrCodeFile instanceof File) || diamondRechargeQrCodeFile.size === 0) {
    redirect(adminConfigurationSettingsPath("error", "diamond-recharge-qr-required"));
  }

  const diamondRechargeQrCodeUrl = await saveDiamondRechargeQrCode(diamondRechargeQrCodeFile);
  await updateSystemSettingsPatch({ diamondRechargeQrCodeUrl });

  revalidatePath("/sxjvbcontrol/settings");
  revalidatePath("/me");
  redirect(adminConfigurationSettingsPath("notice", "diamond-recharge-qr-saved"));
}

export async function updateProfileHomepageBackgroundSettings(formData: FormData) {
  await requireAdmin();
  const profileHomepageBackgroundFile = formData.get("profileHomepageBackgroundFile");

  if (!(profileHomepageBackgroundFile instanceof File) || profileHomepageBackgroundFile.size === 0) {
    redirect(adminConfigurationSettingsPath("error", "profile-homepage-background-required"));
  }

  const profileHomepageBackgroundImageUrl = await saveProfileHomepageBackgroundImage(profileHomepageBackgroundFile);
  const profileHomepageBackgroundUpdatedAt = new Date();
  await prisma.systemSetting.upsert({
    where: { id: systemSettingsId },
    update: { profileHomepageBackgroundImageUrl, profileHomepageBackgroundUpdatedAt },
    create: {
      ...systemSettingsDefaults,
      profileHomepageBackgroundImageUrl,
      profileHomepageBackgroundUpdatedAt,
      id: systemSettingsId
    }
  });

  revalidatePath("/sxjvbcontrol/settings");
  revalidatePath("/me");
  revalidatePath("/students/[userId]", "page");
  redirect(adminConfigurationSettingsPath("notice", "profile-homepage-background-saved"));
}

export async function updateStudyBuddyHeroTitleSettings(formData: FormData) {
  await requireAdmin();
  await updateSystemSettingsPatch({
    studyBuddyHeroTitle: getRequiredSettingText(formData, "studyBuddyHeroTitle")
  });
  revalidatePath("/sxjvbcontrol/settings");
  revalidatePath("/study-buddy");
  redirect("/sxjvbcontrol/settings?tab=study-buddy&notice=study-buddy-hero-title-saved");
}

export async function updateBrowserTabSettings(formData: FormData) {
  await requireAdmin();
  const title = String(formData.get("browserTabTitle") || "").trim();

  if (!title) {
    redirect(adminConfigurationSettingsPath("error", "browser-tab-title-required"));
  }
  if (title.length > 60) {
    redirect(adminConfigurationSettingsPath("error", "browser-tab-title-too-long"));
  }

  const iconFile = formData.get("browserTabIconFile");
  const resetIcon = formData.get("resetBrowserTabIcon") === "true";
  const patch: Partial<typeof systemSettingsDefaults> = { browserTabTitle: title };

  if (iconFile instanceof File && iconFile.size > 0) {
    patch.browserTabIconData = await saveBrowserTabIcon(iconFile);
    patch.browserTabIconUpdatedAt = new Date();
  } else if (resetIcon) {
    patch.browserTabIconData = "";
    patch.browserTabIconUpdatedAt = new Date();
  }

  await updateSystemSettingsPatch(patch);
  revalidatePath("/sxjvbcontrol/settings");
  revalidatePath("/", "layout");
  redirect(adminConfigurationSettingsPath("notice", "browser-tab-settings-saved"));
}

export async function updateStudentNavIcons(formData: FormData) {
  await requireAdmin();
  const settingKeys = studentNavIconSlots.map((slot) => slot.settingKey) as [
    "studentNavIconLearnKey",
    "studentNavIconCourseCenterKey",
    "studentNavIconStudyBuddyKey",
    "studentNavIconBuddyCircleKey",
    "studentNavIconProfileKey",
    "studentNavIconMoreKey"
  ];
  const currentSettings = await getSystemSettings(settingKeys);
  const patch: Partial<typeof systemSettingsDefaults> = {};
  const replacedKeys: string[] = [];

  for (const slot of studentNavIconSlots) {
    const file = formData.get(`studentNavIcon_${slot.key}_file`);
    const shouldReset = formData.get(`studentNavIcon_${slot.key}_reset`) === "true";
    const currentKey = currentSettings[slot.settingKey];

    if (file instanceof File && file.size > 0) {
      try {
        patch[slot.settingKey] = await storeStudentNavIcon(slot.key as StudentNavIconKey, file);
        if (currentKey) replacedKeys.push(currentKey);
      } catch (error) {
        if (error instanceof StudentNavIconUploadError) {
          const errorKey = error.code === "too_large"
            ? "student-nav-icon-too-large"
            : error.code === "invalid_type"
              ? "invalid-student-nav-icon-type"
              : "invalid-student-nav-icon-image";
          redirect(adminConfigurationSettingsPath("error", errorKey));
        }
        throw error;
      }
    } else if (shouldReset && currentKey) {
      patch[slot.settingKey] = "";
      replacedKeys.push(currentKey);
    }
  }

  if (Object.keys(patch).length === 0) {
    redirect(adminConfigurationSettingsPath("notice", "student-nav-icons-unchanged"));
  }

  await updateSystemSettingsPatch(patch);
  await Promise.all(replacedKeys.map((key) => deleteAiStudyObject(key).catch((error) => {
    console.error("Failed to delete replaced student navigation icon", error);
  })));

  revalidatePath("/sxjvbcontrol/settings");
  for (const path of ["/learn", "/course-center", "/study-buddy", "/buddy-circle", "/me", "/notifications", "/settings", "/help"]) {
    revalidatePath(path);
  }
  redirect(adminConfigurationSettingsPath("notice", "student-nav-icons-saved"));
}

export async function updateMajorCourseCenterIcon(formData: FormData) {
  await requireAdmin();
  const majorId = String(formData.get("majorId") || "").trim();
  if (!majorId || !/^[A-Za-z0-9_-]{1,128}$/.test(majorId)) {
    redirect(adminConfigurationSettingsPath("error", "course-center-major-icon-not-found"));
  }

  const major = await prisma.major.findUnique({
    where: { id: majorId },
    select: { courseCenterIconKey: true }
  });
  if (!major) {
    redirect(adminConfigurationSettingsPath("error", "course-center-major-icon-not-found"));
  }

  const file = formData.get("majorCourseCenterIconFile");
  const reset = formData.get("resetMajorCourseCenterIcon") === "true";
  let nextKey = major.courseCenterIconKey;

  if (file instanceof File && file.size > 0) {
    try {
      nextKey = await storeCourseCenterMajorIcon(file);
    } catch (error) {
      if (error instanceof StudentNavIconUploadError) {
        const errorKey = error.code === "too_large"
          ? "course-center-major-icon-too-large"
          : error.code === "invalid_type"
            ? "invalid-course-center-major-icon-type"
            : "invalid-course-center-major-icon-image";
        redirect(adminConfigurationSettingsPath("error", errorKey));
      }
      throw error;
    }
  } else if (reset) {
    nextKey = "";
  } else {
    redirect(adminConfigurationSettingsPath("notice", "course-center-major-icon-unchanged"));
  }

  if (nextKey === major.courseCenterIconKey) {
    redirect(adminConfigurationSettingsPath("notice", "course-center-major-icon-unchanged"));
  }

  await prisma.major.update({ where: { id: majorId }, data: { courseCenterIconKey: nextKey } });
  if (major.courseCenterIconKey) {
    await deleteAiStudyObject(major.courseCenterIconKey).catch((error) => {
      console.error("Failed to delete replaced course center major icon", error);
    });
  }

  revalidatePath("/sxjvbcontrol/settings");
  revalidatePath("/course-center");
  redirect(adminConfigurationSettingsPath("notice", "course-center-major-icon-saved"));
}

export async function updateStudyBuddyHeroEffectSettings(formData: FormData) {
  await requireAdmin();
  await updateSystemSettingsPatch({
    studyBuddyHeroEffect: getStudyBuddyHeroEffect(formData),
    studyBuddyHeroTypeSpeedMs: getStudyBuddyHeroTypeSpeedMs(formData)
  });
  revalidatePath("/sxjvbcontrol/settings");
  revalidatePath("/study-buddy");
  redirect("/sxjvbcontrol/settings?tab=study-buddy&notice=study-buddy-hero-effect-saved");
}

export async function updateDiamondRuleSettings(formData: FormData) {
  const admin = await requireAdmin();
  const key = String(formData.get("key") || "").trim();
  const definition = getDiamondRuleDefinition(key);
  if (!definition) {
    redirect(diamondRuleSettingsPath("error", "invalid-diamond-rule"));
  }

  const amountValue = String(formData.get("amount") || "").trim();
  const amount = Number(amountValue);
  if (!/^\d+$/.test(amountValue) || !Number.isSafeInteger(amount) || amount < 1 || amount > maxDiamondRuleAmount) {
    redirect(diamondRuleSettingsPath("error", "invalid-diamond-rule-amount"));
  }

  const enabled = formData.get("enabled") === "on";
  await prisma.diamondRuleConfig.upsert({
    where: { key: definition.key },
    update: {
      amount,
      enabled,
      version: { increment: 1 },
      updatedById: admin.id
    },
    create: {
      key: definition.key,
      direction: definition.direction,
      amount,
      enabled,
      version: 2,
      updatedById: admin.id
    }
  });

  revalidatePath("/sxjvbcontrol/settings");
  redirect(diamondRuleSettingsPath("notice", "diamond-rule-saved"));
}

export async function createShareCopyStyle(formData: FormData) {
  await requireAdmin();
  const context = getShareCopyContext(formData);
  const label = String(formData.get("label") || "").trim();
  if (!label) {
    redirect(shareCopySettingsPath(context));
  }
  await prisma.shareCopyStyle.create({
    data: {
      context,
      label,
      sortOrder: Number(formData.get("sortOrder") || 0),
      status: getStatus(formData)
    }
  });
  revalidatePath("/sxjvbcontrol/settings");
  redirect(shareCopySettingsPath(context));
}

export async function updateShareCopyStyle(formData: FormData) {
  await requireAdmin();
  const context = getShareCopyContext(formData);
  await prisma.shareCopyStyle.update({
    where: { id: String(formData.get("styleId") || "") },
    data: {
      label: String(formData.get("label") || "").trim(),
      sortOrder: Number(formData.get("sortOrder") || 0),
      status: getStatus(formData)
    }
  });
  revalidatePath("/sxjvbcontrol/settings");
  redirect(shareCopySettingsPath(context));
}

export async function deleteShareCopyStyle(formData: FormData) {
  await requireAdmin();
  const context = getShareCopyContext(formData);
  await prisma.shareCopyStyle.delete({
    where: { id: String(formData.get("styleId") || "") }
  });
  revalidatePath("/sxjvbcontrol/settings");
  redirect(shareCopySettingsPath(context));
}

export async function createShareCopyPhrase(formData: FormData) {
  await requireAdmin();
  const context = getShareCopyContext(formData);
  const content = String(formData.get("content") || "").trim();
  if (!content) {
    redirect(shareCopySettingsPath(context));
  }
  await prisma.shareCopyPhrase.create({
    data: {
      styleId: String(formData.get("styleId") || ""),
      content,
      sortOrder: Number(formData.get("sortOrder") || 0),
      status: getStatus(formData)
    }
  });
  revalidatePath("/sxjvbcontrol/settings");
  redirect(shareCopySettingsPath(context));
}

export async function updateShareCopyPhrase(formData: FormData) {
  await requireAdmin();
  const context = getShareCopyContext(formData);
  await prisma.shareCopyPhrase.update({
    where: { id: String(formData.get("phraseId") || "") },
    data: {
      content: String(formData.get("content") || "").trim(),
      sortOrder: Number(formData.get("sortOrder") || 0),
      status: getStatus(formData)
    }
  });
  revalidatePath("/sxjvbcontrol/settings");
  redirect(shareCopySettingsPath(context));
}

export async function deleteShareCopyPhrase(formData: FormData) {
  await requireAdmin();
  const context = getShareCopyContext(formData);
  await prisma.shareCopyPhrase.delete({
    where: { id: String(formData.get("phraseId") || "") }
  });
  revalidatePath("/sxjvbcontrol/settings");
  redirect(shareCopySettingsPath(context));
}

export async function updateStudentBuddyPostPermissions(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  const returnTo = getAdminStudentsReturnTo(formData);
  await prisma.user.updateMany({ where: { id, role: "student" }, data: {
    buddyPostImageAllowed: formData.get("allowImages") === "on",
    buddyPostMentionAllowed: formData.get("allowMentions") === "on",
    buddyPostLinkAllowed: formData.get("allowLinks") === "on"
  } });
  revalidatePath(`/sxjvbcontrol/students/${id}`);
  revalidatePath("/buddy-circle");
  revalidatePath("/me");
  redirect(appendAdminStudentsMessage(returnTo, "notice", "一起上岸发帖权限已保存"));
}

export async function updateStudentMuteStatus(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  const returnTo = getAdminStudentsReturnTo(formData);
  const muted = formData.get("muted") === "true";
  try {
    await setBuddyPostMuted(id, muted);
  } catch (error) {
    const buddyError = formatBuddyError(error);
    if (!buddyError) throw error;
    redirect(appendAdminStudentsMessage(returnTo, "error", buddyError.message));
  }
  revalidatePath("/sxjvbcontrol/students");
  revalidatePath(`/sxjvbcontrol/students/${id}`);
  revalidatePath("/buddy-circle");
  revalidatePath("/me");
  redirect(appendAdminStudentsMessage(returnTo, "notice", muted ? "用户已禁言" : "已解除用户禁言"));
}

export async function toggleStudentAccountStatus(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  const returnTo = getAdminStudentsReturnTo(formData);
  const student = await prisma.user.findFirstOrThrow({
    where: { id, role: "student" },
    select: { status: true }
  });
  const disabledReason = String(formData.get("disabledReason") || "").trim() || "后台手动禁用";
  const nextStatus = student.status === "disabled" ? "active" : "disabled";

  await prisma.user.update({
    where: { id },
    data: {
      status: nextStatus,
      disabledAt: nextStatus === "disabled" ? new Date() : null,
      disabledReason: nextStatus === "disabled" ? disabledReason : null
    }
  });

  revalidatePath("/sxjvbcontrol/students");
  revalidatePath(`/sxjvbcontrol/students/${id}`);
  redirect(appendAdminStudentsMessage(returnTo, "notice", nextStatus === "disabled" ? "学生账号已禁用" : "学生账号已启用"));
}

export async function resetStudentPassword(formData: FormData) {
  const admin = await requireAdmin();
  const id = String(formData.get("id") || "");
  const returnTo = getAdminStudentsReturnTo(formData);
  const password = String(formData.get("password") || "");

  if (password.length < 6) {
    redirect(appendAdminStudentsMessage(returnTo, "error", "新密码至少需要 6 位"));
  }

  await prisma.user.findFirstOrThrow({
    where: { id, role: "student" },
    select: { id: true }
  });
  await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: { passwordHash: await bcrypt.hash(password, 12) }
    }),
    prisma.passwordChangeLog.create({
      data: {
        userId: id,
        actorUserId: admin.id,
        source: "admin_reset",
        note: "后台重置密码"
      }
    })
  ]);

  revalidatePath("/sxjvbcontrol/students");
  revalidatePath(`/sxjvbcontrol/students/${id}`);
  redirect(appendAdminStudentsMessage(returnTo, "notice", "学生密码已重置"));
}

export async function deleteStudentAccount(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  const returnTo = getAdminStudentsReturnTo(formData);

  if (!id) {
    redirect(appendAdminStudentsMessage(returnTo, "error", "缺少学生账号信息"));
  }

  let result: Awaited<ReturnType<typeof deleteStudentAccountByAdmin>>;
  try {
    result = await deleteStudentAccountByAdmin(id);
  } catch (error) {
    if (error instanceof StudentDeletionError) {
      redirect(appendAdminStudentsMessage(returnTo, "error", error.message));
    }
    console.error("Failed to delete student", error);
    redirect(appendAdminStudentsMessage(returnTo, "error", "删除学生失败，请稍后重试"));
  }

  revalidatePath("/sxjvbcontrol/students");
  const cleanupFailureCount = result.storageCleanupFailureCount + result.cacheCleanupFailureCount;
  const notice = cleanupFailureCount > 0
    ? `学生 ${result.username} 已删除，但部分外部资源清理失败，请检查服务日志`
    : `学生 ${result.username} 已删除`;
  redirect(appendAdminStudentsMessage(returnTo, "notice", notice));
}

export async function addStudentDiamonds(formData: FormData) {
  const admin = await requireAdmin();
  const id = String(formData.get("id") || "");
  const returnTo = getAdminStudentsReturnTo(formData);
  const amount = Number(formData.get("amount") || 0);
  const note = String(formData.get("note") || "").trim() || "后台手动添加钻石";

  if (!Number.isInteger(amount) || amount <= 0) {
    redirect(appendAdminStudentsMessage(returnTo, "error", "钻石数量必须是大于 0 的整数"));
  }

  await prisma.user.findFirstOrThrow({
    where: { id, role: "student" },
    select: { id: true }
  });

  await prisma.$transaction(async (tx) => {
    const account = await tx.diamondAccount.upsert({
      where: { userId: id },
      update: {},
      create: { userId: id, balance: 0 }
    });
    const updatedAccount = await tx.diamondAccount.update({
      where: { userId: id },
      data: { balance: { increment: amount } },
      select: { balance: true }
    });
    const transaction = await tx.diamondTransaction.create({
      data: {
        userId: id,
        accountId: account.id,
        type: "admin_adjust",
        amount,
        balanceAfter: updatedAccount.balance,
        occurredOn: getBeijingDate(),
        note,
        metadata: {
          actorUserId: admin.id,
          actorUsername: admin.username,
          source: "admin_student_detail"
        }
      },
      select: { id: true, createdAt: true }
    });
    await createNotificationEvent(tx, {
      type: "admin_diamond_added",
      eventKey: `admin_diamond_added:${transaction.id}`,
      userId: id,
      occurredAt: transaction.createdAt,
      payload: {
        amount,
        balanceAfter: updatedAccount.balance,
        note,
        actorUsername: admin.username
      }
    });
  });

  revalidatePath("/sxjvbcontrol/students");
  revalidatePath(`/sxjvbcontrol/students/${id}`);
  revalidatePath("/me");
  redirect(appendAdminStudentsMessage(returnTo, "notice", "钻石已添加"));
}

export async function updateStudentAdminRemark(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  const returnTo = getAdminStudentsReturnTo(formData);
  const adminRemark = String(formData.get("adminRemark") || "").trim().slice(0, 1000) || null;

  await prisma.user.findFirstOrThrow({
    where: { id, role: "student" },
    select: { id: true }
  });
  await prisma.user.update({
    where: { id },
    data: { adminRemark }
  });

  revalidatePath("/sxjvbcontrol/students");
  revalidatePath(`/sxjvbcontrol/students/${id}`);
  redirect(appendAdminStudentsMessage(returnTo, "notice", "后台备注已保存"));
}

export async function updateStudentPostPin(formData: FormData) {
  await requireAdmin();
  const studentId = String(formData.get("studentId") || "");
  const postId = String(formData.get("postId") || "");
  const returnTo = getAdminStudentsReturnTo(formData);
  const pinned = formData.get("pinned") === "true";
  try {
    await setBuddyPostPinned(studentId, postId, pinned);
  } catch (error) {
    const buddyError = formatBuddyError(error);
    if (!buddyError) throw error;
    redirect(appendAdminStudentsMessage(returnTo, "error", buddyError.message));
  }
  revalidatePath(`/sxjvbcontrol/students/${studentId}`);
  revalidatePath("/buddy-circle");
  redirect(appendAdminStudentsMessage(returnTo, "notice", pinned ? "帖子已置顶" : "已取消帖子置顶"));
}

export async function deleteStudentPost(formData: FormData) {
  await requireAdmin();
  const studentId = String(formData.get("studentId") || "");
  const postId = String(formData.get("postId") || "");
  const returnTo = getAdminStudentsReturnTo(formData);

  await prisma.user.findFirstOrThrow({
    where: { id: studentId, role: "student" },
    select: { id: true }
  });
  await prisma.buddyPost.updateMany({
    where: {
      id: postId,
      authorId: studentId,
      deletedAt: null
    },
    data: { deletedAt: new Date(), pinnedAt: null }
  });

  revalidatePath("/sxjvbcontrol/students");
  revalidatePath(`/sxjvbcontrol/students/${studentId}`);
  revalidatePath("/buddy-circle");
  revalidatePath("/me");
  redirect(appendAdminStudentsMessage(returnTo, "notice", "学生帖子已删除"));
}

export async function createPublicSubject(formData: FormData) {
  await requireAdmin();
  const regionIds = getRegionIds(formData);
  await prisma.publicSubject.create({
    data: {
      name: String(formData.get("name") || "").trim(),
      code: String(formData.get("code") || "").trim() || null,
      description: String(formData.get("description") || "").trim() || null,
      sortOrder: await nextPublicSubjectSortOrder(),
      status: getStatus(formData),
      regions: {
        create: regionIds.map((regionId) => ({ regionId }))
      }
    }
  });
  revalidatePath("/sxjvbcontrol/public-subjects");
  redirect("/sxjvbcontrol/public-subjects");
}

export async function updatePublicSubject(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const regionIds = getRegionIds(formData);
  await prisma.$transaction([
    prisma.regionPublicSubject.deleteMany({ where: { publicSubjectId: id } }),
    prisma.publicSubject.update({
      where: { id },
      data: {
        name: String(formData.get("name") || "").trim(),
        code: String(formData.get("code") || "").trim() || null,
        description: String(formData.get("description") || "").trim() || null,
        status: getStatus(formData),
        regions: {
          create: regionIds.map((regionId) => ({ regionId }))
        }
      }
    })
  ]);
  revalidatePath("/sxjvbcontrol/public-subjects");
  redirect("/sxjvbcontrol/public-subjects");
}

export async function cyclePublicSubjectStatus(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const subject = await prisma.publicSubject.findUniqueOrThrow({
    where: { id },
    select: { status: true }
  });
  const nextStatus = subject.status === "draft" ? "published" : subject.status === "published" ? "archived" : "draft";
  await prisma.publicSubject.update({
    where: { id },
    data: { status: nextStatus }
  });
  revalidatePath("/sxjvbcontrol/public-subjects");
}

export async function updatePublicSubjectStatus(formData: FormData) {
  await requireAdmin();
  await prisma.publicSubject.update({
    where: { id: String(formData.get("id")) },
    data: { status: getStatus(formData) }
  });
  revalidatePath("/sxjvbcontrol/public-subjects");
}

export async function createPublicSubjectCourse(formData: FormData) {
  await requireAdmin();
  const publicSubjectId = String(formData.get("publicSubjectId") || "");
  const regionId = String(formData.get("regionId") || "");
  await prisma.regionPublicSubject.findUniqueOrThrow({
    where: { regionId_publicSubjectId: { regionId, publicSubjectId } }
  });
  await prisma.learningCourse.create({
    data: {
      regionId,
      publicSubjectId,
      courseType: "public_subject",
      name: String(formData.get("name") || "").trim(),
      description: String(formData.get("description") || "").trim() || null,
      status: getStatus(formData),
      sortOrder: await nextPublicSubjectCourseSortOrder(regionId, publicSubjectId)
    }
  });
  revalidatePath(`/sxjvbcontrol/public-subjects/${publicSubjectId}/courses`);
  redirect(`/sxjvbcontrol/public-subjects/${publicSubjectId}/courses`);
}

export async function copyPublicSubjectCourse(formData: FormData) {
  await requireAdmin();
  const sourceCourseId = String(formData.get("sourceCourseId") || "");
  const publicSubjectId = String(formData.get("publicSubjectId") || "");
  const targetRegionId = String(formData.get("targetRegionId") || "");
  const coursesPath = `/sxjvbcontrol/public-subjects/${publicSubjectId}/courses`;

  const sourceCourse = await prisma.learningCourse.findFirst({
    where: {
      id: sourceCourseId,
      publicSubjectId,
      courseType: "public_subject"
    },
    include: {
      chapters: {
        include: {
          points: {
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
          }
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
      },
      syllabusItems: {
        include: {
          knowledgePoints: {
            select: { id: true }
          }
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
      }
    }
  });
  if (!sourceCourse) {
    redirect(`${coursesPath}?copyError=source-course-not-found`);
  }

  if (!targetRegionId || targetRegionId === sourceCourse.regionId) {
    redirect(`${coursesPath}?copyError=invalid-target-region`);
  }

  const targetBinding = await prisma.regionPublicSubject.findUnique({
    where: {
      regionId_publicSubjectId: {
        regionId: targetRegionId,
        publicSubjectId
      }
    },
    select: { id: true }
  });
  if (!targetBinding) {
    redirect(`${coursesPath}?copyError=target-region-unavailable`);
  }

  const existingCourse = await prisma.learningCourse.findFirst({
    where: {
      regionId: targetRegionId,
      publicSubjectId,
      courseType: "public_subject",
      name: sourceCourse.name
    },
    select: { id: true }
  });
  if (existingCourse) {
    redirect(`${coursesPath}?copyError=target-course-exists`);
  }

  const chapterIdMap = new Map(sourceCourse.chapters.map((chapter) => [chapter.id, randomUUID()]));
  const syllabusItemIdMap = new Map(sourceCourse.syllabusItems.map((item) => [item.id, randomUUID()]));
  const knowledgePoints = sourceCourse.chapters.flatMap((chapter) =>
    chapter.points.map((point) => ({ point, sourceChapterId: chapter.id }))
  );
  const knowledgePointIds = new Set(knowledgePoints.map(({ point }) => point.id));
  const hasInvalidContentRelation =
    sourceCourse.syllabusItems.some((item) => item.parentId && !syllabusItemIdMap.has(item.parentId)) ||
    sourceCourse.syllabusItems.some((item) => item.knowledgePoints.some((point) => !knowledgePointIds.has(point.id))) ||
    knowledgePoints.some(({ point }) => point.syllabusItemId && !syllabusItemIdMap.has(point.syllabusItemId));
  if (hasInvalidContentRelation) {
    redirect(`${coursesPath}?copyError=source-content-invalid`);
  }

  const targetSortOrder = await nextPublicSubjectCourseSortOrder(targetRegionId, publicSubjectId);
  const copiedCourse = await prisma.$transaction(async (tx) => {
    const course = await tx.learningCourse.create({
      data: {
        regionId: targetRegionId,
        publicSubjectId,
        majorId: null,
        courseType: "public_subject",
        name: sourceCourse.name,
        description: sourceCourse.description,
        challengeMode: sourceCourse.challengeMode,
        status: "draft",
        sortOrder: targetSortOrder
      },
      select: { id: true }
    });

    if (sourceCourse.chapters.length) {
      await tx.chapter.createMany({
        data: sourceCourse.chapters.map((chapter) => ({
          id: chapterIdMap.get(chapter.id)!,
          subjectId: chapter.subjectId,
          courseId: course.id,
          title: chapter.title,
          sortOrder: chapter.sortOrder,
          status: chapter.status
        }))
      });
    }

    if (sourceCourse.syllabusItems.length) {
      await tx.syllabusItem.createMany({
        data: sourceCourse.syllabusItems.map((item) => ({
          id: syllabusItemIdMap.get(item.id)!,
          courseId: course.id,
          parentId: item.parentId ? syllabusItemIdMap.get(item.parentId) || null : null,
          checkpointScope: item.checkpointScope,
          code: item.code,
          title: item.title,
          description: item.description,
          requirement: item.requirement,
          sortOrder: item.sortOrder,
          status: item.status
        }))
      });
    }

    if (knowledgePoints.length) {
      await tx.knowledgePoint.createMany({
        data: knowledgePoints.map(({ point, sourceChapterId }) => ({
          id: randomUUID(),
          chapterId: chapterIdMap.get(sourceChapterId)!,
          syllabusItemId: point.syllabusItemId ? syllabusItemIdMap.get(point.syllabusItemId)! : null,
          title: point.title,
          summary: point.summary,
          content: point.content,
          sortOrder: point.sortOrder,
          estimatedMinutes: point.estimatedMinutes,
          status: point.status
        }))
      });
    }

    return course;
  });

  revalidatePath(coursesPath);
  revalidatePath("/sxjvbcontrol/question-banks");
  revalidatePath("/sxjvbcontrol/question-banks/knowledge-points");
  redirect(`${coursesPath}?copiedCourseId=${encodeURIComponent(copiedCourse.id)}`);
}

export async function updatePublicSubjectCourse(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  const publicSubjectId = String(formData.get("publicSubjectId") || "");
  const regionId = String(formData.get("regionId") || "");
  await prisma.regionPublicSubject.findUniqueOrThrow({
    where: { regionId_publicSubjectId: { regionId, publicSubjectId } }
  });
  await prisma.learningCourse.update({
    where: { id },
    data: {
      regionId,
      publicSubjectId,
      majorId: null,
      courseType: "public_subject",
      name: String(formData.get("name") || "").trim(),
      description: String(formData.get("description") || "").trim() || null,
      status: getStatus(formData)
    }
  });
  revalidatePath(`/sxjvbcontrol/public-subjects/${publicSubjectId}/courses`);
  redirect(`/sxjvbcontrol/public-subjects/${publicSubjectId}/courses`);
}

export async function updatePublicSubjectCourseStatus(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const publicSubjectId = String(formData.get("publicSubjectId"));
  await prisma.learningCourse.update({
    where: { id },
    data: { status: getStatus(formData) }
  });
  revalidatePath(`/sxjvbcontrol/public-subjects/${publicSubjectId}/courses`);
}

export async function createMajor(formData: FormData) {
  await requireAdmin();
  const regionIds = getRegionIds(formData);
  await prisma.major.create({
    data: {
      name: String(formData.get("name") || "").trim(),
      description: String(formData.get("description") || "").trim() || null,
      sortOrder: await nextMajorSortOrder(),
      status: getStatus(formData),
      regions: {
        create: regionIds.map((regionId) => ({ regionId }))
      }
    }
  });
  revalidatePath("/sxjvbcontrol/majors");
  redirect("/sxjvbcontrol/majors");
}

export async function updateMajor(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const regionIds = Array.from(new Set(getRegionIds(formData)));
  if (regionIds.length === 0) {
    redirect("/sxjvbcontrol/majors?error=region-required");
  }
  await prisma.$transaction([
    prisma.regionMajor.deleteMany({ where: { majorId: id, regionId: { notIn: regionIds } } }),
    prisma.major.update({
      where: { id },
      data: {
        name: String(formData.get("name") || "").trim(),
        description: String(formData.get("description") || "").trim() || null,
        status: getStatus(formData)
      }
    }),
    prisma.regionMajor.createMany({ data: regionIds.map((regionId) => ({ majorId: id, regionId })), skipDuplicates: true }),
    ...regionIds.map((regionId) => prisma.regionMajor.update({
      where: { regionId_majorId: { regionId, majorId: id } },
      data: { displayName: String(formData.get(`regionName:${regionId}`) || "").trim() || null }
    }))
  ]);
  revalidatePath("/sxjvbcontrol/majors");
  redirect("/sxjvbcontrol/majors");
}

export async function cycleMajorStatus(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const major = await prisma.major.findUniqueOrThrow({
    where: { id },
    select: { status: true }
  });
  const nextStatus = major.status === "draft" ? "published" : major.status === "published" ? "archived" : "draft";
  await prisma.major.update({
    where: { id },
    data: { status: nextStatus }
  });
  revalidatePath("/sxjvbcontrol/majors");
}

export async function updateMajorStatus(formData: FormData) {
  await requireAdmin();
  await prisma.major.update({
    where: { id: String(formData.get("id")) },
    data: { status: getStatus(formData) }
  });
  revalidatePath("/sxjvbcontrol/majors");
}

export async function deleteMajor(formData: FormData) {
  await requireAdmin();
  await deleteMajorWithContent(String(formData.get("id") || ""));
  revalidatePath("/sxjvbcontrol/majors");
  revalidatePath("/sxjvbcontrol/question-banks");
  redirect("/sxjvbcontrol/majors");
}

export async function createMajorCourse(formData: FormData) {
  await requireAdmin();
  const majorId = String(formData.get("majorId") || "");
  const regionId = String(formData.get("regionId") || "");
  await prisma.regionMajor.findUniqueOrThrow({
    where: { regionId_majorId: { regionId, majorId } }
  });
  await prisma.learningCourse.create({
    data: {
      regionId,
      majorId,
      courseType: "major",
      name: String(formData.get("name") || "").trim(),
      description: String(formData.get("description") || "").trim() || null,
      status: getStatus(formData),
      sortOrder: await nextMajorCourseSortOrder(regionId, majorId)
    }
  });
  revalidatePath(`/sxjvbcontrol/majors/${majorId}/courses`);
  redirect(`/sxjvbcontrol/majors/${majorId}/courses`);
}

export async function copyMajorCourse(formData: FormData) {
  await requireAdmin();
  const sourceCourseId = String(formData.get("sourceCourseId") || "");
  const majorId = String(formData.get("majorId") || "");
  const targetRegionId = String(formData.get("targetRegionId") || "");
  const coursesPath = `/sxjvbcontrol/majors/${majorId}/courses`;

  const sourceCourse = await prisma.learningCourse.findFirst({
    where: {
      id: sourceCourseId,
      majorId,
      courseType: "major"
    },
    include: {
      chapters: {
        include: {
          points: {
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
          }
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
      },
      syllabusItems: {
        include: {
          knowledgePoints: {
            select: { id: true }
          }
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
      }
    }
  });
  if (!sourceCourse) {
    redirect(`${coursesPath}?copyError=source-course-not-found`);
  }

  if (!targetRegionId || targetRegionId === sourceCourse.regionId) {
    redirect(`${coursesPath}?copyError=invalid-target-region`);
  }

  const targetBinding = await prisma.regionMajor.findUnique({
    where: {
      regionId_majorId: {
        regionId: targetRegionId,
        majorId
      }
    },
    select: { id: true }
  });
  if (!targetBinding) {
    redirect(`${coursesPath}?copyError=target-region-unavailable`);
  }

  const existingCourse = await prisma.learningCourse.findFirst({
    where: {
      regionId: targetRegionId,
      majorId,
      courseType: "major",
      name: sourceCourse.name
    },
    select: { id: true }
  });
  if (existingCourse) {
    redirect(`${coursesPath}?copyError=target-course-exists`);
  }

  const chapterIdMap = new Map(sourceCourse.chapters.map((chapter) => [chapter.id, randomUUID()]));
  const syllabusItemIdMap = new Map(sourceCourse.syllabusItems.map((item) => [item.id, randomUUID()]));
  const knowledgePoints = sourceCourse.chapters.flatMap((chapter) =>
    chapter.points.map((point) => ({ point, sourceChapterId: chapter.id }))
  );
  const knowledgePointIds = new Set(knowledgePoints.map(({ point }) => point.id));
  const hasInvalidContentRelation =
    sourceCourse.syllabusItems.some((item) => item.parentId && !syllabusItemIdMap.has(item.parentId)) ||
    sourceCourse.syllabusItems.some((item) => item.knowledgePoints.some((point) => !knowledgePointIds.has(point.id))) ||
    knowledgePoints.some(({ point }) => point.syllabusItemId && !syllabusItemIdMap.has(point.syllabusItemId));
  if (hasInvalidContentRelation) {
    redirect(`${coursesPath}?copyError=source-content-invalid`);
  }

  const targetSortOrder = await nextMajorCourseSortOrder(targetRegionId, majorId);
  const copiedCourse = await prisma.$transaction(async (tx) => {
    const course = await tx.learningCourse.create({
      data: {
        regionId: targetRegionId,
        majorId,
        publicSubjectId: null,
        courseType: "major",
        name: sourceCourse.name,
        description: sourceCourse.description,
        challengeMode: sourceCourse.challengeMode,
        status: "draft",
        sortOrder: targetSortOrder
      },
      select: { id: true }
    });

    if (sourceCourse.chapters.length) {
      await tx.chapter.createMany({
        data: sourceCourse.chapters.map((chapter) => ({
          id: chapterIdMap.get(chapter.id)!,
          subjectId: chapter.subjectId,
          courseId: course.id,
          title: chapter.title,
          sortOrder: chapter.sortOrder,
          status: chapter.status
        }))
      });
    }

    if (sourceCourse.syllabusItems.length) {
      await tx.syllabusItem.createMany({
        data: sourceCourse.syllabusItems.map((item) => ({
          id: syllabusItemIdMap.get(item.id)!,
          courseId: course.id,
          parentId: item.parentId ? syllabusItemIdMap.get(item.parentId) || null : null,
          checkpointScope: item.checkpointScope,
          code: item.code,
          title: item.title,
          description: item.description,
          requirement: item.requirement,
          sortOrder: item.sortOrder,
          status: item.status
        }))
      });
    }

    if (knowledgePoints.length) {
      await tx.knowledgePoint.createMany({
        data: knowledgePoints.map(({ point, sourceChapterId }) => ({
          id: randomUUID(),
          chapterId: chapterIdMap.get(sourceChapterId)!,
          syllabusItemId: point.syllabusItemId ? syllabusItemIdMap.get(point.syllabusItemId)! : null,
          title: point.title,
          summary: point.summary,
          content: point.content,
          sortOrder: point.sortOrder,
          estimatedMinutes: point.estimatedMinutes,
          status: point.status
        }))
      });
    }

    return course;
  });

  revalidatePath(coursesPath);
  redirect(`${coursesPath}?copiedCourseId=${encodeURIComponent(copiedCourse.id)}`);
}

export async function updateMajorCourse(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  const majorId = String(formData.get("majorId") || "");
  const regionId = String(formData.get("regionId") || "");
  await prisma.regionMajor.findUniqueOrThrow({
    where: { regionId_majorId: { regionId, majorId } }
  });
  await prisma.learningCourse.update({
    where: { id },
    data: {
      regionId,
      majorId,
      publicSubjectId: null,
      courseType: "major",
      name: String(formData.get("name") || "").trim(),
      description: String(formData.get("description") || "").trim() || null,
      status: getStatus(formData)
    }
  });
  revalidatePath(`/sxjvbcontrol/majors/${majorId}/courses`);
  redirect(`/sxjvbcontrol/majors/${majorId}/courses`);
}

export async function deleteMajorCourse(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  const majorId = String(formData.get("majorId") || "");

  await prisma.learningCourse.findFirstOrThrow({
    where: {
      id,
      majorId,
      courseType: "major"
    },
    select: { id: true }
  });
  await prisma.learningCourse.delete({ where: { id } });

  revalidatePath(`/sxjvbcontrol/majors/${majorId}/courses`);
  revalidatePath("/sxjvbcontrol/question-banks");
  revalidatePath("/sxjvbcontrol/question-banks/knowledge-points");
  redirect(`/sxjvbcontrol/majors/${majorId}/courses`);
}

export async function cycleMajorCourseStatus(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const majorId = String(formData.get("majorId"));
  const course = await prisma.learningCourse.findUniqueOrThrow({
    where: { id },
    select: { status: true }
  });
  const nextStatus = course.status === "draft" ? "published" : course.status === "published" ? "archived" : "draft";
  await prisma.learningCourse.update({
    where: { id },
    data: { status: nextStatus }
  });
  revalidatePath(`/sxjvbcontrol/majors/${majorId}/courses`);
}

export async function updateMajorCourseStatus(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const majorId = String(formData.get("majorId"));
  await prisma.learningCourse.update({
    where: { id },
    data: { status: getStatus(formData) }
  });
  revalidatePath(`/sxjvbcontrol/majors/${majorId}/courses`);
}

function courseDetailPath(formData: FormData) {
  const ownerType = String(formData.get("ownerType") || "");
  const ownerId = String(formData.get("ownerId") || "");
  const courseId = String(formData.get("courseId") || "");

  if (ownerType === "public_subject") {
    return `/sxjvbcontrol/public-subjects/${ownerId}/courses/${courseId}`;
  }
  return `/sxjvbcontrol/majors/${ownerId}/courses/${courseId}`;
}

function getQuestionBankOwner(formData: FormData) {
  const ownerType = String(formData.get("ownerType") || "") as QuestionBankOwnerType;
  const ownerId = String(formData.get("ownerId") || "");

  if (ownerType !== "public_subject" && ownerType !== "major") {
    throw new Error("Invalid question bank owner type");
  }

  return { ownerType, ownerId };
}

function questionBankPath(ownerType: QuestionBankOwnerType, ownerId: string) {
  return `/sxjvbcontrol/question-banks?type=${ownerType}&id=${encodeURIComponent(ownerId)}`;
}

function questionBankKnowledgeMapPath(_ownerType: QuestionBankOwnerType, _ownerId: string) {
  return "/sxjvbcontrol/question-banks/knowledge-points";
}

function questionBankKnowledgeMapHref(ownerType: QuestionBankOwnerType, ownerId: string) {
  return `/sxjvbcontrol/question-banks/knowledge-points?type=${ownerType}&id=${encodeURIComponent(ownerId)}`;
}

function getPaperYear(formData: FormData) {
  const raw = String(formData.get("year") || "").trim();
  if (!raw) {
    return null;
  }
  const year = Number(raw);
  return Number.isFinite(year) ? year : null;
}

function ownerCourseWhere(ownerType: QuestionBankOwnerType, ownerId: string, regionId?: string) {
  return {
    courseType: ownerType,
    ...(ownerType === "public_subject" ? { publicSubjectId: ownerId } : { majorId: ownerId }),
    ...(regionId ? { regionId } : {})
  };
}

function ownerPaperWhere(ownerType: QuestionBankOwnerType, ownerId: string, regionId?: string) {
  return {
    ownerType,
    ...(ownerType === "public_subject" ? { publicSubjectId: ownerId } : { majorId: ownerId }),
    ...(regionId ? { regionId } : {})
  };
}

async function lockCopiedPaperOrder(tx: Prisma.TransactionClient, ownerType: QuestionBankOwnerType, ownerId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`question-bank-order:${ownerType}:${ownerId}`}, 0))`;
}

async function lastCopiedPaperOrder(tx: Prisma.TransactionClient, ownerType: QuestionBankOwnerType, ownerId: string) {
  const { _max } = await tx.examPaper.aggregate({
    where: { ...ownerPaperWhere(ownerType, ownerId), copiedFromRegionId: { not: null } },
    _max: { otherSortOrder: true }
  });
  return _max.otherSortOrder ?? 0;
}

class QuestionBankCopyError extends Error {}

async function assertQuestionBankOwnerRegion(ownerType: QuestionBankOwnerType, ownerId: string, regionId: string) {
  const binding = ownerType === "public_subject"
    ? await prisma.regionPublicSubject.findUnique({
        where: { regionId_publicSubjectId: { regionId, publicSubjectId: ownerId } },
        select: { id: true }
      })
    : await prisma.regionMajor.findUnique({
        where: { regionId_majorId: { regionId, majorId: ownerId } },
        select: { id: true }
      });
  if (!binding) {
    throw new QuestionBankCopyError("目标区域尚未绑定当前专业或公共课。");
  }
}

async function getQuestionBankCopyCatalog(ownerType: QuestionBankOwnerType, ownerId: string, regionId: string) {
  return prisma.learningCourse.findMany({
    where: ownerCourseWhere(ownerType, ownerId, regionId),
    select: {
      name: true,
      syllabusItems: {
        select: {
          id: true,
          parentId: true,
          checkpointScope: true,
          code: true,
          title: true
        }
      },
      chapters: {
        select: {
          title: true,
          sortOrder: true,
          points: {
            select: {
              id: true,
              syllabusItemId: true,
              title: true,
              sortOrder: true
            }
          }
        }
      }
    }
  });
}

async function getQuestionBankCopyPlan(
  ownerType: QuestionBankOwnerType,
  ownerId: string,
  sourcePaperId: string,
  targetRegionId: string,
  targetOwnerType: QuestionBankOwnerType,
  targetOwnerId: string
) {
  const sourcePaper = await prisma.examPaper.findFirst({
    where: {
      id: sourcePaperId,
      ...ownerPaperWhere(ownerType, ownerId)
    },
    select: {
      id: true,
      regionId: true,
      region: { select: { name: true } },
      title: true,
      year: true,
      paperType: true,
      description: true,
      questionTypeConfig: true,
      questionBankStructure: true,
      status: true,
      sortOrder: true,
      questions: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: {
          sortOrder: true,
          score: true,
          question: {
            select: {
              id: true,
              knowledgePointId: true,
              syllabusItemId: true,
              type: true,
              stem: true,
              options: true,
              answer: true,
              analysis: true,
              showAnalysis: true,
              fillBlankScored: true,
              aiDoubtAnswer: true,
              showAiExplanation: true,
              source: true,
              sourceType: true,
              sourceYear: true,
              difficulty: true,
              status: true,
              knowledgeTags: {
                orderBy: { createdAt: "asc" },
                select: {
                  syllabusItemId: true,
                  source: true,
                  confidence: true,
                  reason: true
                }
              }
            }
          }
        }
      }
    }
  });
  if (!sourcePaper) {
    throw new QuestionBankCopyError("来源题库不存在或已被删除。");
  }
  if (!targetRegionId || !targetOwnerId || (targetOwnerType !== "major" && targetOwnerType !== "public_subject")) {
    throw new QuestionBankCopyError("请选择目标区域和专业或公共课。");
  }
  await assertQuestionBankOwnerRegion(targetOwnerType, targetOwnerId, targetRegionId);
  const targetRegion = await prisma.region.findUnique({
    where: { id: targetRegionId },
    select: { id: true, name: true, province: true, studySystem: true }
  });
  if (!targetRegion) {
    throw new QuestionBankCopyError("目标区域不存在或已被删除。");
  }

  const questionRefs = sourcePaper.questions.map(({ question }) => ({
    knowledgePointId: question.knowledgePointId,
    syllabusItemId: question.syllabusItemId,
    knowledgeTagSyllabusItemIds: question.knowledgeTags.map((tag) => tag.syllabusItemId)
  }));
  if (targetRegionId === sourcePaper.regionId && targetOwnerType === ownerType && targetOwnerId === ownerId) {
    return { sourcePaper, targetRegion, knowledgeMapping: preserveQuestionBankKnowledgeLinks(questionRefs) };
  }

  const [sourceCourses, targetCourses] = await Promise.all([
    getQuestionBankCopyCatalog(ownerType, ownerId, sourcePaper.regionId),
    getQuestionBankCopyCatalog(targetOwnerType, targetOwnerId, targetRegionId)
  ]);
  const knowledgeMapping = buildQuestionBankKnowledgeCopyMapping(sourceCourses, targetCourses, questionRefs);

  return { sourcePaper, targetRegion, knowledgeMapping };
}

async function ensureQuestionBankOwnerRegion(ownerType: QuestionBankOwnerType, ownerId: string, regionId: string) {
  await prisma.region.findUniqueOrThrow({ where: { id: regionId }, select: { id: true } });

  if (ownerType === "public_subject") {
    await prisma.publicSubject.findUniqueOrThrow({ where: { id: ownerId }, select: { id: true } });
    await prisma.regionPublicSubject.upsert({
      where: { regionId_publicSubjectId: { regionId, publicSubjectId: ownerId } },
      update: {},
      create: { regionId, publicSubjectId: ownerId }
    });
    return;
  }

  await prisma.major.findUniqueOrThrow({ where: { id: ownerId }, select: { id: true } });
  await prisma.regionMajor.upsert({
    where: { regionId_majorId: { regionId, majorId: ownerId } },
    update: {},
    create: { regionId, majorId: ownerId }
  });
}

async function ensureQuestionBankCourse(ownerType: QuestionBankOwnerType, ownerId: string, regionId: string) {
  const existing = await prisma.learningCourse.findFirst({
    where: ownerCourseWhere(ownerType, ownerId, regionId),
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true }
  });

  if (existing) {
    return existing;
  }

  const region = await prisma.region.findUniqueOrThrow({
    where: { id: regionId },
    select: { id: true }
  });

  if (ownerType === "public_subject") {
    const subject = await prisma.publicSubject.findUniqueOrThrow({
      where: { id: ownerId },
      select: { id: true, name: true }
    });
    await prisma.regionPublicSubject.upsert({
      where: {
        regionId_publicSubjectId: {
          regionId: region.id,
          publicSubjectId: subject.id
        }
      },
      update: {},
      create: {
        regionId: region.id,
        publicSubjectId: subject.id
      }
    });
    return prisma.learningCourse.create({
      data: {
        regionId: region.id,
        publicSubjectId: subject.id,
        name: subject.name,
        courseType: "public_subject",
        status: "published",
        sortOrder: await nextPublicSubjectCourseSortOrder(region.id, subject.id)
      },
      select: { id: true }
    });
  }

  const major = await prisma.major.findUniqueOrThrow({
    where: { id: ownerId },
    select: { id: true, name: true }
  });
  await prisma.regionMajor.upsert({
    where: {
      regionId_majorId: {
        regionId: region.id,
        majorId: major.id
      }
    },
    update: {},
    create: {
      regionId: region.id,
      majorId: major.id
    }
  });
  return prisma.learningCourse.create({
    data: {
      regionId: region.id,
      majorId: major.id,
      name: major.name,
      courseType: "major",
      status: "published",
      sortOrder: await nextMajorCourseSortOrder(region.id, major.id)
    },
    select: { id: true }
  });
}

async function touchQuestionBankPaper(paperId: string) {
  await prisma.examPaper.update({
    where: { id: paperId },
    data: { updatedAt: new Date() }
  });
}

export async function createQuestionBankPaper(formData: FormData) {
  await requireAdmin();
  const { ownerType, ownerId } = getQuestionBankOwner(formData);
  const regionId = String(formData.get("regionId") || "");
  await ensureQuestionBankOwnerRegion(ownerType, ownerId, regionId);

  await prisma.examPaper.create({
    data: {
      regionId,
      ownerType,
      publicSubjectId: ownerType === "public_subject" ? ownerId : null,
      majorId: ownerType === "major" ? ownerId : null,
      title: String(formData.get("title") || "").trim(),
      year: getPaperYear(formData),
      paperType: "real_exam",
      status: "published"
    }
  });

  revalidatePath("/sxjvbcontrol/question-banks");
  redirect(questionBankPath(ownerType, ownerId));
}

export async function previewQuestionBankCopy(
  ownerType: QuestionBankOwnerType,
  ownerId: string,
  sourcePaperId: string,
  targetRegionId: string,
  targetOwnerType: QuestionBankOwnerType,
  targetOwnerId: string
) {
  await requireAdmin();
  try {
    const plan = await getQuestionBankCopyPlan(ownerType, ownerId, sourcePaperId, targetRegionId, targetOwnerType, targetOwnerId);
    return {
      ok: true as const,
      targetRegionName: plan.targetRegion.name,
      summary: plan.knowledgeMapping.summary
    };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof QuestionBankCopyError ? error.message : "暂时无法检查知识点映射，请稍后重试。"
    };
  }
}

type CopyQuestionBankPaperActionState = {
  error: string | null;
};

export async function copyQuestionBankPaper(
  _previousState: CopyQuestionBankPaperActionState,
  formData: FormData
): Promise<CopyQuestionBankPaperActionState> {
  await requireAdmin();
  const { ownerType, ownerId } = getQuestionBankOwner(formData);
  const sourcePaperId = String(formData.get("sourcePaperId") || "");
  const targetRegionId = String(formData.get("targetRegionId") || "");
  const targetOwnerType = String(formData.get("targetOwnerType") || "") as QuestionBankOwnerType;
  const targetOwnerId = String(formData.get("targetOwnerId") || "");
  const title = String(formData.get("title") || "").trim();
  const rawDiamondPrice = String(formData.get("diamondPrice") ?? "").trim();
  const diamondPrice = Number(rawDiamondPrice);
  const rawStatus = String(formData.get("status") || "");
  const status = rawStatus as ContentStatus;

  if (!title) {
    return { error: "请输入复制后的题库名称。" };
  }
  if (!/^\d+$/.test(rawDiamondPrice) || !Number.isSafeInteger(diamondPrice) || diamondPrice > 2147483647) {
    return { error: "钻石数必须是 0 至 2147483647 的整数。" };
  }
  if (!Object.values(ContentStatus).includes(status)) {
    return { error: "复制后的题库状态无效。" };
  }

  let plan: Awaited<ReturnType<typeof getQuestionBankCopyPlan>>;
  try {
    plan = await getQuestionBankCopyPlan(ownerType, ownerId, sourcePaperId, targetRegionId, targetOwnerType, targetOwnerId);
  } catch (error) {
    return { error: error instanceof QuestionBankCopyError ? error.message : "复制前检查失败，请稍后重试。" };
  }
  const year = plan.sourcePaper.year;

  if (plan.knowledgeMapping.summary.unmappedAssociationCount > 0 && formData.get("allowUnmapped") !== "yes") {
    return { error: "仍有知识点关联无法匹配，请确认按未归类处理后再复制。" };
  }

  const duplicatePaper = await prisma.examPaper.findFirst({
    where: {
      ...ownerPaperWhere(targetOwnerType, targetOwnerId, targetRegionId),
      title,
      year
    },
    select: { id: true }
  });
  if (duplicatePaper) {
    return { error: "目标区域已存在同名、同年份题库，请修改题库名称。" };
  }

  const questionIdMap = new Map(plan.sourcePaper.questions.map(({ question }) => [question.id, randomUUID()]));
  let copiedPaperId = "";
  try {
    const copiedPaper = await prisma.$transaction(async (tx) => {
      await lockCopiedPaperOrder(tx, targetOwnerType, targetOwnerId);
      const otherSortOrder = await lastCopiedPaperOrder(tx, targetOwnerType, targetOwnerId) + 1;
      const paper = await tx.examPaper.create({
        data: {
          regionId: targetRegionId,
          ownerType: targetOwnerType,
          publicSubjectId: targetOwnerType === "public_subject" ? targetOwnerId : null,
          majorId: targetOwnerType === "major" ? targetOwnerId : null,
          title,
          year,
          paperType: plan.sourcePaper.paperType,
          visibleInPastPractice: plan.sourcePaper.paperType === "real_exam",
          diamondPrice,
          copiedFromRegionId: plan.sourcePaper.regionId,
          copiedFromRegionName: plan.sourcePaper.region.name,
          isCrossRegionCopy: plan.sourcePaper.regionId !== targetRegionId,
          otherSortOrder,
          description: plan.sourcePaper.description,
          questionBankStructure: plan.sourcePaper.questionBankStructure,
          ...(plan.sourcePaper.questionTypeConfig === null
            ? {}
            : { questionTypeConfig: plan.sourcePaper.questionTypeConfig as Prisma.InputJsonValue }),
          status,
          sortOrder: plan.sourcePaper.sortOrder
        },
        select: { id: true }
      });

      if (plan.sourcePaper.questions.length) {
        await tx.question.createMany({
          data: plan.sourcePaper.questions.map(({ question }) => ({
            id: questionIdMap.get(question.id)!,
            knowledgePointId: question.knowledgePointId
              ? plan.knowledgeMapping.knowledgePointIds.get(question.knowledgePointId) || null
              : null,
            syllabusItemId: question.syllabusItemId
              ? plan.knowledgeMapping.syllabusItemIds.get(question.syllabusItemId) || null
              : null,
            type: question.type,
            stem: question.stem,
            options: question.options as Prisma.InputJsonValue,
            answer: question.answer as Prisma.InputJsonValue,
            analysis: question.analysis,
            showAnalysis: question.showAnalysis,
            fillBlankScored: question.fillBlankScored,
            aiDoubtAnswer: question.aiDoubtAnswer,
            showAiExplanation: question.showAiExplanation,
            source: question.source,
            sourceType: question.sourceType,
            sourceYear: question.sourceYear,
            difficulty: question.difficulty,
            status: question.status
          }))
        });

        const knowledgeTagData = plan.sourcePaper.questions.flatMap(({ question }) => {
          const usedTargetSyllabusItemIds = new Set<string>();
          return question.knowledgeTags.flatMap((tag) => {
            const mappedSyllabusItemId = plan.knowledgeMapping.syllabusItemIds.get(tag.syllabusItemId);
            if (!mappedSyllabusItemId || usedTargetSyllabusItemIds.has(mappedSyllabusItemId)) {
              return [];
            }
            usedTargetSyllabusItemIds.add(mappedSyllabusItemId);
            return [{
              id: randomUUID(),
              questionId: questionIdMap.get(question.id)!,
              syllabusItemId: mappedSyllabusItemId,
              source: tag.source,
              confidence: tag.confidence,
              reason: tag.reason
            }];
          });
        });
        if (knowledgeTagData.length) {
          await tx.questionKnowledgeTag.createMany({ data: knowledgeTagData });
        }

        await tx.examPaperQuestion.createMany({
          data: plan.sourcePaper.questions.map(({ question, sortOrder, score }) => ({
            id: randomUUID(),
            paperId: paper.id,
            questionId: questionIdMap.get(question.id)!,
            sortOrder,
            score
          }))
        });
      }

      return paper;
    });
    copiedPaperId = copiedPaper.id;
  } catch {
    return { error: "复制题库失败，未产生任何副本，请稍后重试。" };
  }

  const orderedPapers = await prisma.examPaper.findMany({
    where: {
      ...ownerPaperWhere(targetOwnerType, targetOwnerId),
      region: { province: plan.targetRegion.province, studySystem: plan.targetRegion.studySystem },
      copiedFromRegionId: { not: null }
    },
    select: { id: true },
    orderBy: pastExamOrderBy
  });
  const copiedPaperIndex = Math.max(0, orderedPapers.findIndex((paper) => paper.id === copiedPaperId));
  const query = new URLSearchParams({
    type: targetOwnerType,
    id: targetOwnerId,
    province: plan.targetRegion.province,
    examType: plan.targetRegion.studySystem,
    view: "other",
    page: String(Math.floor(copiedPaperIndex / 10) + 1),
    copiedPaperId,
    copyNotice: "paper-copied",
    mapped: String(plan.knowledgeMapping.summary.mappedAssociationCount),
    unmapped: String(plan.knowledgeMapping.summary.unmappedAssociationCount)
  });
  revalidatePath("/sxjvbcontrol/question-banks");
  revalidatePath("/sxjvbcontrol/question-banks/knowledge-points");
  revalidatePath("/sxjvbcontrol/question-banks/statistics");
  revalidatePath("/mock-tests/special");
  redirect(`/sxjvbcontrol/question-banks?${query.toString()}#paper-${copiedPaperId}`);
}

export async function createQuestionBankOwner(formData: FormData) {
  await requireAdmin();
  const name = String(formData.get("name") || "").trim();
  const regionId = String(formData.get("regionId") || "");

  if (!name) {
    throw new Error("Question bank owner name is required");
  }

  const region = await prisma.region.findUniqueOrThrow({
    where: { id: regionId },
    select: { id: true }
  });
  const major = await prisma.major.create({
    data: {
      name,
      status: "published",
      sortOrder: Math.max(await nextQuestionBankOwnerSortOrder(), 1000),
      regions: {
        create: {
          regionId: region.id
        }
      }
    }
  });

  revalidatePath("/sxjvbcontrol/question-banks");
  redirect(questionBankPath("major", major.id));
}

export async function renameQuestionBankOwner(formData: FormData) {
  await requireAdmin();
  const { ownerType, ownerId } = getQuestionBankOwner(formData);
  const name = String(formData.get("name") || "").trim();

  if (!name) {
    throw new Error("Question bank owner name is required");
  }

  if (ownerType === "public_subject") {
    await prisma.publicSubject.update({
      where: { id: ownerId },
      data: { name }
    });
  } else {
    await prisma.major.update({
      where: { id: ownerId },
      data: { name }
    });
  }

  revalidatePath("/sxjvbcontrol/question-banks");
  redirect(questionBankPath(ownerType, ownerId));
}

export async function deleteQuestionBankOwner(formData: FormData) {
  await requireAdmin();
  const { ownerType, ownerId } = getQuestionBankOwner(formData);

  if (ownerType !== "major") {
    throw new Error("Only major question bank owners can be deleted here");
  }

  await deleteMajorWithContent(ownerId);
  revalidatePath("/sxjvbcontrol/majors");
  revalidatePath("/sxjvbcontrol/question-banks");
  redirect("/sxjvbcontrol/question-banks");
}

export async function reorderQuestionBankOwners(formData: FormData) {
  await requireAdmin();
  const order = String(formData.get("order") || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  await prisma.$transaction(
    order.map((item, index) => {
      const [ownerType, ownerId] = item.split(":");
      if ((ownerType !== "public_subject" && ownerType !== "major") || !ownerId) {
        throw new Error("Invalid question bank owner order");
      }
      if (ownerType === "public_subject") {
        return prisma.publicSubject.update({
          where: { id: ownerId },
          data: { sortOrder: index }
        });
      }
      return prisma.major.update({
        where: { id: ownerId },
        data: { sortOrder: index }
      });
    })
  );

  revalidatePath("/sxjvbcontrol/question-banks");
}

export async function reorderCopiedQuestionBankPapers(input: {
  ownerType: QuestionBankOwnerType;
  ownerId: string;
  province: string;
  examType: string;
  originalOrder: string[];
  order: string[];
}): Promise<{ error: string | null }> {
  await requireAdmin();
  const { ownerType, ownerId, province, examType, originalOrder, order } = input;
  if ((ownerType !== "major" && ownerType !== "public_subject") || !ownerId || !province || !examType ||
    !Array.isArray(originalOrder) || !Array.isArray(order) || order.some((id) => typeof id !== "string") ||
    new Set(order).size !== order.length || originalOrder.length !== order.length) {
    return { error: "题库排序参数无效。" };
  }

  try {
    const saved = await prisma.$transaction(async (tx) => {
      await lockCopiedPaperOrder(tx, ownerType, ownerId);
      const papers = await tx.examPaper.findMany({
        where: {
          ...ownerPaperWhere(ownerType, ownerId),
          region: { province, studySystem: examType },
          copiedFromRegionId: { not: null }
        },
        select: { id: true, otherSortOrder: true, updatedAt: true },
        orderBy: pastExamOrderBy
      });
      const byId = new Map(papers.map((paper) => [paper.id, paper]));
      if (papers.length !== order.length || papers.some((paper, index) => paper.id !== originalOrder[index]) ||
        order.some((id) => !byId.has(id))) return false;

      let nextOrder = await lastCopiedPaperOrder(tx, ownerType, ownerId);
      const positions = papers.map((paper) => paper.otherSortOrder ?? ++nextOrder);
      await Promise.all(order.map((id, index) => {
        const paper = byId.get(id)!;
        return paper.otherSortOrder === positions[index] ? null : tx.examPaper.update({
          where: { id, updatedAt: paper.updatedAt },
          data: { otherSortOrder: positions[index], updatedAt: paper.updatedAt }
        });
      }));
      return true;
    });
    if (!saved) return { error: "题库列表已发生变化，请刷新后重新排序。" };
  } catch {
    return { error: "排序保存失败，请刷新后重试。" };
  }

  revalidatePath("/sxjvbcontrol/question-banks");
  revalidatePastExamLists();
  return { error: null };
}

export async function updateQuestionBankPaper(formData: FormData) {
  await requireAdmin();
  const { ownerType, ownerId } = getQuestionBankOwner(formData);
  const id = String(formData.get("id") || "");
  const paper = await prisma.examPaper.findFirstOrThrow({
    where: {
      id,
      ...ownerPaperWhere(ownerType, ownerId)
    },
    select: {
      regionId: true, updatedAt: true, copiedFromRegionId: true, year: true,
      region: { select: { province: true, studySystem: true } },
      publicSubject: { select: { name: true } },
      major: { select: { name: true } }
    }
  });
  const regionId = String(formData.get("regionId") || paper.regionId);
  const region = regionId === paper.regionId ? paper.region : await prisma.region.findUniqueOrThrow({
    where: { id: regionId },
    select: { province: true, studySystem: true }
  });
  const englishExam = ownerType === "public_subject" &&
    isHenanThreeYearEnglish(paper.region, paper.publicSubject?.name) &&
    isHenanThreeYearEnglish(region, paper.publicSubject?.name);
  const mathExam = ownerType === "major" &&
    isHenanThreeYearMath(paper.region, paper.major?.name) &&
    isHenanThreeYearMath(region, paper.major?.name);
  const localExamHref = englishExam ? "/course-center/english-past-exams" : mathExam ? henanMathPastExamHref : null;
  const isCopiedPaper = paper.copiedFromRegionId !== null;
  let diamondPrice: number | undefined;
  if (formData.has("diamondPrice")) {
    if (!isCopiedPaper && !localExamHref) {
      throw new Error("当前题库不支持设置钻石数。");
    }
    const rawDiamondPrice = String(formData.get("diamondPrice") ?? "").trim();
    const parsedPrice = projectDiamondPriceSchema.safeParse(Number(rawDiamondPrice));
    if (!/^\d+$/.test(rawDiamondPrice) || !parsedPrice.success) {
      throw new Error("钻石数必须是 0 至 2147483647 的整数。");
    }
    diamondPrice = parsedPrice.data;
  }
  await ensureQuestionBankOwnerRegion(ownerType, ownerId, regionId);

  await prisma.examPaper.update({
    where: { id },
    data: {
      regionId,
      isCrossRegionCopy: isCopiedPaper && paper.copiedFromRegionId !== regionId,
      title: String(formData.get("title") || "").trim(),
      year: formData.has("year") ? getPaperYear(formData) : paper.year,
      ...(diamondPrice === undefined ? {} : { diamondPrice }),
      updatedAt: paper.updatedAt
    }
  });

  revalidatePath("/sxjvbcontrol/question-banks");
  revalidatePath("/mock-tests/special");
  if (localExamHref) {
    revalidatePath(localExamHref);
  }
  if (localExamHref || isCopiedPaper) {
    const scope = new URLSearchParams({ province: region.province, examType: region.studySystem });
    if (isCopiedPaper) scope.set("view", "other");
    redirect(questionBankPath(ownerType, ownerId) + "&" + scope.toString());
  }
  redirect(questionBankPath(ownerType, ownerId));
}

export async function deleteQuestionBankPaper(formData: FormData) {
  await requireAdmin();
  const { ownerType, ownerId } = getQuestionBankOwner(formData);
  const id = String(formData.get("id") || "");
  await prisma.examPaper.findFirstOrThrow({
    where: {
      id,
      ...ownerPaperWhere(ownerType, ownerId)
    },
    select: { id: true }
  });
  await prisma.examPaper.delete({ where: { id } });
  revalidatePath("/sxjvbcontrol/question-banks");
  redirect(questionBankPath(ownerType, ownerId) + (formData.get("view") === "other" ? "&view=other" : ""));
}

export async function toggleQuestionBankPaperStatus(formData: FormData) {
  await requireAdmin();
  const { ownerType, ownerId } = getQuestionBankOwner(formData);
  const id = String(formData.get("id") || "");
  const paper = await prisma.examPaper.findFirstOrThrow({
    where: {
      id,
      ...ownerPaperWhere(ownerType, ownerId)
    },
    select: { status: true, updatedAt: true }
  });

  await prisma.examPaper.update({
    where: { id },
    data: {
      status: paper.status === "published" ? "archived" : "published",
      updatedAt: paper.updatedAt
    }
  });

  revalidatePath("/sxjvbcontrol/question-banks");
}

export async function setQuestionBankPaperNewFlag(formData: FormData) {
  await requireAdmin();
  const { ownerType, ownerId } = getQuestionBankOwner(formData);
  const id = String(formData.get("id") || "");
  const isNew = formData.get("isNew");
  if (isNew !== "true" && isNew !== "false") {
    throw new Error("新题库标记无效。");
  }

  const where = { id, ...ownerPaperWhere(ownerType, ownerId), copiedFromRegionId: { not: null } };
  const marked = isNew === "true";
  const paper = await prisma.examPaper.findFirstOrThrow({ where, select: { isNew: true, updatedAt: true } });
  if (paper.isNew !== marked) {
    const changed = await prisma.examPaper.updateMany({
      where: { ...where, isNew: !marked, updatedAt: paper.updatedAt },
      data: {
        isNew: marked,
        ...(marked ? { newBadgeVersion: { increment: 1 } } : {}),
        updatedAt: paper.updatedAt
      }
    });
    if (!changed.count) {
      const current = await prisma.examPaper.findFirstOrThrow({ where, select: { isNew: true } });
      if (current.isNew !== marked) throw new Error("题库已更新，请刷新后重试。");
    }
  }

  revalidatePath("/sxjvbcontrol/question-banks");
  revalidatePastExamLists();
}

export async function createSyllabusItem(formData: FormData) {
  await requireAdmin();
  const courseId = String(formData.get("courseId") || "");
  const parentId = String(formData.get("parentId") || "") || null;
  const [code, sortOrder] = await Promise.all([
    nextSyllabusItemCode(courseId, parentId),
    nextSyllabusItemSortOrder(courseId, parentId)
  ]);
  await prisma.syllabusItem.create({
    data: {
      courseId,
      parentId,
      code,
      title: String(formData.get("title") || "").trim(),
      description: String(formData.get("description") || "").trim() || null,
      requirement: getSyllabusRequirement(formData),
      status: getStatus(formData),
      sortOrder
    }
  });
  const path = courseDetailPath(formData);
  revalidatePath(path);
}

export async function updateSyllabusItem(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  const courseId = String(formData.get("courseId") || "");
  const current = await prisma.syllabusItem.findFirstOrThrow({
    where: { id, courseId, checkpointScope: null },
    select: { id: true, parentId: true, code: true, sortOrder: true }
  });
  const parentId = formData.has("parentId") ? String(formData.get("parentId") || "") || null : current.parentId;
  if (parentId) {
    await prisma.syllabusItem.findFirstOrThrow({
      where: { id: parentId, courseId, checkpointScope: null },
      select: { id: true }
    });
  }
  const submittedCode = String(formData.get("code") || "").trim();
  const code = formData.has("code") ? submittedCode || null : parentId === current.parentId ? current.code : await nextSyllabusItemCode(courseId, parentId);
  await prisma.syllabusItem.update({
    where: { id },
    data: {
      courseId,
      parentId,
      code,
      title: String(formData.get("title") || "").trim(),
      description: String(formData.get("description") || "").trim() || null,
      requirement: getSyllabusRequirement(formData),
      status: getStatus(formData),
      sortOrder: formData.has("sortOrder") ? Number(formData.get("sortOrder") || current.sortOrder) : current.sortOrder
    }
  });
  const path = courseDetailPath(formData);
  revalidatePath(path);
}

export async function updateSyllabusItemStatus(formData: FormData) {
  await requireAdmin();
  await prisma.syllabusItem.update({
    where: { id: String(formData.get("id") || ""), checkpointScope: null },
    data: { status: getStatus(formData) }
  });
  revalidatePath(courseDetailPath(formData));
}

export async function deleteSyllabusItem(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  const courseId = String(formData.get("courseId") || "");
  await prisma.syllabusItem.findFirstOrThrow({
    where: { id, courseId, checkpointScope: null },
    select: { id: true }
  });
  await prisma.syllabusItem.delete({ where: { id } });
  const path = courseDetailPath(formData);
  revalidatePath(path);
  redirect(path);
}

export async function createQuestionBankKnowledgeMapItem(formData: FormData) {
  await requireAdmin();
  const { ownerType, ownerId } = getQuestionBankOwner(formData);
  const courseId = String(formData.get("courseId") || "");
  const parentId = String(formData.get("parentId") || "") || null;
  const title = String(formData.get("title") || "").trim();

  if (!title) {
    throw new Error("Knowledge point title is required");
  }

  const course = await prisma.learningCourse.findFirstOrThrow({
    where: {
      id: courseId,
      courseType: ownerType,
      ...(ownerType === "public_subject" ? { publicSubjectId: ownerId } : { majorId: ownerId })
    },
    select: { id: true }
  });

  if (parentId) {
    await prisma.syllabusItem.findFirstOrThrow({
      where: { id: parentId, courseId: course.id, checkpointScope: null },
      select: { id: true }
    });
  }

  const [code, sortOrder] = await Promise.all([
    nextSyllabusItemCode(course.id, parentId),
    nextSyllabusItemSortOrder(course.id, parentId)
  ]);

  await prisma.syllabusItem.create({
    data: {
      courseId: course.id,
      parentId,
      code,
      title,
      description: String(formData.get("description") || "").trim() || null,
      requirement: null,
      status: "published",
      sortOrder
    }
  });

  revalidatePath(questionBankKnowledgeMapPath(ownerType, ownerId));
  redirect(questionBankKnowledgeMapHref(ownerType, ownerId));
}

export async function createQuestionBankKnowledgeMapOwner(formData: FormData) {
  await requireAdmin();
  const name = String(formData.get("name") || "").trim();

  if (!name) {
    throw new Error("Knowledge point name is required");
  }

  const region = await prisma.region.findFirstOrThrow({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true }
  });

  const major = await prisma.major.create({
    data: {
      name,
      status: "published",
      sortOrder: await nextQuestionBankOwnerSortOrder(),
      regions: {
        create: {
          regionId: region.id
        }
      }
    }
  });

  await ensureQuestionBankCourse("major", major.id, region.id);
  revalidatePath("/sxjvbcontrol/question-banks");
  revalidatePath(questionBankKnowledgeMapPath("major", major.id));
  redirect(questionBankKnowledgeMapHref("major", major.id));
}

export async function renameQuestionBankKnowledgeMapOwner(formData: FormData) {
  await requireAdmin();
  const { ownerType, ownerId } = getQuestionBankOwner(formData);
  const name = String(formData.get("name") || "").trim();

  if (!name) {
    throw new Error("Knowledge point name is required");
  }

  if (ownerType === "public_subject") {
    await prisma.publicSubject.update({
      where: { id: ownerId },
      data: { name }
    });
  } else {
    await prisma.major.update({
      where: { id: ownerId },
      data: { name }
    });
  }

  revalidatePath("/sxjvbcontrol/question-banks");
  revalidatePath(questionBankKnowledgeMapPath(ownerType, ownerId));
  redirect(questionBankKnowledgeMapHref(ownerType, ownerId));
}

export async function deleteQuestionBankKnowledgeMapOwner(formData: FormData) {
  await requireAdmin();
  const { ownerType, ownerId } = getQuestionBankOwner(formData);

  if (ownerType === "public_subject") {
    await prisma.publicSubject.update({
      where: { id: ownerId },
      data: { status: "archived" }
    });
  } else {
    await prisma.major.update({
      where: { id: ownerId },
      data: { status: "archived" }
    });
  }

  revalidatePath("/sxjvbcontrol/question-banks");
  revalidatePath(questionBankKnowledgeMapPath(ownerType, ownerId));
  redirect("/sxjvbcontrol/question-banks/knowledge-points");
}

export async function renameQuestionBankKnowledgeMapItem(formData: FormData) {
  await requireAdmin();
  const { ownerType, ownerId } = getQuestionBankOwner(formData);
  const id = String(formData.get("id") || "");
  const courseId = String(formData.get("courseId") || "");
  const title = String(formData.get("title") || "").trim();

  if (!title) {
    throw new Error("Knowledge point title is required");
  }

  await prisma.syllabusItem.findFirstOrThrow({
    where: {
      id,
      courseId,
      checkpointScope: null,
      course: ownerCourseWhere(ownerType, ownerId)
    },
    select: { id: true }
  });

  await prisma.syllabusItem.update({
    where: { id },
    data: { title }
  });

  revalidatePath(questionBankKnowledgeMapPath(ownerType, ownerId));
  redirect(questionBankKnowledgeMapHref(ownerType, ownerId));
}

export async function deleteQuestionBankKnowledgeMapCourse(formData: FormData) {
  await requireAdmin();
  const { ownerType, ownerId } = getQuestionBankOwner(formData);
  const courseId = String(formData.get("courseId") || "");

  await prisma.learningCourse.findFirstOrThrow({
    where: {
      id: courseId,
      courseType: ownerType,
      ...(ownerType === "public_subject" ? { publicSubjectId: ownerId } : { majorId: ownerId })
    },
    select: { id: true }
  });

  await prisma.learningCourse.delete({ where: { id: courseId } });

  revalidatePath(questionBankKnowledgeMapPath(ownerType, ownerId));
  redirect(questionBankKnowledgeMapHref(ownerType, ownerId));
}

export async function deleteQuestionBankKnowledgeMapItem(formData: FormData) {
  await requireAdmin();
  const { ownerType, ownerId } = getQuestionBankOwner(formData);
  const id = String(formData.get("id") || "");
  const courseId = String(formData.get("courseId") || "");

  await prisma.syllabusItem.findFirstOrThrow({
    where: {
      id,
      courseId,
      checkpointScope: null,
      course: ownerCourseWhere(ownerType, ownerId)
    },
    select: { id: true }
  });

  await prisma.syllabusItem.delete({ where: { id } });

  revalidatePath(questionBankKnowledgeMapPath(ownerType, ownerId));
  redirect(questionBankKnowledgeMapHref(ownerType, ownerId));
}

function buildSyllabusChapterTitle(syllabusItem: { code: string | null; title: string }) {
  return `${syllabusItem.code ? `${syllabusItem.code} ` : ""}${syllabusItem.title}`.trim();
}

async function ensureCourseChapter(courseId: string, title: string) {
  const existing = await prisma.chapter.findFirst({
    where: { courseId, title },
    select: { id: true }
  });
  if (existing) {
    return existing;
  }

  const subject = await prisma.subject.findFirstOrThrow({
    where: { province: "江苏", examType: "专转本", name: "计算机" },
    select: { id: true }
  });

  return prisma.chapter.create({
    data: {
      subjectId: subject.id,
      courseId,
      title,
      sortOrder: await nextCourseChapterSortOrder(courseId),
      status: "published"
    },
    select: { id: true }
  });
}

function normalizeQuestionBankOptionKey(value: FormDataEntryValue | string) {
  return String(value).trim().toUpperCase().replace(/[^A-Z]/g, "").slice(0, 1);
}

function getQuestionBankOptionKeys(formData: FormData) {
  const submittedKeys = formData
    .getAll("optionKey")
    .map(normalizeQuestionBankOptionKey)
    .filter((item, index, array) => alphabetOptionKeys.includes(item) && array.indexOf(item) === index)
    .sort((left, right) => alphabetOptionKeys.indexOf(left) - alphabetOptionKeys.indexOf(right));

  return submittedKeys.length > 0 ? submittedKeys : [...optionKeys];
}

function getQuestionBankChoiceOptions(formData: FormData) {
  const submittedKeys = formData.getAll("optionKey").map(normalizeQuestionBankOptionKey);
  const submittedTexts = formData.getAll("optionText").map((item) => String(item).trim());

  if (submittedTexts.length > 0) {
    const seen = new Set<string>();
    return submittedKeys
      .map((key, index) => ({
        key,
        text: submittedTexts[index] || ""
      }))
      .filter((option) => {
        if (!alphabetOptionKeys.includes(option.key) || seen.has(option.key)) {
          return false;
        }
        seen.add(option.key);
        return true;
      })
      .sort((left, right) => alphabetOptionKeys.indexOf(left.key) - alphabetOptionKeys.indexOf(right.key));
  }

  return getQuestionBankOptionKeys(formData).map((key) => ({
    key,
    text: String(formData.get(`option${key}`) || "").trim()
  }));
}

function getQuestionBankChoiceAnswers(formData: FormData, options: QuestionOption[]) {
  const optionKeySet = new Set(options.map((option) => option.key));
  return formData
    .getAll("answer")
    .map((item) => String(item).trim())
    .filter((item, index, array) => optionKeySet.has(item) && array.indexOf(item) === index)
    .sort((left, right) => alphabetOptionKeys.indexOf(left) - alphabetOptionKeys.indexOf(right));
}

const trueFalseOptions: QuestionOption[] = [
  { key: "A", text: "正确" },
  { key: "B", text: "错误" }
];

function getFillBlankAnswers(formData: FormData) {
  return formData
    .getAll("answer")
    .map((item) => String(item).trim())
    .filter(Boolean);
}

function getRichTextAnswer(formData: FormData) {
  const answer = String(formData.get("answer") || "").trim();
  return answer ? [answer] : [];
}

function getQuestionBankQuestionPayload(formData: FormData, type: QuestionBankEditableQuestionType) {
  const stem = String(formData.get("stem") || "").trim();

  if (type === "true_false") {
    const answer = String(formData.get("answer") || "").trim();
    return {
      stem,
      options: trueFalseOptions,
      answers: answer === "A" || answer === "B" ? [answer] : []
    };
  }

  if (type === "fill_blank") {
    return {
      stem,
      options: [],
      answers: getFillBlankAnswers(formData)
    };
  }

  if (isQuestionBankRichAnswerQuestionType(type)) {
    return {
      stem,
      options: [],
      answers: getRichTextAnswer(formData)
    };
  }

  const options = getQuestionBankChoiceOptions(formData);
  return {
    stem,
    options,
    answers: getQuestionBankChoiceAnswers(formData, options)
  };
}

function validateQuestionBankQuestion({
  stem,
  options,
  answers,
  type
}: {
  stem: string;
  options: QuestionOption[];
  answers: string[];
  type: QuestionBankEditableQuestionType;
}) {
  if (!stem) {
    throw new Error("Question stem is required");
  }
  if (isQuestionBankChoiceQuestionType(type) && options.some((option) => !option.text)) {
    throw new Error("Choice options are required");
  }
  if (type === "single_choice" && answers.length !== 1) {
    throw new Error("Single choice answer is required");
  }
  if (type === "multiple_choice" && answers.length < 2) {
    throw new Error("Multiple choice answers are required");
  }
  if (type === "true_false" && answers.length !== 1) {
    throw new Error("True false answer is required");
  }
  if (type === "fill_blank" && answers.length < 1) {
    throw new Error("Fill blank answer is required");
  }
  if (isQuestionBankRichAnswerQuestionType(type) && type !== "material_analysis" && answers.length < 1) {
    throw new Error("Rich answer question answer is required");
  }
}

async function createQuestionBankQuestion(formData: FormData, type: QuestionBankEditableQuestionType) {
  await requireAdmin();
  const paperId = String(formData.get("paperId") || "");
  const { stem, options, answers } = getQuestionBankQuestionPayload(formData, type);

  validateQuestionBankQuestion({ stem, options, answers, type });

  const paper = await prisma.examPaper.findUniqueOrThrow({
    where: { id: paperId },
    select: {
      id: true,
      title: true,
      year: true
    }
  });
  const question = await prisma.question.create({
    data: {
      type,
      stem,
      options,
      answer: answers,
      analysis: String(formData.get("analysis") || "").trim(),
      showAnalysis: formData.get("showAnalysis") === "on",
      fillBlankScored: type === "fill_blank" && formData.get("fillBlankScored") === "on",
      source: paper.title,
      sourceType: "manual",
      sourceYear: paper.year,
      difficulty: "medium",
      status: "published"
    },
    select: { id: true }
  });

  await prisma.examPaperQuestion.create({
    data: {
      paperId: paper.id,
      questionId: question.id,
      sortOrder: await nextExamPaperQuestionSortOrder(paper.id)
    }
  });
  await touchQuestionBankPaper(paper.id);

  revalidatePath(`/sxjvbcontrol/question-banks/${paper.id}`);
  redirect(`/sxjvbcontrol/question-banks/${paper.id}`);
}

export async function createQuestionBankSingleChoiceQuestion(formData: FormData) {
  await createQuestionBankQuestion(formData, "single_choice");
}

export async function createQuestionBankMultipleChoiceQuestion(formData: FormData) {
  await createQuestionBankQuestion(formData, "multiple_choice");
}

export async function createQuestionBankTrueFalseQuestion(formData: FormData) {
  await createQuestionBankQuestion(formData, "true_false");
}

export async function createQuestionBankFillBlankQuestion(formData: FormData) {
  await createQuestionBankQuestion(formData, "fill_blank");
}

export async function createQuestionBankCalculationQuestion(formData: FormData) {
  await createQuestionBankQuestion(formData, "calculation");
}

export async function createQuestionBankProofQuestion(formData: FormData) {
  await createQuestionBankQuestion(formData, "proof");
}

export async function createQuestionBankComprehensiveQuestion(formData: FormData) {
  await createQuestionBankQuestion(formData, "comprehensive");
}

export async function createQuestionBankTypedQuestion(formData: FormData) {
  const type = String(formData.get("questionType") || "");
  if (!isQuestionBankEditableQuestionType(type)) {
    throw new Error("Unsupported question type");
  }

  await createQuestionBankQuestion(formData, type);
}

export async function updateQuestionBankQuestion(formData: FormData) {
  await requireAdmin();
  const paperId = String(formData.get("paperId") || "");
  const paperQuestionId = String(formData.get("paperQuestionId") || "");
  const type = String(formData.get("questionType") || "");

  if (!isQuestionBankEditableQuestionType(type)) {
    throw new Error("Unsupported question type");
  }

  const { stem, options, answers } = getQuestionBankQuestionPayload(formData, type);
  validateQuestionBankQuestion({ stem, options, answers, type });
  const analysis = String(formData.get("analysis") || "").trim();
  const showAnalysis = formData.get("showAnalysis") === "on";
  const fillBlankScored = type === "fill_blank" && formData.get("fillBlankScored") === "on";

  const paperQuestion = await prisma.examPaperQuestion.findFirstOrThrow({
    where: {
      id: paperQuestionId,
      paperId
    },
    select: {
      questionId: true,
      paperId: true
    }
  });

  await prisma.question.update({
    where: { id: paperQuestion.questionId },
    data: {
      type,
      stem,
      options,
      answer: answers,
      analysis,
      showAnalysis,
      fillBlankScored
    }
  });
  await touchQuestionBankPaper(paperQuestion.paperId);

  revalidatePath("/sxjvbcontrol/question-banks");
  return {
    paperQuestionId,
    type,
    stem,
    options,
    answer: answers,
    analysis,
    showAnalysis,
    fillBlankScored
  };
}

export async function updateQuestionBankQuestionType(formData: FormData) {
  await requireAdmin();
  const paperId = String(formData.get("paperId") || "");
  const paperQuestionId = String(formData.get("paperQuestionId") || "");
  const type = String(formData.get("questionType") || "");

  if (!isQuestionBankEditableQuestionType(type)) {
    throw new Error("Unsupported question type");
  }

  const paperQuestion = await prisma.examPaperQuestion.findFirstOrThrow({
    where: {
      id: paperQuestionId,
      paperId
    },
    select: {
      questionId: true,
      paperId: true
    }
  });

  await prisma.question.update({
    where: { id: paperQuestion.questionId },
    data: { type, fillBlankScored: false }
  });

  revalidatePath(`/sxjvbcontrol/question-banks/${paperQuestion.paperId}`);
}

export async function updateQuestionBankQuestionTypeConfig(formData: FormData) {
  await requireAdmin();
  const paperId = String(formData.get("paperId") || "");
  const config = parseQuestionBankQuestionTypeConfig(JSON.parse(String(formData.get("config") || "null")));

  if (!config) {
    throw new Error("At least one question type is required");
  }

  await prisma.examPaper.update({
    where: { id: paperId },
    data: { questionTypeConfig: config }
  });

  revalidatePath(`/sxjvbcontrol/question-banks/${paperId}`);
}

export async function updateQuestionBankChoiceQuestion(formData: FormData) {
  await updateQuestionBankQuestion(formData);
}

export async function deleteQuestionBankPaperQuestion(formData: FormData) {
  await requireAdmin();
  const paperId = String(formData.get("paperId") || "");
  const paperQuestionId = String(formData.get("paperQuestionId") || "");
  const paperQuestion = await prisma.examPaperQuestion.findFirstOrThrow({
    where: {
      id: paperQuestionId,
      paperId
    },
    select: {
      questionId: true,
      paperId: true
    }
  });

  await prisma.$transaction(async (tx) => {
    await tx.chapterChallengeQuestion.deleteMany({
      where: { questionId: paperQuestion.questionId }
    });
    await tx.question.delete({
      where: { id: paperQuestion.questionId }
    });
  });
  await touchQuestionBankPaper(paperQuestion.paperId);

  revalidatePath(`/sxjvbcontrol/question-banks/${paperQuestion.paperId}`);
  redirect(`/sxjvbcontrol/question-banks/${paperQuestion.paperId}`);
}

export async function reorderQuestionBankPaperQuestions(formData: FormData) {
  await requireAdmin();
  const paperId = String(formData.get("paperId") || "");
  const submittedOrder = String(formData.get("order") || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  const currentLinks = await prisma.examPaperQuestion.findMany({
    where: { paperId },
    select: { id: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
  });
  const currentIds = new Set(currentLinks.map((item) => item.id));
  const nextOrder = [
    ...submittedOrder.filter((id, index, array) => currentIds.has(id) && array.indexOf(id) === index),
    ...currentLinks.map((item) => item.id).filter((id) => !submittedOrder.includes(id))
  ];

  await prisma.$transaction(
    nextOrder.map((id, index) =>
      prisma.examPaperQuestion.update({
        where: { id },
        data: { sortOrder: index + 1 }
      })
    )
  );

  revalidatePath(`/sxjvbcontrol/question-banks/${paperId}`);
}

export async function createCourseKnowledgePoint(formData: FormData) {
  await requireAdmin();
  const courseId = String(formData.get("courseId") || "");
  const syllabusItemId = String(formData.get("syllabusItemId") || "");
  const syllabusItem = await prisma.syllabusItem.findFirstOrThrow({
    where: { id: syllabusItemId, courseId, checkpointScope: null },
    select: { id: true, code: true, title: true }
  });
  const chapterTitle = String(formData.get("chapterTitle") || "").trim() || buildSyllabusChapterTitle(syllabusItem);
  const chapter = await ensureCourseChapter(courseId, chapterTitle);

  await prisma.knowledgePoint.create({
    data: {
      chapterId: chapter.id,
      syllabusItemId,
      title: String(formData.get("title") || "").trim(),
      summary: String(formData.get("summary") || "").trim(),
      content: String(formData.get("content") || "").trim(),
      sortOrder: await nextKnowledgePointSortOrder(chapter.id, syllabusItemId),
      estimatedMinutes: Number(formData.get("estimatedMinutes") || 8),
      status: getStatus(formData)
    }
  });
  const path = courseDetailPath(formData);
  revalidatePath(path);
  redirect(path);
}

export async function updateCourseKnowledgePoint(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  const courseId = String(formData.get("courseId") || "");
  const syllabusItemId = String(formData.get("syllabusItemId") || "") || null;

  if (syllabusItemId) {
    await prisma.syllabusItem.findFirstOrThrow({
      where: { id: syllabusItemId, courseId, checkpointScope: null },
      select: { id: true }
    });
  }
  await prisma.knowledgePoint.findFirstOrThrow({
    where: { id, chapter: { courseId } },
    select: { id: true }
  });

  await prisma.knowledgePoint.update({
    where: { id },
    data: {
      syllabusItemId,
      title: String(formData.get("title") || "").trim(),
      summary: String(formData.get("summary") || "").trim(),
      content: String(formData.get("content") || "").trim(),
      sortOrder: Number(formData.get("sortOrder") || 0),
      estimatedMinutes: Number(formData.get("estimatedMinutes") || 8),
      status: getStatus(formData)
    }
  });
  const path = courseDetailPath(formData);
  revalidatePath(path);
  redirect(path);
}

export async function updateCourseKnowledgePointStatus(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  const courseId = String(formData.get("courseId") || "");
  await prisma.knowledgePoint.findFirstOrThrow({
    where: { id, chapter: { courseId } },
    select: { id: true }
  });
  await prisma.knowledgePoint.update({
    where: { id },
    data: { status: getStatus(formData) }
  });
  revalidatePath(courseDetailPath(formData));
}

export async function createChapter(formData: FormData) {
  await requireAdmin();
  const subject = await prisma.subject.findFirstOrThrow({
    where: { province: "江苏", examType: "专转本", name: "计算机" }
  });
  await prisma.chapter.create({
    data: {
      subjectId: subject.id,
      title: String(formData.get("title") || "").trim(),
      sortOrder: Number(formData.get("sortOrder") || 0),
      status: getStatus(formData)
    }
  });
  revalidatePath("/sxjvbcontrol/chapters");
  redirect("/sxjvbcontrol/chapters");
}

export async function updateChapterStatus(formData: FormData) {
  await requireAdmin();
  await prisma.chapter.update({
    where: { id: String(formData.get("id")) },
    data: { status: getStatus(formData) }
  });
  revalidatePath("/sxjvbcontrol/chapters");
}

export async function updateChapter(formData: FormData) {
  await requireAdmin();
  await prisma.chapter.update({
    where: { id: String(formData.get("id")) },
    data: {
      title: String(formData.get("title") || "").trim(),
      sortOrder: Number(formData.get("sortOrder") || 0),
      status: getStatus(formData)
    }
  });
  revalidatePath("/sxjvbcontrol/chapters");
  redirect("/sxjvbcontrol/chapters");
}

export async function createKnowledgePoint(formData: FormData) {
  await requireAdmin();
  await prisma.knowledgePoint.create({
    data: {
      chapterId: String(formData.get("chapterId")),
      title: String(formData.get("title") || "").trim(),
      summary: String(formData.get("summary") || "").trim(),
      content: String(formData.get("content") || "").trim(),
      sortOrder: Number(formData.get("sortOrder") || 0),
      estimatedMinutes: Number(formData.get("estimatedMinutes") || 8),
      status: getStatus(formData)
    }
  });
  revalidatePath("/sxjvbcontrol/knowledge-points");
  redirect("/sxjvbcontrol/knowledge-points");
}

export async function updateKnowledgePointStatus(formData: FormData) {
  await requireAdmin();
  await prisma.knowledgePoint.update({
    where: { id: String(formData.get("id")) },
    data: { status: getStatus(formData) }
  });
  revalidatePath("/sxjvbcontrol/knowledge-points");
}

export async function updateKnowledgePoint(formData: FormData) {
  await requireAdmin();
  await prisma.knowledgePoint.update({
    where: { id: String(formData.get("id")) },
    data: {
      chapterId: String(formData.get("chapterId")),
      title: String(formData.get("title") || "").trim(),
      summary: String(formData.get("summary") || "").trim(),
      content: String(formData.get("content") || "").trim(),
      sortOrder: Number(formData.get("sortOrder") || 0),
      estimatedMinutes: Number(formData.get("estimatedMinutes") || 8),
      status: getStatus(formData)
    }
  });
  revalidatePath("/sxjvbcontrol/knowledge-points");
  redirect("/sxjvbcontrol/knowledge-points");
}

export async function createQuestion(formData: FormData) {
  await requireAdmin();
  const type = getQuestionType(formData);
  const knowledgePointId = String(formData.get("knowledgePointId"));
  const knowledgePoint = await prisma.knowledgePoint.findUniqueOrThrow({
    where: { id: knowledgePointId },
    select: { syllabusItemId: true }
  });
  await prisma.question.create({
    data: {
      knowledgePointId,
      syllabusItemId: knowledgePoint.syllabusItemId,
      type,
      stem: String(formData.get("stem") || "").trim(),
      options: buildQuestionOptions(formData),
      answer: buildQuestionAnswer(formData, type),
      analysis: String(formData.get("analysis") || "").trim(),
      source: String(formData.get("source") || "人工录入").trim(),
      difficulty: String(formData.get("difficulty") || "medium") as Difficulty,
      status: getStatus(formData)
    }
  });
  revalidatePath("/sxjvbcontrol/questions");
  redirect(`/sxjvbcontrol/questions?knowledgePointId=${encodeURIComponent(knowledgePointId)}`);
}

export async function updateQuestion(formData: FormData) {
  await requireAdmin();
  const type = getQuestionType(formData);
  const knowledgePointId = String(formData.get("knowledgePointId"));
  const knowledgePoint = await prisma.knowledgePoint.findUniqueOrThrow({
    where: { id: knowledgePointId },
    select: { syllabusItemId: true }
  });
  await prisma.question.update({
    where: { id: String(formData.get("id")) },
    data: {
      knowledgePointId,
      syllabusItemId: knowledgePoint.syllabusItemId,
      type,
      stem: String(formData.get("stem") || "").trim(),
      options: buildQuestionOptions(formData),
      answer: buildQuestionAnswer(formData, type),
      analysis: String(formData.get("analysis") || "").trim(),
      source: String(formData.get("source") || "人工录入").trim(),
      difficulty: String(formData.get("difficulty") || "medium") as Difficulty,
      status: getStatus(formData)
    }
  });
  revalidatePath("/sxjvbcontrol/questions");
  redirect("/sxjvbcontrol/questions");
}

export async function updateQuestionStatus(formData: FormData) {
  await requireAdmin();
  await prisma.question.update({
    where: { id: String(formData.get("id")) },
    data: { status: getStatus(formData) }
  });
  revalidatePath("/sxjvbcontrol/questions");
}
