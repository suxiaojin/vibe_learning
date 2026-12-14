import type { ExamPaper } from "@prisma/client";
import { cache } from "react";
import { getEnglishImportSection } from "@/lib/english-v1-paper";
import { publicQuestionHtml } from "@/lib/guest-question-html";
import { henanMathQuestionOrder, isHenanThreeYearMath } from "@/lib/henan-math-past-exams";
import { getHomepagePastExamMetadata } from "@/lib/homepage-past-exam";
import { indexCourseKey, readIndexSection } from "@/lib/index-homepage-config";
import { getPastExamQuestionGroups } from "@/lib/past-exam-question-groups";
import { prisma } from "@/lib/prisma";
import {
  englishImportSections, isQuestionBankEditableQuestionType, parseQuestionBankQuestionTypeConfig, questionBankTypeDefaultLabels
} from "@/lib/question-bank-types";

const englishSections = Object.entries(englishImportSections).map(([key, { label }]) => ({ key, label }));

export function isPastExamSelectedForHomepage(
  homepageContent: unknown,
  paper: Pick<ExamPaper, "id" | "regionId" | "ownerType" | "publicSubjectId" | "majorId">
) {
  const config = readIndexSection(homepageContent, "papers");
  if (!config) return false;
  if (!("legacyCourseKeys" in config)) return config.paperIds.includes(paper.id);

  const kind = paper.ownerType === "public_subject" ? "public" : "major";
  const ownerId = kind === "public" ? paper.publicSubjectId : paper.majorId;
  return ownerId != null && config.legacyCourseKeys.includes(indexCourseKey(paper.regionId, kind, ownerId));
}

export const getPublicPastExam = cache(async (paperId: string) => {
  const metadata = await getHomepagePastExamMetadata(paperId);
  if (!metadata) return null;
  const henanMath = metadata.ownerType === "major" && isHenanThreeYearMath(metadata.region, metadata.major?.name);

  const paper = await prisma.examPaper.findFirst({
    where: {
      id: paperId, regionId: metadata.regionId, ownerType: metadata.ownerType,
      publicSubjectId: metadata.publicSubjectId, majorId: metadata.majorId,
      paperType: "real_exam", status: "published", isCrossRegionCopy: false,
      region: { status: "active" }
    },
    select: {
      title: true, year: true, description: true, questionTypeConfig: true, publicDetailPublished: true, questionBankStructure: true,
      region: { select: { name: true } },
      questions: {
        where: { question: { status: "published" } },
        select: { id: true, sortOrder: true, question: { select: { type: true } } },
        orderBy: henanMath ? henanMathQuestionOrder : [{ sortOrder: "asc" }, { id: "asc" }]
      }
    }
  });
  if (!paper) return null;
  if (!paper.publicDetailPublished) {
    const settings = await prisma.systemSetting.findUnique({ where: { id: "default" }, select: { homepageContent: true } });
    if (!isPastExamSelectedForHomepage(settings?.homepageContent, metadata)) return null;
  }

  const configuredTypes = parseQuestionBankQuestionTypeConfig(paper.questionTypeConfig) ?? [];
  const labels = new Map(configuredTypes.map(({ type, label }) => [type, label]));
  const types = [...new Set(paper.questions.map(({ question }) => question.type))].filter(isQuestionBankEditableQuestionType);
  const questionTypes = types.length ? types.map((type) => labels.get(type) ?? questionBankTypeDefaultLabels[type]) : [...labels.values()];
  const scope = [paper.region.name, metadata.ownerName].filter(Boolean).join(" · ");
  const intro = paper.description?.trim() || (paper.questions.length
    ? `本卷收录${scope}真题 ${paper.questions.length} 道${questionTypes.length ? `，题型包括${questionTypes.join("、")}` : ""}。`
    : `查看${scope}历年真题的试卷信息。`);

  return {
    title: paper.title, year: paper.year, region: paper.region.name, subject: metadata.ownerName,
    description: intro, questionTypes, questionCount: paper.questions.length,
    configuredTypes, questions: paper.questions, henanMath, english: paper.questionBankStructure === "english_v1"
  };
});

export function publicPastExamOptions(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((option) => {
    if (!option || typeof option !== "object" || Array.isArray(option) || typeof option.key !== "string") return [];
    const text = option.text ?? option.content;
    return typeof text === "string" ? [{ key: option.key, html: publicQuestionHtml(text) }] : [];
  });
}

export async function listPublicPastExamPreviewGroups(paperId: string) {
  const paper = await getPublicPastExam(paperId);
  if (!paper) return [];

  const rows = await prisma.examPaperQuestion.findMany({
    where: {
      paperId, publicPreviewQuestionUpdatedAt: { not: null }, question: { status: "published" },
      paper: { publicDetailPublished: true, status: "published", isCrossRegionCopy: false }
    },
    select: {
      id: true, publicPreviewQuestionUpdatedAt: true, publicPreviewAnalysis: true,
      question: { select: { updatedAt: true, stem: true, options: true, analysis: true } }
    }
  });

  const previews = rows.flatMap(({ id, publicPreviewQuestionUpdatedAt, publicPreviewAnalysis, question }) => {
    if (publicPreviewQuestionUpdatedAt?.getTime() !== question.updatedAt.getTime()) return [];
    return [{
      id, section: paper.english ? getEnglishImportSection(question.stem) : undefined,
      stem: publicQuestionHtml(question.stem), options: publicPastExamOptions(question.options),
      analysis: publicPreviewAnalysis ? publicQuestionHtml(question.analysis) : ""
    }];
  });
  if (!previews.length) return [];

  const previewsById = new Map(previews.map((question) => [question.id, question]));
  const useEnglishSections = paper.english && previews.every(({ section }) => section !== undefined);
  // Build sections from the full paper order before applying the preview allowlist.
  const orderedQuestions = paper.questions.map(({ id, question }) => ({ type: question.type, section: previewsById.get(id)?.section }));
  return getPastExamQuestionGroups(orderedQuestions, paper.configuredTypes, {
    englishSections: useEnglishSections ? englishSections : undefined, mergeTypes: paper.henanMath
  }).flatMap(({ label, indices }, groupIndex) => {
    const questions = indices.flatMap((index) => {
      const { id, sortOrder } = paper.questions[index];
      const preview = previewsById.get(id);
      return preview ? [{ ...preview, number: useEnglishSections ? sortOrder : index + 1 }] : [];
    });
    return questions.length ? [{ id: `preview-group-${groupIndex}`, label, questions }] : [];
  });
}
