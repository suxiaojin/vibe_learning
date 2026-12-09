import type { Prisma } from "@prisma/client";
import { getSystemSettings } from "@/lib/system-settings";
import { prisma } from "@/lib/prisma";
import { getRegionMajorName } from "@/lib/region-major-name";
import { indexCourseKey, indexDefaults, readIndexSection, type IndexConfig } from "@/lib/index-homepage-config";

export async function getIndexConfig(): Promise<IndexConfig> {
  const [row, { customerServiceEmail }] = await Promise.all([
    prisma.systemSetting.findUnique({ where: { id: "default" }, select: { homepageContent: true } }),
    getSystemSettings(["customerServiceEmail"])
  ]);
  const content = row?.homepageContent;
  return {
    header: readIndexSection(content, "header") ?? indexDefaults.header,
    hero: readIndexSection(content, "hero") ?? indexDefaults.hero,
    courses: readIndexSection(content, "courses") ?? indexDefaults.courses,
    papers: readIndexSection(content, "papers") ?? indexDefaults.papers,
    buddy: readIndexSection(content, "buddy") ?? indexDefaults.buddy,
    community: readIndexSection(content, "community") ?? indexDefaults.community,
    policies: readIndexSection(content, "policies") ?? indexDefaults.policies,
    footer: readIndexSection(content, "footer") ?? { ...indexDefaults.footer, email: customerServiceEmail }
  };
}

export const indexCommunityStudentWhere = { role: "student", status: "active" } satisfies Prisma.UserWhereInput;

export async function listIndexCommunityMembers(members: IndexConfig["community"]["members"]) {
  if (!members.length) return [];
  const users = await prisma.user.findMany({
    where: { ...indexCommunityStudentWhere, id: { in: members.map(({ userId }) => userId) } },
    select: {
      id: true,
      username: true,
      studentProfile: {
        select: {
          nickname: true, avatarImage: true, avatarColor: true, regionId: true,
          region: { select: { name: true } },
          major: { select: { name: true, regions: { select: { regionId: true, displayName: true } } } }
        }
      }
    }
  });
  const byId = new Map(users.map((user) => [user.id, user]));
  return members.flatMap(({ userId, reason }) => {
    const user = byId.get(userId);
    if (!user) return [];
    const profile = user.studentProfile;
    return [{
      id: user.id,
      nickname: profile?.nickname || user.username,
      avatarImage: profile?.avatarImage,
      avatarColor: profile?.avatarColor,
      regionMajor: [profile?.region?.name, getRegionMajorName(profile)].filter(Boolean).join(" · "),
      reason
    }];
  });
}

export async function listIndexCourseRegions(regionIds?: string[]) {
  const regions = await prisma.region.findMany({
    where: { status: "active", ...(regionIds ? { id: { in: regionIds } } : {}) },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true, name: true, province: true, studySystem: true,
      publicSubjects: {
        where: { publicSubject: { status: "published" } },
        orderBy: [{ publicSubject: { sortOrder: "asc" } }, { publicSubject: { name: "asc" } }],
        select: { publicSubject: { select: { id: true, name: true } } }
      },
      majors: {
        where: { major: { status: "published" } },
        orderBy: [{ major: { sortOrder: "asc" } }, { major: { name: "asc" } }],
        select: { displayName: true, major: { select: { id: true, name: true } } }
      }
    }
  });
  return regions.map(({ publicSubjects, majors, ...region }) => ({
    ...region,
    courses: [
      ...publicSubjects.map(({ publicSubject }) => ({
        key: indexCourseKey(region.id, "public", publicSubject.id), name: publicSubject.name, kind: "公共课"
      })),
      ...majors.map(({ major, displayName }) => ({
        key: indexCourseKey(region.id, "major", major.id), name: displayName || major.name, kind: "专业课"
      }))
    ]
  })).filter(({ courses }) => courses.length);
}

export type IndexCourseRegions = Awaited<ReturnType<typeof listIndexCourseRegions>>;

const publicPdfAiProjects = {
  visibility: "public", deletedAt: null, canonicalProjectId: null,
  AND: [
    { OR: [
      { status: "ready" },
      { partProjects: { some: { deletedAt: null } }, learningReadyAt: { not: null }, tasks: { some: { type: "generate_cards", status: "succeeded" } } }
    ] },
    { OR: [{ sourceType: "pdf" }, { sources: { some: { sourceType: "pdf" } } }] }
  ]
} satisfies Prisma.AiStudyProjectWhereInput;

export async function listIndexBuddyProjects(keys?: string[]) {
  const selectedIds = (kind: string) => keys?.filter((key) => key.startsWith(`${kind}:`)).map((key) => key.slice(kind.length + 1));
  const officialIds = selectedIds("official");
  const aiIds = selectedIds("ai");
  const [official, ai] = await Promise.all([
    officialIds?.length === 0 ? [] : prisma.officialStudyMaterial.findMany({
      where: { visibility: "public", fileStatus: "ready", fileType: "pdf", deletedAt: null, ...(officialIds ? { id: { in: officialIds } } : {}) },
      orderBy: [{ sortOrder: "desc" }, { createdAt: "desc" }], select: { id: true, title: true }
    }),
    aiIds?.length === 0 ? [] : prisma.aiStudyProject.findMany({
      where: { ...publicPdfAiProjects, ...(aiIds ? { id: { in: aiIds } } : {}) },
      orderBy: { createdAt: "desc" }, select: { id: true, title: true }
    })
  ]);
  return [
    ...official.map(({ id, title }) => ({ key: `official:${id}`, title, group: "官方项目", href: `/study-buddy/materials/${encodeURIComponent(id)}` })),
    ...ai.map(({ id, title }) => ({ key: `ai:${id}`, title, group: "AI项目", href: `/study-buddy/${encodeURIComponent(id)}` }))
  ];
}
