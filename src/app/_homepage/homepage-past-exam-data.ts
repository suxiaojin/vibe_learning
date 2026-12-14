import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { indexCourseKey } from "@/lib/index-homepage-config";

type PaperSummary = { id: string; title: string; year: number | null; diamondPrice: number; publicDetailPublished: boolean };

function courseWithPapers(id: string, name: string, papersByCourse: Map<string, PaperSummary[]>) {
  const papers = papersByCourse.get(id);
  return papers ? [{ id, name, papers }] : [];
}

export async function getHomepagePastExamCatalog(db: Pick<Prisma.TransactionClient, "region"> = prisma) {
  const regions = await db.region.findMany({
    where: { status: "active" },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      publicSubjects: {
        where: { publicSubject: { status: "published" } },
        orderBy: [{ publicSubject: { sortOrder: "asc" } }, { publicSubject: { createdAt: "asc" } }],
        select: { publicSubject: { select: { id: true, name: true } } }
      },
      majors: {
        where: { major: { status: "published" } },
        orderBy: [{ major: { sortOrder: "asc" } }, { major: { createdAt: "asc" } }],
        select: { displayName: true, major: { select: { id: true, name: true } } }
      },
      examPapers: {
        where: { paperType: "real_exam", status: "published", isCrossRegionCopy: false },
        orderBy: [{ year: { sort: "desc", nulls: "last" } }, { sortOrder: "asc" }, { id: "asc" }],
        select: {
          id: true, title: true, year: true, diamondPrice: true, ownerType: true,
          publicSubjectId: true, majorId: true, publicDetailPublished: true
        }
      }
    }
  });

  return regions.flatMap((region) => {
    const papersByCourse = {
      public_subject: new Map<string, PaperSummary[]>(),
      major: new Map<string, PaperSummary[]>()
    };

    for (const { ownerType, publicSubjectId, majorId, ...paper } of region.examPapers) {
      const ownerId = ownerType === "public_subject" ? publicSubjectId : majorId;
      if (!ownerId) continue;

      const byOwner = papersByCourse[ownerType];
      const papers = byOwner.get(ownerId);
      if (papers) papers.push(paper);
      else byOwner.set(ownerId, [paper]);
    }

    const publicSubjects = region.publicSubjects.flatMap(({ publicSubject: { id, name } }) =>
      courseWithPapers(id, name, papersByCourse.public_subject)
    );
    const majors = region.majors.flatMap(({ displayName, major: { id, name } }) =>
      courseWithPapers(id, displayName || name, papersByCourse.major)
    );

    return publicSubjects.length || majors.length
      ? [{ id: region.id, name: region.name, publicSubjects, majors }]
      : [];
  });
}

export type HomepagePastExamCatalog = Awaited<ReturnType<typeof getHomepagePastExamCatalog>>;

export function filterHomepagePastExamCatalog(catalog: HomepagePastExamCatalog, selectedPaperIds: string[]): HomepagePastExamCatalog {
  const selected = new Set(selectedPaperIds);
  return catalog.map((region) => ({
    ...region,
    publicSubjects: region.publicSubjects.map((subject) => ({
      ...subject, papers: subject.papers.filter(({ id }) => selected.has(id))
    })),
    majors: region.majors.map((major) => ({
      ...major, papers: major.papers.filter(({ id }) => selected.has(id))
    }))
  }));
}

export function listIndexPastExamGroups(catalog: HomepagePastExamCatalog) {
  return catalog.map(({ id, name, publicSubjects, majors }) => ({
    id, name,
    courses: [
      ...publicSubjects.map((course) => ({ ...course, key: indexCourseKey(id, "public", course.id), kind: "公共课" as const })),
      ...majors.map((course) => ({ ...course, key: indexCourseKey(id, "major", course.id), kind: "专业课" as const }))
    ]
  }));
}
