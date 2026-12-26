import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { OfficialStudyMaterialViewer } from "@/components/ai-study/official-study-material-viewer";
import { StudentSidebar } from "@/components/student-sidebar";
import { StudyActivityTracker } from "@/components/study-activity-tracker";
import { getCurrentUser } from "@/lib/auth";
import { getPublicStudyEntry } from "@/lib/public-study-entry";
import { ProjectPurchasePage } from "@/components/ai-study/project-purchase-page";
import { getStudyProjectOffer, StudyProjectAccessError } from "@/lib/study-project-access";
import {
  formatOfficialStudyMaterialError,
  getPublicOfficialStudyMaterial
} from "@/lib/official-study-materials";

export const dynamic = "force-dynamic";

export default async function OfficialStudyMaterialPage({
  params
}: {
  params: Promise<{ materialId: string }>;
}) {
  const user = await getCurrentUser();
  const { materialId } = await params;
  const entry = await getPublicStudyEntry("official", materialId, user?.id);
  if (entry.action === "login") redirect(`/login?returnTo=${encodeURIComponent(entry.href)}`);
  if (entry.action === "setup" || entry.action === "mismatch") return <main className="mx-auto max-w-3xl p-8"><h1 className="text-xl font-bold">{entry.action === "setup" ? "请先设置学习方案" : "资料不在当前学习方案范围内"}</h1><Link className="primary-button mt-5 inline-flex" href={entry.action === "setup" ? `/course-center?setup=1&returnTo=${encodeURIComponent(entry.href)}` : "/study-buddy"}>{entry.action === "setup" ? "设置学习方案" : "返回学习搭子"}</Link></main>;
  if (entry.action === "unavailable") notFound();
  try {
    if (user) {
      const offer = await getStudyProjectOffer(user.id, "official", materialId).catch((error) => { if (error instanceof StudyProjectAccessError) return null; throw error; });
      if (offer?.requiresPurchase) return <ProjectPurchasePage offer={offer} />;
    }
    const material = await getPublicOfficialStudyMaterial(materialId, user?.id);
    return (
      <main className="min-h-dvh bg-[#f8fafc] text-[#111827] lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
        {user && <StudyActivityTracker userId={user.id} />}
        <StudentSidebar active="study-buddy" />
        <section className="min-w-0 px-5 pb-12 pt-8 lg:px-10">
          <OfficialStudyMaterialViewer
            backHref="/study-buddy"
            backTitle="返回学习搭子"
            fileUrl={"/api/study-materials/" + material.id + "/file"}
            readingProgressEndpoint={user ? "/api/study-materials/" + material.id + "/reading-progress" : undefined}
            material={material}
          />
        </section>
      </main>
    );
  } catch (error) {
    if (formatOfficialStudyMaterialError(error)?.status === 404 || error instanceof StudyProjectAccessError) {
      notFound();
    }
    throw error;
  }
}
