"use client";

import Link from "next/link";
import { BookOpen, FileText, ShieldCheck } from "lucide-react";
import { ProjectDiamondPrice } from "@/components/ai-study/project-diamond-price";
import { ProjectPurchaseFeedback } from "@/components/ai-study/project-purchase-feedback";
import { useProjectPurchase } from "@/components/ai-study/use-project-purchase";
import { PublicStudyOpenButton } from "@/components/ai-study/public-study-open";

export type OfficialStudyMaterialCardItem = {
  kind: "official-material";
  id: string;
  title: string;
  description: string;
  tag: string;
  fileType: "pdf" | "word";
  fileSizeBytes: number;
  diamondPrice: number;
  purchased?: boolean;
};

const materialCardClass = "group relative block h-[206px] w-full max-w-[284px] overflow-hidden rounded-[24px] border border-[#dcefe0] bg-[linear-gradient(145deg,#ffffff_0%,#fbfffc_62%,#f0faef_100%)] p-5 text-left shadow-[0_2px_30px_rgba(83,108,143,0.05)] outline-none transition hover:-translate-y-0.5 hover:border-[#bde3c3] hover:shadow-[0_10px_34px_rgba(24,130,48,0.10)] focus-visible:ring-4 focus-visible:ring-[#16a329]/20";

export function OfficialStudyMaterialCard({ material, guest = false, unrestrictedEntry = false }: { material: OfficialStudyMaterialCardItem; guest?: boolean; unrestrictedEntry?: boolean }) {
  if (guest || unrestrictedEntry) return <PublicStudyOpenButton kind="official" id={material.id} className={materialCardClass} label={`查看 ${material.title}`}>
    <MaterialCardContent material={material} diamondPrice={material.diamondPrice} />
  </PublicStudyOpenButton>;
  return <SignedInMaterialCard material={material} />;
}

function SignedInMaterialCard({ material }: { material: OfficialStudyMaterialCardItem }) {
  const purchase = useProjectPurchase({ ...material, kind: "official" });
  return (
    <>
    <Link
      aria-busy={purchase.pending}
      className={materialCardClass}
      href={`/study-buddy/materials/${material.id}`}
      prefetch={false}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        void purchase.open();
      }}
    ><MaterialCardContent material={material} diamondPrice={purchase.diamondPrice} pending={purchase.pending} purchased={purchase.purchased} /></Link>
    <ProjectPurchaseFeedback {...purchase.dialogProps} />
    </>
  );
}

function MaterialCardContent({ material, diamondPrice, pending, purchased }: {
  material: OfficialStudyMaterialCardItem; diamondPrice: number; pending?: boolean; purchased?: boolean;
}) {
  const description = material.description.trim();
  return <>
      <span className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 rounded-md bg-[#eaf8ec] px-2 py-1 text-[11px] font-semibold text-[#108a20]">
          <ShieldCheck size={13} />官方资料
        </span>
        {material.fileType === "word" ? (
          <span className="rounded-md bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700">Word</span>
        ) : null}
      </span>

      <span className="mt-3 line-clamp-2 pr-10 text-[18px] font-semibold leading-[1.45] text-[#1d2430]" role="heading" aria-level={3}>{material.title}</span>
      {description ? (
        <span className="mt-2 block w-[190px]">
          <span className="line-clamp-2 text-[14px] font-normal leading-6 text-[#667085]">{description}</span>
        </span>
      ) : null}

      <span className="absolute bottom-[46px] right-5 grid size-12 place-items-center rounded-xl border border-white bg-white/90 text-[#16a329] shadow-[0_7px_18px_rgba(16,24,40,0.10)] transition group-hover:scale-105">
        <BookOpen size={24} />
      </span>

      <span className="absolute bottom-5 left-5 right-5 flex h-7 items-center justify-between gap-3 text-[12px] text-[#98a2b3]">
        <ProjectDiamondPrice diamondPrice={diamondPrice} pending={pending} purchased={purchased} />
        <span className="inline-flex shrink-0 items-center gap-1">
          <FileText size={12} />
          {formatBytes(material.fileSizeBytes)}
        </span>
      </span>
  </>;
}

function formatBytes(value: number) {
  if (value < 1024 * 1024) {
    return `${Math.max(1, Math.round(value / 1024))}KB`;
  }
  return `${(value / 1024 / 1024).toFixed(1)}MB`;
}
