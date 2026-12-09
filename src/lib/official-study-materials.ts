import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { adminPurchaseStudentWhere } from "@/lib/admin-study-project-purchases";
import { publicOfficialMaterialWhere } from "@/lib/study-project-access";
import { deleteAiStudyObject, uploadAiStudyObject } from "@/lib/ai-study-storage";

const updateMaterialSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional().nullable(),
  tag: z.string().trim().max(50).optional().nullable(),
  categoryId: z.string().trim().min(1).max(120).optional().nullable(),
  scopeType: z.enum(["major", "public_subject"]).optional().nullable(),
  scopeId: z.string().trim().max(120).optional().nullable(),
  scopeValues: z.array(z.string().regex(/^(major|public_subject):[^:]+$/)).max(5000).optional(),
  sortOrder: z.number().int().min(-10000).max(10000).optional()
});

export class OfficialStudyMaterialError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string
  ) {
    super(message);
    this.name = "OfficialStudyMaterialError";
  }
}

export type OfficialStudyMaterialUpload = {
  fileName: string;
  mimeType: string;
  size: number;
  body: Buffer;
  categoryId?: string | null;
};

export async function listOfficialStudyMaterialCategories() {
  return prisma.officialStudyMaterialCategory.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, name: true }
  });
}

export async function createOfficialStudyMaterialCategory(input: unknown) {
  const parsed = z.object({ name: z.string().trim().min(1).max(50) }).safeParse(input);
  if (!parsed.success || parsed.data.name === "其它") {
    throw new OfficialStudyMaterialError("请输入有效的分类名称，‘其它’为默认分类。", 400, "OFFICIAL_CATEGORY_INVALID");
  }
  try {
    return await prisma.officialStudyMaterialCategory.create({ data: { name: parsed.data.name }, select: { id: true, name: true } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new OfficialStudyMaterialError("该分类名称已存在。", 409, "OFFICIAL_CATEGORY_DUPLICATE");
    }
    throw error;
  }
}

async function assertCategoryExists(categoryId: string | null | undefined) {
  if (!categoryId) return;
  const category = await prisma.officialStudyMaterialCategory.findUnique({ where: { id: categoryId }, select: { id: true } });
  if (!category) throw new OfficialStudyMaterialError("所选分类不存在，请刷新后重试。", 400, "OFFICIAL_CATEGORY_INVALID");
}

export async function listOfficialStudyMaterialScopes() {
  const [majors, publicSubjects] = await Promise.all([
    prisma.regionMajor.findMany({
      select: {
        id: true, majorId: true, displayName: true,
        region: { select: { province: true, studySystem: true } },
        major: { select: { name: true } }
      }
    }),
    prisma.regionPublicSubject.findMany({
      select: {
        id: true, publicSubjectId: true,
        region: { select: { province: true, studySystem: true } },
        publicSubject: { select: { name: true } }
      }
    })
  ]);
  return [
    ...majors.map((item) => ({
      id: item.id, ownerId: item.majorId, type: "major" as const,
      ...item.region,
      name: `${item.region.province}-${item.region.studySystem}-${item.displayName || item.major.name}`
    })),
    ...publicSubjects.map((item) => ({
      id: item.id, ownerId: item.publicSubjectId, type: "public_subject" as const,
      ...item.region,
      name: `${item.region.province}-${item.region.studySystem}-${item.publicSubject.name}`
    }))
  ].sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
}

export async function listAdminOfficialStudyMaterials() {
  return prisma.officialStudyMaterial.findMany({
    where: { deletedAt: null },
    orderBy: [{ createdAt: "desc" }],
    include: {
      _count: { select: { purchases: { where: adminPurchaseStudentWhere } } },
      scopes: true,
      course: { select: { id: true, name: true } },
      major: { select: { id: true, name: true } },
      publicSubject: { select: { id: true, name: true } },
      createdBy: { select: { id: true, username: true } }
    }
  });
}

export async function listPublicOfficialStudyMaterials(input: { userId: string; take?: number }) {
  const take = typeof input.take === "number" ? Math.max(1, Math.min(input.take, 200)) : undefined;
  const profile = await prisma.studentProfile.findUnique({ where: { userId: input.userId }, select: { regionId: true } });
  const materials = await prisma.officialStudyMaterial.findMany({
    where: await publicOfficialMaterialWhere(input.userId),
    orderBy: [{ sortOrder: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }],
    ...(take ? { take } : {}),
    include: {
      course: { select: { id: true, name: true } },
      major: { select: { id: true, name: true, regions: { where: { regionId: profile?.regionId || "" }, select: { displayName: true }, take: 1 } } },
      publicSubject: { select: { id: true, name: true } }
    }
  });
  return materials.map((material) => {
    if (!material.major) return material;
    const { regions, ...major } = material.major;
    return { ...material, major: { ...major, name: regions[0]?.displayName || major.name } };
  });
}

export async function createOfficialStudyMaterial(
  adminId: string,
  input: OfficialStudyMaterialUpload
) {
  const detected = detectOfficialMaterialFile(input.fileName, input.mimeType, input.body);
  if (input.size <= 0 || input.body.length <= 0) {
    throw new OfficialStudyMaterialError("资料文件不能为空。", 400, "OFFICIAL_MATERIAL_EMPTY_FILE");
  }
  await assertCategoryExists(input.categoryId);
  const id = crypto.randomUUID();
  const title = buildDefaultTitle(input.fileName);
  const safeFileName = sanitizeFileName(input.fileName);
  const normalizedFileName = input.fileName.trim().toLowerCase();
  const storageKey = `official-study-materials/${id}/${safeFileName}`;
  await prisma.$transaction(async (transaction) => {
    await transaction.$executeRaw`
      SELECT pg_advisory_xact_lock(hashtextextended(${normalizedFileName}, 0))
    `;
    const duplicate = await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "official_study_materials"
      WHERE "deletedAt" IS NULL
        AND LOWER(TRIM("originalFileName")) = ${normalizedFileName}
      LIMIT 1
    `;
    if (duplicate.length > 0) {
      throw new OfficialStudyMaterialError(
        `已存在同名文件“${input.fileName}”，请删除原文件或更换文件名后再上传。`,
        409,
        "OFFICIAL_MATERIAL_FILE_NAME_CONFLICT"
      );
    }

    await transaction.officialStudyMaterial.create({
      data: {
        id,
        createdById: adminId,
        categoryId: input.categoryId || null,
        title,
        fileType: detected.fileType,
        originalFileName: input.fileName,
        mimeType: detected.mimeType,
        fileSizeBytes: input.body.length,
        fileStatus: "uploading",
        allowDownload: true
      }
    });
  });

  try {
    const uploaded = await uploadAiStudyObject({
      key: storageKey,
      body: input.body,
      contentType: detected.mimeType
    });
    return await prisma.officialStudyMaterial.update({
      where: { id },
      data: {
        storageBucket: uploaded.bucket,
        storageKey: uploaded.key,
        storagePath: uploaded.storagePath,
        previewText: null,
        previewTruncated: false,
        fileStatus: "ready",
        processingError: null
      },
      include: {
        course: { select: { id: true, name: true } },
        scopes: true,
        major: { select: { id: true, name: true } },
        publicSubject: { select: { id: true, name: true } },
        createdBy: { select: { id: true, username: true } }
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "资料处理失败。";
    await prisma.officialStudyMaterial.update({
      where: { id },
      data: { fileStatus: "failed", processingError: message.slice(0, 500) }
    });
    throw new OfficialStudyMaterialError("资料上传失败，请稍后重试。", 422, "OFFICIAL_MATERIAL_PROCESSING_FAILED");
  }
}

export async function updateOfficialStudyMaterial(materialId: string, input: unknown) {
  const parsed = updateMaterialSchema.safeParse(input);
  if (!parsed.success) {
    throw new OfficialStudyMaterialError("资料信息不合法。", 400, "OFFICIAL_MATERIAL_INVALID_INPUT");
  }
  await assertActiveMaterial(materialId);
  await assertCategoryExists(parsed.data.categoryId);
  const scopeValues = parsed.data.scopeValues && [...new Set(parsed.data.scopeValues)];
  const legacyScope = scopeValues === undefined && (parsed.data.scopeType !== undefined || parsed.data.scopeId !== undefined)
    ? await resolveOfficialMaterialScope(parsed.data.scopeType || null, parsed.data.scopeId || null)
    : null;
  const majorIds = scopeValues?.filter((value) => value.startsWith("major:")).map((value) => value.slice(6)) || [];
  const subjectIds = scopeValues?.filter((value) => value.startsWith("public_subject:")).map((value) => value.slice(15)) || [];
  if (scopeValues) {
    const [majorCount, subjectCount] = await Promise.all([
      prisma.regionMajor.count({ where: { id: { in: majorIds } } }),
      prisma.regionPublicSubject.count({ where: { id: { in: subjectIds } } })
    ]);
    if (majorCount !== majorIds.length || subjectCount !== subjectIds.length) {
      throw new OfficialStudyMaterialError("所选课程已发生变化，请刷新后重试。", 400, "OFFICIAL_MATERIAL_SCOPE_INVALID");
    }
  }
  return prisma.officialStudyMaterial.update({
    where: { id: materialId },
    data: {
      title: parsed.data.title,
      description: parsed.data.description?.trim() || null,
      ...(parsed.data.tag !== undefined ? { tag: parsed.data.tag?.trim() || null } : {}),
      ...(parsed.data.categoryId !== undefined ? { categoryId: parsed.data.categoryId } : {}),
      ...(scopeValues ? {
        courseId: null, majorId: null, publicSubjectId: null,
        hasScopedCourses: scopeValues.length > 0,
        scopes: {
          deleteMany: {},
          create: [
            ...majorIds.map((regionMajorId) => ({ regionMajorId })),
            ...subjectIds.map((regionPublicSubjectId) => ({ regionPublicSubjectId }))
          ]
        }
      } : legacyScope ? {
        courseId: null, ...legacyScope, hasScopedCourses: false, scopes: { deleteMany: {} }
      } : {}),
      sortOrder: parsed.data.sortOrder
    },
    include: {
      course: { select: { id: true, name: true } },
      scopes: true,
      major: { select: { id: true, name: true } },
      publicSubject: { select: { id: true, name: true } },
      createdBy: { select: { id: true, username: true } }
    }
  });
}

export async function publishOfficialStudyMaterial(materialId: string) {
  const material = await assertActiveMaterial(materialId);
  if (material.fileStatus !== "ready" || !material.storageKey) {
    throw new OfficialStudyMaterialError("只有文件状态正常的资料才能发布。", 409, "OFFICIAL_MATERIAL_NOT_READY");
  }
  return prisma.officialStudyMaterial.update({
    where: { id: materialId },
    data: {
      visibility: "public",
      publishedAt: material.publishedAt || new Date()
    },
    include: {
      course: { select: { id: true, name: true } },
      scopes: true,
      major: { select: { id: true, name: true } },
      publicSubject: { select: { id: true, name: true } },
      createdBy: { select: { id: true, username: true } }
    }
  });
}

export async function unpublishOfficialStudyMaterial(materialId: string) {
  await assertActiveMaterial(materialId);
  return prisma.officialStudyMaterial.update({
    where: { id: materialId },
    data: { visibility: "offline" },
    include: {
      course: { select: { id: true, name: true } },
      scopes: true,
      major: { select: { id: true, name: true } },
      publicSubject: { select: { id: true, name: true } },
      createdBy: { select: { id: true, username: true } }
    }
  });
}

export async function deleteOfficialStudyMaterial(materialId: string) {
  const material = await assertActiveMaterial(materialId);
  if (material.storageKey) {
    try {
      await deleteAiStudyObject(material.storageKey);
    } catch {
      throw new OfficialStudyMaterialError(
        "MinIO 原文件删除失败，数据库记录未删除，请稍后重试。",
        502,
        "OFFICIAL_MATERIAL_STORAGE_DELETE_FAILED"
      );
    }
  }
  return prisma.officialStudyMaterial.delete({ where: { id: materialId } });
}

export async function getAdminOfficialStudyMaterial(materialId: string) {
  const material = await prisma.officialStudyMaterial.findFirst({
    where: { id: materialId, deletedAt: null },
    include: {
      course: { select: { id: true, name: true } },
      major: { select: { id: true, name: true } },
      publicSubject: { select: { id: true, name: true } },
      createdBy: { select: { id: true, username: true } }
    }
  });
  if (!material) {
    throw new OfficialStudyMaterialError("资料不存在或已删除。", 404, "OFFICIAL_MATERIAL_NOT_FOUND");
  }
  return material;
}

export async function getPublicOfficialStudyMaterial(materialId: string, userId?: string) {
  const profile = userId ? await prisma.studentProfile.findUnique({ where: { userId }, select: { regionId: true, majorId: true, publicSubjectId: true } }) : null;
  const completed = Boolean(profile?.regionId && profile.majorId && profile.publicSubjectId);
  const scope = userId ? await publicOfficialMaterialWhere(userId) : null;
  const material = await prisma.officialStudyMaterial.findFirst({
    where: {
      id: materialId,
      visibility: "public", fileStatus: "ready", deletedAt: null,
      AND: userId && scope ? [
        { OR: [{ diamondPrice: 0 }, { purchases: { some: { userId } } }] },
        completed ? scope : { OR: [{ diamondPrice: 0 }, scope] }
      ] : [{ diamondPrice: 0 }]
    },
    include: {
      course: { select: { id: true, name: true } },
      major: { select: { id: true, name: true, regions: { where: { regionId: profile?.regionId || "" }, select: { displayName: true }, take: 1 } } },
      publicSubject: { select: { id: true, name: true } }
    }
  });
  if (!material) {
    throw new OfficialStudyMaterialError("公开资料不存在或已下架。", 404, "OFFICIAL_MATERIAL_NOT_FOUND");
  }
  if (!material.major) return material;
  const { regions, ...major } = material.major;
  return { ...material, major: { ...major, name: regions[0]?.displayName || major.name } };
}

export function formatOfficialStudyMaterialError(error: unknown) {
  return error instanceof OfficialStudyMaterialError
    ? { message: error.message, status: error.status, code: error.code }
    : null;
}

async function assertActiveMaterial(materialId: string) {
  const material = await prisma.officialStudyMaterial.findFirst({
    where: { id: materialId, deletedAt: null }
  });
  if (!material) {
    throw new OfficialStudyMaterialError("资料不存在或已删除。", 404, "OFFICIAL_MATERIAL_NOT_FOUND");
  }
  return material;
}

async function resolveOfficialMaterialScope(
  scopeType: "major" | "public_subject" | null,
  scopeId: string | null
) {
  if (!scopeType && !scopeId) {
    return { majorId: null, publicSubjectId: null };
  }
  if (!scopeType || !scopeId) {
    throw new OfficialStudyMaterialError("请选择有效的所属课程。", 400, "OFFICIAL_MATERIAL_SCOPE_INVALID");
  }
  if (scopeType === "major") {
    const major = await prisma.major.findFirst({
      where: { id: scopeId, status: "published" },
      select: { id: true }
    });
    if (major) {
      return { majorId: major.id, publicSubjectId: null };
    }
  } else {
    const publicSubject = await prisma.publicSubject.findFirst({
      where: {
        id: scopeId,
        status: "published",
        name: { in: ["大学语文", "高等数学"] }
      },
      select: { id: true }
    });
    if (publicSubject) {
      return { majorId: null, publicSubjectId: publicSubject.id };
    }
  }
  throw new OfficialStudyMaterialError("所选课程不存在或未发布。", 400, "OFFICIAL_MATERIAL_SCOPE_INVALID");
}

function detectOfficialMaterialFile(fileName: string, mimeType: string, body: Buffer) {
  const normalizedName = fileName.toLowerCase();
  if (normalizedName.endsWith(".pdf")) {
    if (body.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw new OfficialStudyMaterialError("文件内容不是有效的 PDF。", 400, "OFFICIAL_MATERIAL_INVALID_PDF");
    }
    return { fileType: "pdf" as const, mimeType: "application/pdf" };
  }
  throw new OfficialStudyMaterialError(
    `暂不支持此文件类型（${mimeType || "未知类型"}），请上传 PDF。`,
    400,
    "OFFICIAL_MATERIAL_UNSUPPORTED_FILE"
  );
}

function buildDefaultTitle(fileName: string) {
  const title = fileName.replace(/\.[^.]+$/, "").trim();
  return (title || "未命名官方资料").slice(0, 120);
}

function sanitizeFileName(fileName: string) {
  const extension = fileName.toLowerCase().endsWith(".pdf") ? ".pdf" : "";
  const baseName = fileName
    .replace(/\.[^.]+$/, "")
    .normalize("NFKC")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "material";
  return `${baseName}${extension}`;
}
