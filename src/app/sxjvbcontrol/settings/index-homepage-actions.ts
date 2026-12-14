"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getHomepagePastExamCatalog, listIndexPastExamGroups } from "@/app/_homepage/homepage-past-exam-data";
import { requireAdmin } from "@/lib/auth";
import { HomepageMediaError, prepareHomepageMedia } from "@/lib/homepage-media";
import {
  getIndexFeaturedPaperIds, indexDefaults, indexImageUrl, indexSectionSchemas, indexSections, indexSettingKey, isIndexUploadSlot, readIndexSection,
  type IndexConfig, type IndexSection
} from "@/lib/index-homepage-config";
import { indexCommunityStudentWhere, listIndexBuddyProjects, listIndexCourseRegions } from "@/lib/index-homepage";
import { prisma } from "@/lib/prisma";

class InvalidIndexSetting extends Error {}

export async function searchIndexCommunityStudents(query: string) {
  await requireAdmin();
  const term = typeof query === "string" ? query.trim() : "";
  if (!term || term.length > 80) return [];
  // Match these characters literally rather than as PostgreSQL LIKE wildcards.
  const keyword = term.replace(/[\\%_]/g, "\\$&");
  const accounts = await prisma.user.findMany({
    where: {
      ...indexCommunityStudentWhere,
      OR: [
        { username: { contains: keyword, mode: "insensitive" } },
        { studentProfile: { is: { nickname: { contains: keyword, mode: "insensitive" } } } }
      ]
    },
    orderBy: { username: "asc" },
    take: 30,
    select: { id: true, username: true, studentProfile: { select: { nickname: true } } }
  });
  return accounts.map(({ id, username, studentProfile }) => ({ id, username, nickname: studentProfile?.nickname || username }));
}

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function list(form: FormData, name: string) {
  return [...new Set(form.getAll(name).map((value) => {
    if (typeof value !== "string") throw new InvalidIndexSetting();
    return value;
  }))];
}

function subtitle(form: FormData) {
  const value = form.get("subtitle");
  if (typeof value !== "string") throw new InvalidIndexSetting();
  return value;
}

type Upload = { slot: string; body: Buffer; contentType: string };

async function uploadImage(form: FormData, input: string, prefix: string, uploads: Upload[]) {
  const file = form.get(input);
  if (!(file instanceof File) || !file.size) return "";
  if (file.type.startsWith("video/") || /\.mp4$/i.test(file.name)) throw new HomepageMediaError("homepage-media-invalid");
  const media = await prepareHomepageMedia(file);
  const slot = `index-${prefix}-${randomUUID()}`;
  uploads.push({ slot, ...media });
  return slot;
}

function imageSlots(section: IndexSection, value: IndexConfig[IndexSection]) {
  if (section === "header") return [(value as IndexConfig["header"]).logo].filter(Boolean);
  if (section === "hero" || section === "community") return (value as IndexConfig["hero"]).images.map(({ slot }) => slot);
  if (section === "courses") return (value as IndexConfig["courses"]).cards.flatMap(({ iconSlot }) => iconSlot ? [iconSlot] : []);
  if (section === "footer") {
    const footer = value as IndexConfig["footer"];
    return [footer.wechatImage, footer.logo].filter(Boolean);
  }
  return [];
}

async function parseSection(form: FormData, section: IndexSection, uploads: Upload[]) {
  switch (section) {
    case "header": {
      const newLogo = await uploadImage(form, "logoFile", "header", uploads);
      return {
        theme: field(form, "theme"), brand: field(form, "brand"), login: field(form, "login"), register: field(form, "register"),
        nav: form.getAll("nav").map((value) => typeof value === "string" ? value : ""),
        browserTitle: field(form, "browserTitle"),
        metaDescription: field(form, "metaDescription"),
        logo: newLogo || (form.has("resetLogo") ? "" : field(form, "logo"))
      };
    }
    case "hero":
    case "community": {
      const images = [];
      for (const row of list(form, "mediaRow")) {
        const uploaded = await uploadImage(form, `file-${row}`, section, uploads);
        const slot = uploaded || field(form, `slot-${row}`);
        images.push({ slot, alt: section === "community" ? "" : field(form, `alt-${row}`) });
      }
      const carousel = { seconds: field(form, "seconds"), images };
      if (section === "hero") return carousel;
      const memberIds = form.getAll("communityMemberId");
      const reasons = form.getAll("communityMemberReason");
      if (memberIds.length !== reasons.length) throw new InvalidIndexSetting();
      const members = memberIds.map((userId, index) => ({ userId, reason: reasons[index] }));
      return { ...carousel, title: field(form, "title"), subtitle: subtitle(form), membersTitle: field(form, "membersTitle"), members };
    }
    case "courses": {
      const items = list(form, "courseRow").flatMap((row) => {
        const key = field(form, `course-${row}`);
        return key ? [{ slot: Number(row), key, description: field(form, `description-${row}`) }] : [];
      });
      const keys = new Set((await listIndexCourseRegions()).flatMap(({ courses }) => courses.map(({ key }) => key)));
      if (new Set(items.map(({ key }) => key)).size !== items.length ||
          new Set(items.map(({ slot }) => slot)).size !== items.length ||
          items.some(({ key }) => !keys.has(key))) throw new InvalidIndexSetting();
      const cards = [];
      for (const card of items) {
        const uploaded = await uploadImage(form, `courseIcon-${card.slot}`, "course", uploads);
        const iconSlot = uploaded || (form.has(`resetCourseIcon-${card.slot}`) ? "" : undefined);
        cards.push({ ...card, iconSlot });
      }
      return { title: field(form, "title"), subtitle: subtitle(form), cards };
    }
    case "papers": {
      const paperIds = list(form, "papers");
      if (paperIds.length) {
        const catalog = await getHomepagePastExamCatalog();
        const available = new Set(catalog.flatMap(({ publicSubjects, majors }) =>
          [...publicSubjects, ...majors].flatMap(({ papers }) => papers.map(({ id }) => id))
        ));
        if (paperIds.some((id) => !available.has(id))) throw new InvalidIndexSetting();
      }
      return { title: field(form, "title"), subtitle: subtitle(form), paperIds };
    }
    case "buddy": {
      const selected = list(form, "buddy");
      const available = new Set((await listIndexBuddyProjects(selected)).map(({ key }) => key));
      if (selected.some((key) => !available.has(key))) throw new InvalidIndexSetting();
      return { title: field(form, "title"), subtitle: subtitle(form), projectKeys: selected };
    }
    case "policies": {
      const featuredArticleId = field(form, "featuredArticleId");
      if (featuredArticleId && !await prisma.policyPublication.findFirst({
        where: { articleId: featuredArticleId, isPublished: true }, select: { articleId: true }
      })) throw new InvalidIndexSetting();
      return { title: field(form, "title"), subtitle: subtitle(form), featuredArticleId };
    }
    case "footer": {
      const newWechat = await uploadImage(form, "wechatFile", "wechat", uploads);
      const newLogo = await uploadImage(form, "logoFile", "logo", uploads);
      const wechatMode = field(form, "wechatMode");
      return {
        theme: field(form, "theme"), brand: field(form, "brand"), description: field(form, "description"),
        contactTitle: field(form, "contactTitle"), emailLabel: field(form, "emailLabel"), email: field(form, "email"), phone: field(form, "phone"),
        wechatTitle: field(form, "wechatTitle"),
        wechatImage: newWechat || (wechatMode === "default" ? "wechat-default" : wechatMode === "none" ? "" : field(form, "wechatImage")),
        logo: newLogo || (form.has("resetLogo") ? "" : field(form, "logo")),
        showLogo: form.has("showLogo"), bottomBrand: field(form, "bottomBrand"), icp: field(form, "icp"), icpUrl: field(form, "icpUrl")
      };
    }
  }
}

export async function saveIndexHomepageSection(form: FormData) {
  await requireAdmin();
  const section = indexSections.find(({ key }) => key === form.get("section"))?.key;
  const path = `/sxjvbcontrol/settings?tab=homepage&homeSection=${section ?? "header"}`;
  if (!section) redirect(`${path}&error=index-settings-invalid`);

  try {
    const uploads: Upload[] = [];
    const parsed = indexSectionSchemas[section].safeParse(await parseSection(form, section, uploads));
    if (!parsed.success) throw new InvalidIndexSetting();
    await prisma.$transaction(async (tx) => {
      // The settings row serializes replacement and removal of this section's images.
      const { homepageContent } = await tx.systemSetting.upsert({
        where: { id: "default" },
        create: { id: "default" },
        update: { updatedAt: new Date() },
        select: { homepageContent: true }
      });
      const previous = readIndexSection(homepageContent, section) ?? indexDefaults[section];
      let next: IndexConfig[IndexSection] = parsed.data;
      if (section === "community") {
        const { members } = parsed.data as IndexConfig["community"];
        if (members.length) {
          const eligibleCount = await tx.user.count({
            where: { ...indexCommunityStudentWhere, id: { in: members.map(({ userId }) => userId) } }
          });
          if (eligibleCount !== members.length) throw new InvalidIndexSetting();
        }
      }
      if (section === "courses") {
        const courses = parsed.data as IndexConfig["courses"];
        const oldCards = (previous as IndexConfig["courses"]).cards;
        // An omitted icon change keeps the latest icon for the same card and course.
        next = { ...courses, cards: courses.cards.map((card) => {
          const previousIcon = oldCards.find(({ slot, key }) => slot === card.slot && key === card.key)?.iconSlot;
          return { ...card, iconSlot: (card.iconSlot ?? previousIcon) || undefined };
        }) };
      }
      if (section === "papers") {
        const { paperIds } = parsed.data as IndexConfig["papers"];
        const oldPapers = previous as IndexConfig["papers"];
        // Keep links working for papers that were visible under a legacy course selection.
        const previouslyFeatured = "legacyCourseKeys" in oldPapers
          ? getIndexFeaturedPaperIds(oldPapers, listIndexPastExamGroups(await getHomepagePastExamCatalog(tx)))
          : oldPapers.paperIds;
        await tx.examPaper.updateMany({
          where: {
            id: { in: [...new Set([...previouslyFeatured, ...paperIds])] },
            paperType: "real_exam", isCrossRegionCopy: false, publicDetailPublished: false
          },
          data: { publicDetailPublished: true }
        });
      }
      const previousSlots = imageSlots(section, previous);
      const slots = new Set(imageSlots(section, next));
      const knownSlots = new Set([
        ...previousSlots, ...imageSlots(section, indexDefaults[section]), ...uploads.map(({ slot }) => slot)
      ]);
      if ([...slots].some((slot) => !knownSlots.has(slot) || !indexImageUrl(slot))) throw new InvalidIndexSetting();
      if (uploads.length) await tx.homepageImage.createMany({ data: uploads });
      const patch = JSON.stringify({ [indexSettingKey(section)]: next });
      await tx.$executeRaw`
        UPDATE "system_settings"
        SET "homepageContent" = "homepageContent" || CAST(${patch} AS jsonb), "updatedAt" = CURRENT_TIMESTAMP
        WHERE "id" = 'default'
      `;
      const removed = previousSlots.filter((slot) => isIndexUploadSlot(slot) && !slots.has(slot));
      if (removed.length) await tx.homepageImage.deleteMany({ where: { slot: { in: removed } } });
    });
  } catch (error) {
    if (error instanceof HomepageMediaError) redirect(`${path}&error=${error.code}`);
    if (error instanceof InvalidIndexSetting) redirect(`${path}&error=index-settings-invalid`);
    throw error;
  }

  revalidatePath("/index");
  revalidatePath("/homepage");
  if (section === "header") revalidatePath("/policies", "layout");
  if (section === "papers") revalidatePath("/sitemap.xml");
  revalidatePath("/sxjvbcontrol/settings");
  redirect(`${path}&notice=index-settings-saved`);
}
