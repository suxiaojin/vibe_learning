import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import type { QuestionBankOwnerType } from "./question-bank-catalog";
import { hasMeaningfulRichText } from "./rich-text-plain";
import { encodeEnglishImportStem, englishImportStemBody } from "./english-v1-paper";

import {
  englishImportSections, englishQuestionBankQuestionTypes, type EnglishImportSection,
  type QuestionBankEditableQuestionType, type QuestionBankStructure
} from "./question-bank-types";

export type ImportQuestionType = QuestionBankEditableQuestionType;
export type ImportQuestionSourceType = "manual" | "real_exam" | "outline" | "import" | "ai_generated";

export type ImportQuestion = {
  number: number;
  type: ImportQuestionType;
  stem: string;
  options: Array<{ key: string; text: string }>;
  answer: string[];
  analysis: string;
  englishSection?: EnglishImportSection;
  score?: number;
  syllabusItemId?: string;
  syllabusItemIds?: string[];
  source?: string;
  sourceType?: ImportQuestionSourceType;
  sourceYear?: number;
  difficulty?: "easy" | "medium" | "hard";
};

export type ImportQuestionPaperPayload = {
  title: string;
  year: number;
  paperType: "real_exam" | "mock_exam" | "practice_set";
  regionName: string;
  majorName?: string;
  publicSubjectName?: string;
  courseName: string;
  subjectName?: string;
  chapterTitle: string;
  knowledgePointTitle: string;
  questionBankStructure?: QuestionBankStructure;
  questions: ImportQuestion[];
};

export type ImportQuestionPaperTarget = {
  ownerType?: QuestionBankOwnerType;
  ownerId?: string;
  regionId?: string;
  questionBankStructure?: QuestionBankStructure;
};

export type ImportQuestionPaperResult = {
  paperId: string;
  courseId: string | null;
  importedQuestions: number;
};

export type ImportQuestionPaperOptions = {
  defaultSourceType?: ImportQuestionSourceType;
  defaultKnowledgeTagSource?: "ai" | "manual";
};

type ImportOwner = {
  id: string;
  name: string;
  courseType: QuestionBankOwnerType;
};

export function assertImportQuestionPaperPayload(value: unknown, { allowIncompleteEnglish = false } = {}): asserts value is ImportQuestionPaperPayload {
  if (!value || typeof value !== "object") {
    throw new Error("导入数据格式不正确。");
  }
  const payload = value as Partial<ImportQuestionPaperPayload>;
  if (!payload.title || !payload.regionName || !payload.courseName || !payload.chapterTitle || !payload.knowledgePointTitle) {
    throw new Error("导入数据缺少题库名称、区域、课程、章节或知识点。");
  }
  if (!Number.isFinite(payload.year)) {
    throw new Error("导入数据缺少年份。");
  }
  if (!Array.isArray(payload.questions) || payload.questions.length === 0) {
    throw new Error("导入数据没有题目。");
  }
  if (payload.questionBankStructure && payload.questionBankStructure !== "general_v1" && payload.questionBankStructure !== "english_v1") {
    throw new Error("导入数据的题库结构无效。");
  }
  const editablePreview = allowIncompleteEnglish && payload.questionBankStructure === "english_v1";

  payload.questions.forEach((question, index) => {
    if (!question || typeof question !== "object") {
      throw new Error(`第 ${index + 1} 道题格式不正确。`);
    }
    if (!Number.isFinite(question.number) || !question.type || typeof question.stem !== "string" || !Array.isArray(question.answer)) {
      throw new Error(`第 ${index + 1} 道题缺少题号、题型、题干或答案。`);
    }
    if (!editablePreview && !question.stem.trim()) {
      throw new Error(`请补录第 ${question.number} 题题干后再导入。`);
    }
    if (!Array.isArray(question.options)) {
      throw new Error(`第 ${index + 1} 道题选项格式不正确。`);
    }
    question.options = question.options.map((option, optionIndex) => {
      if (!option || typeof option !== "object") {
        throw new Error(`第 ${index + 1} 道题第 ${optionIndex + 1} 个选项格式不正确。`);
      }
      const source = option as unknown as Record<string, unknown>;
      const key = String(source.key || "").trim().toUpperCase();
      const text = String(source.text || source.content || "").trim();
      if (!key || (!editablePreview && !text)) {
        throw new Error(`第 ${index + 1} 道题第 ${optionIndex + 1} 个选项缺少字母或内容。`);
      }
      return { key, text };
    });
    if (payload.questionBankStructure === "english_v1") {
      const section = question.englishSection && Object.hasOwn(englishImportSections, question.englishSection)
        ? englishImportSections[question.englishSection] : undefined;
      if (!section || question.type !== section.type || question.number !== index + 1 ||
        typeof question.score !== "number" || !Number.isFinite(question.score) || question.score <= 0 ||
        question.options.map((option) => option.key).sort().join("") !== section.options) {
        throw new Error(`第 ${index + 1} 题的英语题型、题号、选项或分值无效。`);
      }
    }
  });
}

export function assertQuestionPaperCommit(payload: ImportQuestionPaperPayload, structure: QuestionBankStructure) {
  if ((payload.questionBankStructure ?? "general_v1") !== structure) {
    throw new Error("解析结果和所选题库结构不一致，请重新解析。");
  }
  if (structure === "english_v1") {
    for (const question of payload.questions) {
      if (!hasMeaningfulRichText(englishImportStemBody(question.stem))) {
        throw new Error(`请填写第 ${question.number} 题题干。`);
      }
      const missingOptions = question.options.filter((option) => !hasMeaningfulRichText(option.text));
      if (missingOptions.length) {
        throw new Error(`请补录第 ${question.number} 题选项 ${missingOptions.map((option) => option.key).join("、")} 后再导入。`);
      }
      if (question.options.length > 0 && (question.answer.length !== 1 || !question.options.some((option) => option.key === question.answer[0]))) {
        throw new Error(`请核对第 ${question.number} 题的答案字母后再导入。`);
      }
    }
  }
}

export function getQuestionPaperImportStats(payload: ImportQuestionPaperPayload) {
  return payload.questions.reduce<Record<string, number>>((counts, question) => {
    const key = payload.questionBankStructure === "english_v1" ? question.englishSection ?? question.type : question.type;
    counts[key] = (counts[key] || 0) + 1;
    return counts;
  }, {});
}

async function nextMajorSortOrder(tx: Prisma.TransactionClient) {
  const latest = await tx.major.findFirst({
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true }
  });
  return (latest?.sortOrder ?? 0) + 1;
}

async function nextPublicSubjectSortOrder(tx: Prisma.TransactionClient) {
  const latest = await tx.publicSubject.findFirst({
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true }
  });
  return (latest?.sortOrder ?? 0) + 1;
}

async function nextUnscopedChapterSortOrder(tx: Prisma.TransactionClient, subjectId: string) {
  const latest = await tx.chapter.findFirst({
    where: { subjectId, courseId: null },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true }
  });
  return (latest?.sortOrder ?? 0) + 1;
}

async function nextKnowledgePointSortOrder(tx: Prisma.TransactionClient, chapterId: string) {
  const latest = await tx.knowledgePoint.findFirst({
    where: { chapterId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true }
  });
  return (latest?.sortOrder ?? 0) + 1;
}

function scoreForQuestion(number: number) {
  return number >= 61 && number <= 70 ? 1 : 2;
}

function ownerNameToSubjectName(ownerName: string) {
  return ownerName.replace(/专业$/, "").replace(/公共课$/, "") || ownerName;
}

function uniqueValues(values: Array<string | null | undefined>) {
  return [...new Set(values.map((value) => String(value || "").trim()).filter(Boolean))];
}

async function ensureRegion(tx: Prisma.TransactionClient, payload: ImportQuestionPaperPayload, target: ImportQuestionPaperTarget) {
  if (target.regionId) {
    return tx.region.findUniqueOrThrow({
      where: { id: target.regionId },
      select: { id: true, name: true, province: true }
    });
  }

  const regionName = payload.regionName === "江苏三年制" ? "江苏专转本-三年制" : payload.regionName;
  const legacyRegion = regionName === "江苏专转本-三年制"
    ? await tx.region.findFirst({ where: { name: "江苏三年制", province: "江苏", studySystem: "三年制" } })
    : null;
  if (legacyRegion) return legacyRegion;

  return tx.region.upsert({
    where: { name: regionName },
    update: {
      province: "江苏",
      studySystem: regionName.replace("江苏", "") || "专转本-三年制",
      status: "active"
    },
    create: {
      name: regionName,
      province: "江苏",
      studySystem: regionName.replace("江苏", "") || "专转本-三年制",
      status: "active"
    },
    select: { id: true, name: true, province: true }
  });
}

async function ensureImportOwner(tx: Prisma.TransactionClient, payload: ImportQuestionPaperPayload, target: ImportQuestionPaperTarget): Promise<ImportOwner> {
  if (target.ownerType === "public_subject" && target.ownerId) {
    const subject = await tx.publicSubject.findUniqueOrThrow({
      where: { id: target.ownerId },
      select: { id: true, name: true }
    });
    return { id: subject.id, name: subject.name, courseType: "public_subject" };
  }

  if (target.ownerType === "major" && target.ownerId) {
    const major = await tx.major.findUniqueOrThrow({
      where: { id: target.ownerId },
      select: { id: true, name: true }
    });
    return { id: major.id, name: major.name, courseType: "major" };
  }

  if (payload.publicSubjectName) {
    const subject = await tx.publicSubject.upsert({
      where: { name: payload.publicSubjectName },
      update: { status: "published" },
      create: {
        name: payload.publicSubjectName,
        status: "published",
        sortOrder: await nextPublicSubjectSortOrder(tx)
      },
      select: { id: true, name: true }
    });
    return { id: subject.id, name: subject.name, courseType: "public_subject" };
  }

  const majorName = payload.majorName || payload.courseName;
  const major = await tx.major.upsert({
    where: { name: majorName },
    update: { status: "published" },
    create: {
      name: majorName,
      status: "published",
      sortOrder: await nextMajorSortOrder(tx)
    },
    select: { id: true, name: true }
  });
  return { id: major.id, name: major.name, courseType: "major" };
}

async function ensureOwnerRegionLink(tx: Prisma.TransactionClient, regionId: string, owner: ImportOwner) {
  if (owner.courseType === "public_subject") {
    await tx.regionPublicSubject.upsert({
      where: {
        regionId_publicSubjectId: {
          regionId,
          publicSubjectId: owner.id
        }
      },
      update: {},
      create: {
        regionId,
        publicSubjectId: owner.id
      }
    });
    return;
  }

  await tx.regionMajor.upsert({
    where: {
      regionId_majorId: {
        regionId,
        majorId: owner.id
      }
    },
    update: {},
    create: {
      regionId,
      majorId: owner.id
    }
  });
}

export async function importQuestionPaperPayload(
  payload: ImportQuestionPaperPayload,
  target: ImportQuestionPaperTarget = {},
  options: ImportQuestionPaperOptions = {}
): Promise<ImportQuestionPaperResult> {
  assertImportQuestionPaperPayload(payload);
  const structure = target.questionBankStructure ?? payload.questionBankStructure ?? "general_v1";
  assertQuestionPaperCommit(payload, structure);
  if (structure === "english_v1" && (!target.ownerType || !target.ownerId || !target.regionId)) {
    throw new Error("请选择题库所属科目或专业和区域。");
  }

  return prisma.$transaction(async (tx) => {
    const region = await ensureRegion(tx, payload, target);
    const owner = await ensureImportOwner(tx, payload, target);
    await ensureOwnerRegionLink(tx, region.id, owner);

    const subjectName = payload.subjectName || ownerNameToSubjectName(owner.name);
    const province = structure === "english_v1" ? region.province : "江苏";
    const subject = await tx.subject.upsert({
      where: {
        province_examType_name: {
          province,
          examType: "专转本",
          name: subjectName
        }
      },
      update: { status: "published" },
      create: {
        province,
        examType: "专转本",
        name: subjectName,
        status: "published"
      },
      select: { id: true }
    });

    // Question banks are owned directly by a major or public subject. Keep the
    // legacy chapter classification unscoped so an import can never create or
    // modify a student-facing LearningCourse.
    let chapter = await tx.chapter.findFirst({
      where: { subjectId: subject.id, courseId: null, title: payload.chapterTitle },
      select: { id: true }
    });
    if (!chapter) {
      chapter = await tx.chapter.create({
        data: {
          subjectId: subject.id,
          courseId: null,
          title: payload.chapterTitle,
          sortOrder: await nextUnscopedChapterSortOrder(tx, subject.id),
          status: "published"
        },
        select: { id: true }
      });
    }

    let knowledgePoint = await tx.knowledgePoint.findFirst({
      where: { chapterId: chapter.id, title: payload.knowledgePointTitle },
      select: { id: true, syllabusItemId: true }
    });
    if (!knowledgePoint) {
      knowledgePoint = await tx.knowledgePoint.create({
        data: {
          chapterId: chapter.id,
          title: payload.knowledgePointTitle,
          summary: `${payload.title}导入题目`,
          content: `${payload.title}导入题目`,
          sortOrder: await nextKnowledgePointSortOrder(tx, chapter.id),
          estimatedMinutes: 8,
          status: "published"
        },
        select: { id: true, syllabusItemId: true }
      });
    }

    let paper = await tx.examPaper.findFirst({
      where: {
        regionId: region.id,
        ownerType: owner.courseType,
        publicSubjectId: owner.courseType === "public_subject" ? owner.id : null,
        majorId: owner.courseType === "major" ? owner.id : null,
        title: payload.title,
        year: payload.year
      },
      select: { id: true, questionBankStructure: true }
    });
    if (!paper) {
      paper = await tx.examPaper.create({
        data: {
          regionId: region.id,
          ownerType: owner.courseType,
          publicSubjectId: owner.courseType === "public_subject" ? owner.id : null,
          majorId: owner.courseType === "major" ? owner.id : null,
          title: payload.title,
          year: payload.year,
          paperType: payload.paperType,
          questionBankStructure: structure,
          ...(structure === "english_v1" ? { questionTypeConfig: englishQuestionBankQuestionTypes } : {}),
          status: "archived"
        },
        select: { id: true, questionBankStructure: true }
      });
    } else {
      if (paper.questionBankStructure !== structure) {
        throw new Error("同名题库的结构与所选结构不一致，无法覆盖导入。");
      }
      await tx.examPaper.update({
        where: { id: paper.id },
        data: {
          paperType: payload.paperType
        }
      });
    }

    const oldLinks = await tx.examPaperQuestion.findMany({
      where: { paperId: paper.id },
      select: { questionId: true }
    });
    await tx.examPaperQuestion.deleteMany({ where: { paperId: paper.id } });
    for (const link of oldLinks) {
      const [linkCount, oldQuestion] = await Promise.all([
        tx.examPaperQuestion.count({ where: { questionId: link.questionId } }),
        tx.question.findUnique({
          where: { id: link.questionId },
          select: { source: true }
        })
      ]);
      if (linkCount === 0 && oldQuestion?.source === payload.title) {
        await tx.question.delete({ where: { id: link.questionId } });
      }
    }

    for (const question of payload.questions) {
      const tagSyllabusItemIds = uniqueValues([question.syllabusItemId, ...(question.syllabusItemIds || [])]);
      const createdQuestion = await tx.question.create({
        data: {
          knowledgePointId: knowledgePoint.id,
          syllabusItemId: tagSyllabusItemIds[0] || knowledgePoint.syllabusItemId,
          type: question.type,
          stem: structure === "english_v1" && question.englishSection
            ? encodeEnglishImportStem(question.englishSection, question.stem) : question.stem,
          options: question.options,
          answer: question.answer,
          analysis: question.analysis,
          aiDoubtAnswer: hasMeaningfulRichText(question.analysis) ? question.analysis.trim() : null,
          source: question.source || payload.title,
          sourceType: question.sourceType || options.defaultSourceType || "import",
          sourceYear: question.sourceYear || payload.year,
          difficulty: question.difficulty || "medium",
          status: "published"
        },
        select: { id: true }
      });

      if (tagSyllabusItemIds.length > 0) {
        await tx.questionKnowledgeTag.createMany({
          data: tagSyllabusItemIds.map((syllabusItemId) => ({
            questionId: createdQuestion.id,
            syllabusItemId,
            source: options.defaultKnowledgeTagSource || "manual"
          })),
          skipDuplicates: true
        });
      }

      await tx.examPaperQuestion.create({
        data: {
          paperId: paper.id,
          questionId: createdQuestion.id,
          sortOrder: question.number,
          score: structure === "english_v1" ? question.score : scoreForQuestion(question.number)
        }
      });
    }

    await tx.examPaper.update({
      where: { id: paper.id },
      data: { updatedAt: new Date() }
    });

    return {
      paperId: paper.id,
      courseId: null,
      importedQuestions: payload.questions.length
    };
  });
}
