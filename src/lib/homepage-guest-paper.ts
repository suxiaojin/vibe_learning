import { EnglishPaperError, readEnglishPaper } from "@/lib/english-v1-paper";
import { answersEqual } from "@/lib/learning";
import { getFreeHomepagePastExam } from "@/lib/homepage-past-exam";
import { isHenanThreeYearMath } from "@/lib/henan-math-past-exams";
import { englishImportSections, isQuestionBankAutoGradedForOwner, parseQuestionBankQuestionTypeConfig } from "@/lib/question-bank-types";

type FreePaper = NonNullable<Awaited<ReturnType<typeof getFreeHomepagePastExam>>>;
type Answers = Record<string, string[]>;

function safeAnswer(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().slice(0, 5000)).filter(Boolean).slice(0, 20) : [];
}

function formatEnglishPassage(html: string) {
  const inlineGroups = /[A-Za-z0-9]+(?:[-‐‑][A-Za-z0-9]+)+|\([^()\r\n]{1,40}\)|（[^（）\r\n]{1,40}）/g;
  return html.replace(/<[^>]*>|[^<]+/g, (fragment) => {
    if (fragment === "<p>") return '<p class="whitespace-pre-wrap">';
    if (fragment.startsWith("<")) return fragment;
    return fragment.replace(/&nbsp;|&#0*160;|&#x0*a0;|\u00a0/gi, " ")
      .replace(inlineGroups, (text) => `<span class="inline-block max-w-full break-words whitespace-normal">${text}</span>`);
  });
}

export function getGuestPaperView({ paper, metadata }: FreePaper) {
  if (paper.questionBankStructure === "english_v1") {
    const { groups } = readEnglishPaper(paper);
    const questions = groups.flatMap((group) => {
      const wordBankOptions = group.section === "word_selection" ? Object.entries(group.rows[0].options) : [];
      const sharesWordBank = group.rows.length > 1 && wordBankOptions.length > 0 && group.rows.every((row) =>
        Object.keys(row.options).length === wordBankOptions.length && wordBankOptions.every(([key, text]) => row.options[key] === text));
      return group.rows.map((row, index) => ({
        id: row.entry.question.id, type: englishImportSections[group.section].type, section: group.section, number: row.number,
        material: index === 0 ? formatEnglishPassage(row.contextHtml) : undefined,
        stem: row.prompt === String(row.number) || row.prompt === `第 ${row.number} 空` ? "" :
          group.section === "writing" ? row.promptHtml.replace(/^<p>Part\s+(?:VI|6)\s+Writing\s*\(\s*\d+\s+points?\s*\)<\/p>(?=<p>)/i, "") : row.promptHtml,
        options: (sharesWordBank ? wordBankOptions : Object.entries(row.options)).map(([key, text]) => ({
          key, text: group.section === "judgment" && text === "正确" ? "True" : group.section === "judgment" && text === "错误" ? "False" : text
        })),
        wordBank: sharesWordBank ? (index === 0 ? "start" as const : "continuation" as const) : undefined,
        answer: null, analysis: "", showAnalysis: false, showAiExplanation: false, score: row.entry.score
      }));
    });
    return { questions, questionTypes: [], englishExam: { backHref: "/index#past-papers", sections: Object.entries(englishImportSections).map(([key, { label }]) => ({ key, label })) }, henanMath: false };
  }
  const questions = paper.questions.map(({ question, score }) => ({
    id: question.id, type: question.type, stem: question.stem, options: question.options,
    answer: null, analysis: "", showAnalysis: question.showAnalysis, showAiExplanation: false, score
  }));
  return { questions, questionTypes: parseQuestionBankQuestionTypeConfig(paper.questionTypeConfig) || [], englishExam: undefined,
    henanMath: metadata.ownerType === "major" && isHenanThreeYearMath(metadata.region, metadata.major?.name) };
}

export function gradeGuestPaper({ paper, metadata }: FreePaper, input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const submitted = input as Record<string, unknown>;
  const answers: Answers = {};
  const results: Record<string, "correct" | "wrong" | "submitted"> = {};
  const references: Record<string, { answer: string; analysis: string }> = {};
  let objectiveTotal = 0;
  let objectiveCorrect = 0;
  let subjectiveTotal = 0;
  let objectivePoints = 0;
  let objectivePossiblePoints = 0;
  let allObjectivePointsKnown = true;
  if (paper.questionBankStructure === "english_v1") {
    const rows = readEnglishPaper(paper).groups.flatMap((group) => group.rows);
    for (const row of rows) {
      const { question } = row.entry;
      const isCorrection = row.section === "correction";
      const value = submitted[question.id];
      const raw = isCorrection && Array.isArray(value)
        ? value.slice(0, 2).map((part) => typeof part === "string" ? part.trim().slice(0, 5000) : "")
        : safeAnswer(value);
      const selected = isCorrection ? [raw.length === 2 && /^[A-D]$/.test(raw[0]) ? raw[0] : "", raw.length === 2 ? raw[1] : raw[0] || ""] : raw.slice(0, 1);
      const auto = isCorrection ? Boolean(row.correctionAnswer && row.correction.trim()) :
        Boolean(englishImportSections[row.section].options) && Object.hasOwn(row.options, row.answer);
      const correct = auto && (isCorrection ? selected[0] === row.correctionAnswer && selected[1].trim().replace(/\s+/g, " ") === row.correction.trim().replace(/\s+/g, " ") : selected[0] === row.answer);
      if (auto) {
        objectiveTotal++;
        if (correct) objectiveCorrect++;
        if (row.entry.score == null) allObjectivePointsKnown = false;
        else { objectivePossiblePoints += row.entry.score; if (correct) objectivePoints += row.entry.score; }
      } else subjectiveTotal++;
      references[question.id] = { answer: row.answer, analysis: row.section === "correction" || question.showAnalysis ? row.explanation : "" };
      if (selected.some(Boolean)) { answers[question.id] = selected; results[question.id] = auto ? (correct ? "correct" : "wrong") : "submitted"; }
    }
  } else {
    for (const { question, score } of paper.questions) {
      const selected = safeAnswer(submitted[question.id]);
      const auto = isQuestionBankAutoGradedForOwner(question.type, metadata.ownerType, metadata.ownerName, question.fillBlankScored);
      const correct = auto && answersEqual(selected, question.answer);
      if (auto) {
        objectiveTotal++;
        if (selected.length && correct) objectiveCorrect++;
        if (score == null) allObjectivePointsKnown = false;
        else { objectivePossiblePoints += score; if (selected.length && correct) objectivePoints += score; }
      } else subjectiveTotal++;
      references[question.id] = {
        answer: (Array.isArray(question.answer) ? question.answer : question.answer == null ? [] : [question.answer]).map(String).join("、"),
        analysis: question.showAnalysis ? question.analysis : ""
      };
      if (selected.length) { answers[question.id] = selected; results[question.id] = auto ? (correct ? "correct" : "wrong") : "submitted"; }
    }
  }
  if (!Object.keys(answers).length) return null;
  return { answers, results, references, summary: {
    objectiveCorrect, objectiveTotal, subjectiveTotal,
    ...(objectiveTotal && allObjectivePointsKnown ? { objectivePoints: Number(objectivePoints.toFixed(2)), objectivePossiblePoints: Number(objectivePossiblePoints.toFixed(2)) } : {})
  } };
}

export { EnglishPaperError };
