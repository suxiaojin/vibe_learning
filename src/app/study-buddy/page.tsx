import { AlertTriangle } from "lucide-react";
import { StudyMaterialImporter } from "@/components/ai-study/pdf-upload-form";
import { AiStudyProjectSection, type AiStudyProjectSectionItem } from "@/components/ai-study/project-section";
import type { OfficialStudyMaterialCardItem } from "@/components/ai-study/official-study-material-card";
import { StudyBuddyHeroTitle } from "@/components/ai-study/study-buddy-hero-title";
import { StudentSidebar } from "@/components/student-sidebar";
import { getCurrentUser } from "@/lib/auth";
import { hasCompletedFoundationProfile } from "@/lib/foundation";
import { listAiStudyProjects, listGuestPublicAiStudyProjects, listPublicAiStudyProjects } from "@/lib/ai-study";
import { listPublicOfficialStudyMaterials } from "@/lib/official-study-materials";
import { getSystemSettings } from "@/lib/system-settings";
import { prisma } from "@/lib/prisma";
import { groupCompletedOwnedAiStudyProjects, groupPublicAiStudyProjects, originalAiStudyProjectTitle } from "@/lib/ai-study-public-catalog";

const errorMessages: Record<string, string> = {
  create_failed: "项目创建失败，请稍后重试。",
  pdf_upload_failed: "PDF 上传失败，请稍后重试。",
  delete_failed: "项目删除失败，请稍后重试。"
};

type PersonalProject = Awaited<ReturnType<typeof listAiStudyProjects>>[number];
type PublicProject = Awaited<ReturnType<typeof listPublicAiStudyProjects>>[number];
type StudyProject = PersonalProject | PublicProject;
type OfficialMaterial = Pick<Awaited<ReturnType<typeof listPublicOfficialStudyMaterials>>[number],
  "id" | "title" | "description" | "tag" | "diamondPrice" | "fileType" | "fileSizeBytes">;

export default async function StudyBuddyPage({
  searchParams
}: {
  searchParams?: Promise<{ error?: string }>;
}) {
  const user = await getCurrentUser();
  const completed = user ? await hasCompletedFoundationProfile(user.id) : false;
  const params = await searchParams;
  const [settings, projects, publicProjects, guestProjects, officialMaterials] = await Promise.all([
    getSystemSettings([
      "studyBuddyHeroImageUrl",
      "studyBuddyHeroTitle",
      "studyBuddyHeroEffect",
      "studyBuddyHeroTypeSpeedMs"
    ]),
    user ? listAiStudyProjects(user.id) : [],
    user ? listPublicAiStudyProjects() : [],
    user ? [] : listGuestPublicAiStudyProjects(),
    user && completed ? listPublicOfficialStudyMaterials({ userId: user.id }) : prisma.officialStudyMaterial.findMany({
      where: { visibility: "public", fileStatus: "ready", deletedAt: null },
      orderBy: [{ sortOrder: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }],
      select: { id: true, title: true, description: true, tag: true, diamondPrice: true, fileType: true, fileSizeBytes: true }
    })
  ]);
  const error = params?.error ? errorMessages[params.error] || "操作失败，请稍后重试。" : "";

  return (
    <main className="min-h-dvh bg-white text-[#111827] lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <StudentSidebar active="study-buddy" />

      <section className="min-w-0 px-6 pb-16 pt-10 lg:px-12">
        <div className="mx-auto w-full max-w-[1504px]">
          <header className="flex items-center gap-6">
            <img
              alt=""
              className="h-[110px] w-[160px] object-contain"
              height={110}
              src={settings.studyBuddyHeroImageUrl}
              width={160}
            />
            <div className="pb-2">
              <StudyBuddyHeroTitle
                effect={settings.studyBuddyHeroEffect}
                speedMs={settings.studyBuddyHeroTypeSpeedMs}
                text={settings.studyBuddyHeroTitle}
              />
              <div className="mt-4">
                <StudyMaterialImporter guest={!user} />
              </div>
            </div>
          </header>

          {error ? (
            <div className="mt-6 flex max-w-2xl items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              {error}
            </div>
          ) : null}

          <ProjectSection emptyText={user ? "还没有上传资料，点击上方按钮导入第一份学习资料。" : "登录后查看你导入的学习资料。"} projects={projects} title="我的项目" />
          {user ? <PublicProjectSection aiProjects={publicProjects} materials={officialMaterials} userId={user.id} unrestrictedEntry={!completed} /> :
            <AiStudyProjectSection emptyText="暂无公开项目。" enableTagFilter guest loadMoreStep={10} title="公开项目" projects={[
              ...buildOfficialItems(officialMaterials),
              ...groupPublicAiStudyProjects(guestProjects).map(({ project, unified }) => ({
                kind: "guest-ai-project" as const,
                id: project.id,
                title: unified ? originalAiStudyProjectTitle(project.title) : project.title,
                description: project.description || "",
                diamondPrice: project.canonicalProject?.diamondPrice ?? project.diamondPrice
              }))
            ]} />}
        </div>
      </section>
    </main>
  );
}

async function ProjectSection({
  title,
  projects,
  emptyText
}: {
  title: string;
  projects: StudyProject[];
  emptyText: string;
}) {
  const splitProjectIds = projects.filter((project) => (project.partCount || 0) > 1).map((project) => project.id);
  const cardTasks = splitProjectIds.length > 0 ? await prisma.aiStudyGenerationTask.findMany({
    where: { projectId: { in: splitProjectIds }, type: "generate_cards" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { projectId: true, status: true }
  }) : [];
  const latestCardTaskStatus = new Map<string, string>();
  for (const task of cardTasks) {
    if (!latestCardTaskStatus.has(task.projectId)) {
      latestCardTaskStatus.set(task.projectId, task.status);
    }
  }
  const completedProjectIds = new Set(Array.from(latestCardTaskStatus)
    .filter(([, status]) => status === "succeeded")
    .map(([projectId]) => projectId));
  const cardProjects = groupCompletedOwnedAiStudyProjects(projects, completedProjectIds).map(({ project, partCount, unified }) => {
    const item = buildProjectSectionItems([project], "personal")[0];
    return unified ? {
      ...item,
      title: originalAiStudyProjectTitle(project.title),
      contentOverview: `全书共 ${partCount} 个部分，打开后可切换学习。`,
      linkedPartCount: partCount
    } : item;
  });

  return (
    <AiStudyProjectSection emptyText={emptyText} projects={cardProjects} title={title} />
  );
}

async function PublicProjectSection({
  aiProjects,
  materials,
  userId,
  unrestrictedEntry
}: {
  aiProjects: PublicProject[];
  materials: OfficialMaterial[];
  userId: string;
  unrestrictedEntry: boolean;
}) {
  const purchases = await prisma.studyProjectPurchase.findMany({
    where: {
      userId,
      OR: [
        { kind: "ai", resourceId: { in: aiProjects.flatMap((project) => [project.id, project.canonicalProjectId].filter((id): id is string => Boolean(id))) } },
        { kind: "official", resourceId: { in: materials.map((material) => material.id) } }
      ]
    },
    select: { kind: true, resourceId: true }
  });
  const purchasedAiIds = new Set(purchases.filter((purchase) => purchase.kind === "ai").map((purchase) => purchase.resourceId));
  const purchasedMaterialIds = new Set(purchases.filter((purchase) => purchase.kind === "official").map((purchase) => purchase.resourceId));
  const officialItems = buildOfficialItems(materials, purchasedMaterialIds);
  const aiItems = groupPublicAiStudyProjects(aiProjects).map(({ project, partCount, unified }) => {
    const item = buildProjectSectionItems([project], "public", purchasedAiIds, userId)[0];
    return unified ? {
      ...item,
      title: originalAiStudyProjectTitle(project.title),
      contentOverview: `全书共 ${partCount} 个部分，打开后可切换学习。`,
      linkedPartCount: partCount
    } : item;
  });
  return (
    <AiStudyProjectSection
      emptyText="暂无公开项目。"
      enableTagFilter
      loadMoreStep={10}
      unrestrictedEntry={unrestrictedEntry}
      projects={[...officialItems, ...aiItems]}
      title="公开项目"
    />
  );
}

function buildOfficialItems(materials: OfficialMaterial[], purchasedIds: ReadonlySet<string> = new Set()) {
  return materials.map((material) => ({
    kind: "official-material",
    id: material.id,
    title: material.title,
    description: material.description || "",
    tag: material.tag || "",
    diamondPrice: material.diamondPrice,
    purchased: purchasedIds.has(material.id),
    fileType: material.fileType,
    fileSizeBytes: material.fileSizeBytes
  } satisfies OfficialStudyMaterialCardItem));
}

function buildProjectSectionItems(projects: StudyProject[], variant: "personal" | "public", purchasedIds: ReadonlySet<string> = new Set(), viewerUserId?: string) {
  return projects.map((project) => {
    const progressTotal = project.knowledgeCount || project._count.nodes || 0;
    const ownerName = "owner" in project ? project.owner.username : "由我创建";
    const ownerProfileHref = "owner" in project ? `/students/${project.owner.id}` : "";
    const learnerText = variant === "public" ? "公开学习项目" : project.partIndex && project.partCount
      ? `第 ${project.partIndex}/${project.partCount} 部分`
      : `${project._count.sources || 1}份资料`;
    const generation = getGenerationProgress(project);

    return {
      kind: "ai-project",
      canManage: variant === "personal",
      contentOverview: getProjectContentOverview(project),
      diamondPrice: variant === "public" ? "canonicalProject" in project ? project.canonicalProject?.diamondPrice ?? project.diamondPrice : project.diamondPrice : undefined,
      purchased: purchasedIds.has(project.canonicalProjectId || project.id),
      owned: variant === "personal" || project.ownerId === viewerUserId,
      generationPercent: generation.percent,
      generationText: generation.text,
      learningAvailable: Boolean(project.learningReadyAt),
      linkedPartCount: project.canonicalProjectId || project._count.partProjects > 0 ? project.partCount ?? 1 : undefined,
      id: project.id,
      knowledgeCount: progressTotal,
      learnerText,
      masteredCount: project.masteredCount || 0,
      ownerName,
      ownerProfileHref,
      sourceCount: project._count.sources,
      status: project.status,
      title: project.partIndex ? project.title.replace(/（原文第\d+–\d+页）$/, "") : project.title
    } satisfies AiStudyProjectSectionItem;
  });
}

function getProjectContentOverview(project: StudyProject) {
  const rootNode = project.nodes[0] || null;
  return rootNode?.cards[0]?.overview || rootNode?.summary || project.description || "";
}

function getGenerationProgress(project: StudyProject) {
  if ("generationProgress" in project && project.generationProgress) {
    return {
      percent: project.generationProgress.percent,
      text: project.generationProgress.text
    };
  }

  if (project.status === "ready") {
    return { percent: 100, text: "知识图谱已生成" };
  }
  if (project.status === "failed") {
    return { percent: 100, text: "项目解析失败" };
  }
  if (project.status !== "processing") {
    return { percent: 0, text: "等待创建" };
  }

  const tasks: Array<{ type: string; status: string; stage: string | null }> =
    "tasks" in project && Array.isArray(project.tasks) ? project.tasks : [];
  const parseTask = tasks.find((task) => task.type === "parse_source");
  const outlineTask = tasks.find((task) => task.type === "generate_outline");
  const cardTask = tasks.find((task) => task.type === "generate_cards");

  if (outlineTask?.status === "running") {
    const batch = String(outlineTask.stage || "").match(/planning_(?:evidence|chapter)_(\d+)_of_(\d+)/);
    if (batch) return { percent: Math.min(90, 38 + Math.round(Number(batch[1]) / Number(batch[2]) * 52)), text: `正在提取知识点 ${batch[1]}/${batch[2]}` };
    if (String(outlineTask.stage).startsWith("organizing_")) return { percent: 95, text: "正在组织完整知识目录..." };
    return { percent: 46, text: "正在生成思维导图..." };
  }
  if (outlineTask?.status === "pending") {
    return { percent: 38, text: "等待生成思维导图..." };
  }
  if (outlineTask?.status === "succeeded" || cardTask) {
    return { percent: 99, text: "知识目录已生成，正在开放学习..." };
  }
  if (parseTask?.status === "running") {
    return { percent: 18, text: "正在解析资料..." };
  }
  return { percent: 8, text: "搭子加急制作中..." };
}
