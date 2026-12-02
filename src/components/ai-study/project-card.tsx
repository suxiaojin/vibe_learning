"use client";

import { type KeyboardEvent, type MouseEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Pencil, Trash2, X } from "lucide-react";
import { ProjectDiamondPrice } from "@/components/ai-study/project-diamond-price";
import { ProjectPurchaseFeedback } from "@/components/ai-study/project-purchase-feedback";
import { GuestLoginNotice, useGuestLoginReminder } from "@/components/guest-login-reminder";
import { useProjectPurchase } from "@/components/ai-study/use-project-purchase";

type ProjectStatus = "draft" | "processing" | "ready" | "failed" | "archived";

type GenerationProgress = {
  learningAvailable?: boolean;
  status?: ProjectStatus;
  percent?: number;
  text?: string;
  stage?: string;
};

type ProjectCardProps = {
  id: string;
  title: string;
  status: ProjectStatus;
  masteredCount?: number;
  knowledgeCount?: number;
  sourceCount?: number;
  ownerName?: string;
  ownerProfileHref?: string;
  learnerText?: string;
  guest?: boolean;
  canManage?: boolean;
  contentOverview?: string;
  diamondPrice?: number;
  purchased?: boolean;
  owned?: boolean;
  generationPercent?: number;
  generationText?: string;
  learningAvailable?: boolean;
  linkedPartCount?: number;
};

const statusLabels = {
  draft: "待开始",
  processing: "生成中",
  ready: "学习中",
  failed: "部分内容待处理",
  archived: "已归档"
};

const statusClasses = {
  draft: "bg-[#14a61f] text-white",
  processing: "bg-[#fff4d6] text-[#a56800]",
  ready: "bg-[#eaf8ec] text-[#12a425]",
  failed: "bg-[#ffe7e7] text-[#c93c3c]",
  archived: "bg-[#eef1f5] text-[#8b95a1]"
};

export function AiStudyProjectCard({
  id,
  title,
  status,
  guest = false,
  contentOverview = "",
  diamondPrice,
  purchased = false,
  owned = false,
  ownerName = "",
  ownerProfileHref = "",
  canManage = false,
  generationPercent,
  generationText,
  learningAvailable = false,
  linkedPartCount
}: ProjectCardProps) {
  const router = useRouter();
  const { notice, remind } = useGuestLoginReminder();
  const purchase = useProjectPurchase({ kind: "ai", id, title, diamondPrice: diamondPrice ?? 0, purchased, owned });
  const inputRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [currentTitle, setCurrentTitle] = useState(title);
  const [draftTitle, setDraftTitle] = useState(title.slice(0, 35));
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isTitleOverflowing, setIsTitleOverflowing] = useState(false);
  const [error, setError] = useState("");
  const [displayStatus, setDisplayStatus] = useState(status);
  const [displayGeneration, setDisplayGeneration] = useState<GenerationProgress>({
    learningAvailable,
    percent: generationPercent,
    text: generationText
  });
  const terminalRefreshRef = useRef<ProjectStatus | null>(status === "processing" ? null : status);
  const splitRefreshRef = useRef(false);

  useEffect(() => {
    setCurrentTitle(title);
    setDraftTitle(title.slice(0, 35));
  }, [title]);

  useEffect(() => {
    setDisplayStatus(status);
    setDisplayGeneration({
      learningAvailable,
      percent: generationPercent,
      text: generationText
    });
    terminalRefreshRef.current = status === "processing" ? null : status;
  }, [generationPercent, generationText, status, learningAvailable]);

  useEffect(() => {
    const titleElement = titleRef.current;
    if (!titleElement) {
      return;
    }
    const measuredTitleElement = titleElement;

    function updateTitleOverflow() {
      setIsTitleOverflowing(
        measuredTitleElement.scrollHeight > measuredTitleElement.clientHeight + 1 ||
          measuredTitleElement.scrollWidth > measuredTitleElement.clientWidth + 1
      );
    }

    updateTitleOverflow();
    window.addEventListener("resize", updateTitleOverflow);
    const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateTitleOverflow);
    resizeObserver?.observe(measuredTitleElement);

    return () => {
      window.removeEventListener("resize", updateTitleOverflow);
      resizeObserver?.disconnect();
    };
  }, [currentTitle]);

  useEffect(() => {
    if (status !== "processing" || learningAvailable) {
      return;
    }

    let disposed = false;
    let timer: number | null = null;

    async function pollProgress() {
      try {
        const progress = await fetchAiStudyProjectProgress(id);
        if (disposed) {
          return;
        }

        setDisplayGeneration({
          learningAvailable: progress.learningAvailable,
          percent: progress.percent,
          text: progress.text
        });

        if (progress.status) {
          setDisplayStatus(progress.status);
        }

        if (!splitRefreshRef.current && !title.startsWith("[Part.") && progress.stage === "submitting_to_mineru") {
          splitRefreshRef.current = true;
          router.refresh();
        }

        if (progress.learningAvailable || progress.status === "ready" || progress.status === "failed") {
          if (terminalRefreshRef.current !== (progress.status ?? "processing")) {
            terminalRefreshRef.current = progress.status ?? "processing";
            router.refresh();
          }
          return;
        }
      } catch {
        // Keep the current card state; the next poll or a manual refresh can recover.
      }

      if (!disposed) {
        timer = window.setTimeout(pollProgress, 3000);
      }
    }

    void pollProgress();

    return () => {
      disposed = true;
      if (timer) {
        window.clearTimeout(timer);
      }
    };
  }, [id, router, status, learningAvailable, title]);

  const isGenerating = displayStatus === "processing" && !displayGeneration.learningAvailable;
  const isFailed = displayStatus === "failed" && !displayGeneration.learningAvailable;
  const canOpenProject = Boolean(displayGeneration.learningAvailable) || (!isGenerating && !isFailed);
  const failedDisplayText = displayGeneration.text || "项目生成失败";
  const shownGenerationPercent = Math.max(1, Math.min(displayGeneration.percent || 8, 99));
  const overviewText = contentOverview.trim() || "暂无内容概述";
  const canSubmitRename = Boolean(draftTitle.trim()) && !isSaving;

  function openProject() {
    if (guest) {
      remind();
      return;
    }
    if (!canOpenProject || purchase.pending) {
      return;
    }
    if (diamondPrice !== undefined) {
      void purchase.open();
      return;
    }
    router.push(`/study-buddy/${id}`);
  }

  function handleCardClick(event: MouseEvent<HTMLElement>) {
    if (!canOpenProject) {
      return;
    }
    if ((event.target as HTMLElement).closest("[data-card-action]")) {
      return;
    }
    openProject();
  }

  function handleCardKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!canOpenProject) {
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }
    if ((event.target as HTMLElement).closest("[data-card-action]")) {
      return;
    }
    event.preventDefault();
    openProject();
  }

  function openRename() {
    if (!canManage) {
      return;
    }
    setDraftTitle(currentTitle.slice(0, 35));
    setError("");
    setRenameOpen(true);
    window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 30);
  }

  async function renameProject() {
    const nextTitle = draftTitle.trim();
    if (!nextTitle || isSaving) {
      return;
    }

    setIsSaving(true);
    setError("");
    try {
      await patchJson(`/api/ai-study/projects/${id}`, { title: nextTitle });
      setCurrentTitle(nextTitle);
      setRenameOpen(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "重命名失败，请稍后重试。");
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteProject() {
    if (!canManage || isSaving) {
      return;
    }

    setIsSaving(true);
    setError("");
    try {
      await deleteProjectRequest(id);
      setDeleteOpen(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "删除失败，请稍后重试。");
      setIsSaving(false);
    }
  }

  async function cancelGeneratingProject() {
    if (!canManage || isSaving) {
      return;
    }

    setIsSaving(true);
    setError("");
    try {
      await deleteProjectRequest(id);
      setCancelOpen(false);
      setDisplayStatus("archived");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "取消失败，请稍后重试。");
      setIsSaving(false);
    }
  }

  async function retryFailedProject(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    if (!canManage || isSaving) return;
    setIsSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/ai-study/projects/${id}/retry`, { method: "POST" });
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
        throw new Error(payload?.error?.message || `请求失败：HTTP ${response.status}`);
      }
      setDisplayStatus("processing");
      setDisplayGeneration({ learningAvailable: false, percent: 8, text: "等待重新处理..." });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "重试失败，请稍后重试。");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <article
        aria-busy={purchase.pending}
        aria-label={canOpenProject ? `查看 ${currentTitle}` : currentTitle}
        className={`group relative h-[206px] w-full max-w-[284px] overflow-visible rounded-[24px] border p-5 shadow-[0_2px_30px_rgba(83,108,143,0.04)] outline-none transition hover:z-20 focus-within:z-20 focus-visible:ring-4 focus-visible:ring-[#16a329]/20 ${
          isGenerating
            ? `${canOpenProject ? "cursor-pointer" : "cursor-default"} border-[#6f786f] bg-[linear-gradient(135deg,#7b8477_0%,#5f625e_55%,#4e504e_100%)] text-white`
            : canOpenProject
              ? "cursor-pointer border-[#eeeeee] bg-white hover:-translate-y-0.5 hover:shadow-[0_8px_32px_rgba(83,108,143,0.08)]"
              : "cursor-default border-[#eeeeee] bg-white"
        }`}
        onClick={handleCardClick}
        onKeyDown={handleCardKeyDown}
        role={canOpenProject ? guest ? "button" : "link" : "article"}
        tabIndex={canOpenProject ? 0 : -1}
      >
        {guest && <GuestLoginNotice visible={notice} message="登录后可查看项目" />}
        {isGenerating ? (
          <span className="absolute right-4 top-4 rounded-[10px] bg-[#1f2c16]/85 px-2.5 py-1 text-[13px] font-black text-[#d8ff60] shadow-[0_8px_18px_rgba(15,23,42,0.18)]">
            {shownGenerationPercent}%
          </span>
        ) : null}
        {isTitleOverflowing ? (
          <div className="pointer-events-none invisible absolute -top-[52px] left-0 z-50 max-w-[340px] rounded-[4px] bg-[#111827] px-2.5 py-2 text-[12px] font-semibold leading-[1.45] text-white opacity-0 shadow-[0_10px_24px_rgba(15,23,42,0.22)] transition duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
            {currentTitle}
          </div>
        ) : null}
        <div className="relative z-10 h-full">
          <h3 ref={titleRef} className={`line-clamp-2 pr-[74px] text-[18px] font-semibold leading-[1.45] tracking-normal ${isGenerating ? "text-white" : "text-[#1d2430]"}`}>
            {currentTitle}
          </h3>
          <img
            alt=""
            className={`absolute bottom-[42px] right-0 h-[58px] w-[43px] rounded-[8px] border border-[#edf0f2] bg-white object-cover shadow-[0_3px_10px_rgba(16,24,40,0.10)] ${isGenerating ? "opacity-95" : ""}`}
            height={60}
            src="/ai-study/study-material-thumb.png"
            width={43}
          />

          <div className="mt-3 w-[172px]">
            {displayStatus === "draft" ? (
              <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-bold ${statusClasses[displayStatus]}`}>
                {statusLabels[displayStatus]}
              </span>
            ) : null}
            {isGenerating ? (
              <p className="truncate text-[12px] font-black leading-4 text-white/90">
                <AnimatedTrailingDotsText text={displayGeneration.text || "正在解析资料..."} />
              </p>
            ) : null}
            {isFailed ? (
              <div>
                <p className="h-4 min-w-0 truncate text-[12px] font-bold leading-4 text-[#f04438]">{failedDisplayText}</p>
                {canManage ? <button className="mt-2 rounded-lg border border-[#f04438] px-3 py-1 text-xs font-semibold text-[#b42318] hover:bg-[#fff4f3] disabled:opacity-50" data-card-action disabled={isSaving} onClick={retryFailedProject} type="button">{isSaving ? "重试中..." : "重试本部分"}</button> : null}
                {error ? <p className="mt-1 truncate text-xs text-[#b42318]" title={error}>{error}</p> : null}
              </div>
            ) : null}
            {displayStatus !== "draft" && !isFailed && !isGenerating ? (
              <p className="line-clamp-2 text-[14px] font-normal leading-6 text-[#667085] transition-all duration-150 group-hover:line-clamp-4">
                {overviewText}
              </p>
            ) : null}
            {isGenerating ? (
              <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-white/20">
                <span className="block h-full rounded-full bg-[#d8ff60]" style={{ width: `${shownGenerationPercent}%` }} />
              </div>
            ) : null}
          </div>

          {!isGenerating ? (
            <div className="absolute bottom-0 left-0 right-0 flex h-7 items-center justify-between gap-3 text-[13px] leading-none text-[#98a2b3]">
              {diamondPrice !== undefined ? <ProjectDiamondPrice diamondPrice={purchase.diamondPrice} pending={purchase.pending} purchased={purchase.purchased} /> : null}
              <div className={diamondPrice !== undefined ? "ml-auto min-w-0 text-right" : "min-w-0 pr-2"}>
                {ownerProfileHref ? (
                  <span className="block truncate" title={`创建者：@${ownerName}`}>
                    创建者：
                    <Link
                      className="font-bold text-[#53627a] transition hover:text-[#12a425] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#12a425]"
                      data-card-action
                      href={ownerProfileHref}
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                    >
                      @{ownerName}
                    </Link>
                  </span>
                ) : (
                  <span className="block truncate">AI生成，注意核实</span>
                )}
              </div>
              {canManage ? (
                <div
                  className="group/actions relative z-40 -m-2 p-2 cursor-default"
                  data-card-action
                  onClick={(event) => event.stopPropagation()}
                  onKeyDown={(event) => event.stopPropagation()}
                >
                  <button aria-label="更多项目操作" className="grid size-8 place-items-center rounded-full text-[#aab4c2] transition hover:bg-[#f1f4f7] hover:text-[#536072]" title="更多项目操作" type="button">
                    <MoreHorizontal size={18} />
                  </button>
                  <div className="invisible absolute bottom-10 right-2 z-[90] w-[180px] translate-y-1 rounded-[12px] border border-[#edf0f4] bg-white py-2 opacity-0 shadow-[0_16px_42px_rgba(16,24,40,0.16)] transition group-hover/actions:visible group-hover/actions:translate-y-0 group-hover/actions:opacity-100 group-focus-within/actions:visible group-focus-within/actions:translate-y-0 group-focus-within/actions:opacity-100">
                    {displayStatus === "failed" ? <button className="flex h-11 w-full items-center gap-3 px-4 text-left text-[15px] font-medium text-[#1d2430] hover:bg-[#f7f8fa]" disabled={isSaving} onClick={retryFailedProject} type="button">重试本部分</button> : null}
                    <button className="flex h-11 w-full items-center gap-3 px-4 text-left text-[15px] font-medium text-[#1d2430] hover:bg-[#f7f8fa]" onClick={openRename} type="button">
                      <Pencil size={17} />
                      重命名
                    </button>
                    <button className="flex h-11 w-full items-center gap-3 px-4 text-left text-[15px] font-medium text-[#1d2430] hover:bg-[#fff4f4]" onClick={() => setDeleteOpen(true)} type="button">
                      <Trash2 size={17} />
                      {linkedPartCount && linkedPartCount > 1 ? "删除整本项目" : "删除项目"}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
        {isGenerating ? (
          <div className="absolute bottom-5 left-5 right-5 z-20">
            {canManage ? (
              <button
                className="absolute bottom-0 right-0 z-30 h-8 min-w-[56px] rounded-[10px] border border-white/75 px-3 text-[12px] font-black text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
                data-card-action
                disabled={isSaving}
                onClick={(event) => {
                  event.stopPropagation();
                  if (displayGeneration.learningAvailable) {
                    openProject();
                  } else {
                    setError("");
                    setCancelOpen(true);
                  }
                }}
                type="button"
              >
                {displayGeneration.learningAvailable ? "进入学习" : isSaving ? "取消中" : "取消"}
              </button>
            ) : null}
          </div>
        ) : null}
      </article>
      {!guest && <ProjectPurchaseFeedback {...purchase.dialogProps} />}

      {cancelOpen ? (
        <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/50 px-4 pt-[165px]">
          <div role="dialog" aria-modal="true" aria-labelledby="cancel-project-title" aria-describedby="cancel-project-description"
            className="w-full max-w-[432px] rounded-[10px] bg-white px-6 pb-6 pt-5 shadow-[0_24px_72px_rgba(15,23,42,0.22)]">
            <div className="flex items-center justify-between">
              <h2 id="cancel-project-title" className="text-[22px] font-black tracking-normal text-[#101828]">取消项目生成？</h2>
              <button className="grid size-8 place-items-center rounded-full text-[#111827] transition hover:bg-[#f2f4f7]" aria-label="关闭" disabled={isSaving} onClick={() => setCancelOpen(false)} type="button">
                <X size={20} />
              </button>
            </div>
            <p id="cancel-project-description" className="mt-7 text-[14px] font-medium text-[#344054]">确认后将删除该项目及学习进度。若项目已拆分，所有部分也将被删除。</p>
            {error ? <p role="alert" className="mt-3 text-sm font-semibold text-[#d92d20]">{error}</p> : null}
            <div className="mt-12 flex justify-end gap-6">
              <button className="h-10 w-[94px] rounded-[9px] border border-[#d3d9e4] bg-white text-[15px] font-bold text-[#344054] transition hover:bg-[#f8fafc]" disabled={isSaving} onClick={() => setCancelOpen(false)} type="button">
                继续生成
              </button>
              <button className="h-10 w-[94px] rounded-[9px] bg-[#ff4d55] text-[15px] font-bold text-white transition hover:bg-[#f13f48] disabled:cursor-not-allowed disabled:opacity-60" disabled={isSaving} onClick={cancelGeneratingProject} type="button">
                {isSaving ? "取消中" : "确认取消"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {renameOpen ? (
        <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/50 px-4 pt-[165px]">
          <div className="w-full max-w-[428px] rounded-[10px] bg-white px-6 pb-6 pt-5 shadow-[0_24px_72px_rgba(15,23,42,0.22)]">
            <div className="flex items-center justify-between">
              <h2 className="text-[22px] font-black tracking-normal text-[#101828]">编辑项目名称</h2>
              <button className="grid size-8 place-items-center rounded-full text-[#111827] transition hover:bg-[#f2f4f7]" onClick={() => setRenameOpen(false)} type="button">
                <X size={20} />
              </button>
            </div>
            <div className="relative mt-5">
              <input
                ref={inputRef}
                className="h-10 w-full rounded-[10px] border border-[#1d2430] bg-white px-3 pr-14 text-[14px] font-medium text-[#15223b] outline-none"
                maxLength={35}
                onChange={(event) => setDraftTitle(event.target.value)}
                value={draftTitle}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[12px] font-medium text-[#98a2b3]">{draftTitle.length}/35</span>
            </div>
            {error ? <p className="mt-3 text-sm font-semibold text-[#d92d20]">{error}</p> : null}
            <div className="mt-6 flex justify-end gap-6">
              <button className="h-10 w-[94px] rounded-[9px] border border-[#d3d9e4] bg-white text-[15px] font-bold text-[#344054] transition hover:bg-[#f8fafc]" disabled={isSaving} onClick={() => setRenameOpen(false)} type="button">
                取消
              </button>
              <button className={`h-10 w-[94px] rounded-[9px] text-[15px] font-bold text-white transition ${
                canSubmitRename
                  ? "bg-[#5268ff] shadow-[0_8px_18px_rgba(82,104,255,0.24)] hover:bg-[#4058f2]"
                  : "cursor-not-allowed bg-[#d6deee]"
              }`} disabled={!canSubmitRename} onClick={renameProject} type="button">
                确认
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {deleteOpen ? (
        <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/50 px-4 pt-[165px]">
          <div className="w-full max-w-[432px] rounded-[10px] bg-white px-6 pb-6 pt-5 shadow-[0_24px_72px_rgba(15,23,42,0.22)]">
            <div className="flex items-center justify-between">
              <h2 className="text-[22px] font-black tracking-normal text-[#101828]">提示</h2>
              <button className="grid size-8 place-items-center rounded-full text-[#111827] transition hover:bg-[#f2f4f7]" disabled={isSaving} onClick={() => setDeleteOpen(false)} type="button">
                <X size={20} />
              </button>
            </div>
            <p className="mt-7 text-[14px] font-medium text-[#344054]">{linkedPartCount && linkedPartCount > 1 ? `删除后这份 PDF 的 ${linkedPartCount} 个部分及学习进度均无法恢复，是否确认删除？` : "删除后项目以及学习进度无法恢复，是否确认删除？"}</p>
            {error ? <p className="mt-3 text-sm font-semibold text-[#d92d20]">{error}</p> : null}
            <div className="mt-12 flex justify-end gap-6">
              <button className="h-10 w-[94px] rounded-[9px] border border-[#d3d9e4] bg-white text-[15px] font-bold text-[#344054] transition hover:bg-[#f8fafc]" disabled={isSaving} onClick={() => setDeleteOpen(false)} type="button">
                取消
              </button>
              <button className="h-10 w-[94px] rounded-[9px] bg-[#ff4d55] text-[15px] font-bold text-white transition hover:bg-[#f13f48] disabled:cursor-not-allowed disabled:opacity-60" disabled={isSaving} onClick={deleteProject} type="button">
                确认删除
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

async function patchJson(url: string, body: unknown) {
  return sendJson("PATCH", url, body);
}

async function sendJson(method: "PATCH", url: string, body: unknown) {
  const response = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
  const payload = await response.json().catch(() => null) as { ok?: boolean; error?: { message?: string } } | null;
  if (response.ok && payload?.ok) {
    return payload;
  }
  throw new Error(payload?.error?.message || `请求失败：HTTP ${response.status}`);
}

async function deleteProjectRequest(projectId: string) {
  const response = await fetch(`/api/ai-study/projects/${projectId}`, { method: "DELETE" });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(payload?.error?.message || `请求失败：HTTP ${response.status}`);
  }
}

async function fetchAiStudyProjectProgress(projectId: string) {
  const response = await fetch(`/api/ai-study/projects/${projectId}/progress`, {
    cache: "no-store"
  });
  const payload = await response.json().catch(() => null) as {
    ok?: boolean;
    data?: { generationProgress?: GenerationProgress };
    error?: { message?: string };
  } | null;

  if (response.ok && payload?.ok && payload.data?.generationProgress) {
    return payload.data.generationProgress;
  }

  throw new Error(payload?.error?.message || `请求失败：HTTP ${response.status}`);
}

function AnimatedTrailingDotsText({ text }: { text: string }) {
  const trimmedText = text.trim();
  const match = trimmedText.match(/^(.*?)([.。…]{1,3})$/);
  const baseText = match ? match[1].trimEnd() : trimmedText;

  return (
    <>
      <span>{baseText}</span>
      {match ? (
        <span className="ml-0.5 inline-flex w-3 justify-between align-baseline" aria-hidden="true">
          {[0, 1, 2].map((index) => (
            <span
              key={index}
              className="inline-block animate-bounce leading-none"
              style={{ animationDelay: `${index * 120}ms`, animationDuration: "900ms" }}
            >
              .
            </span>
          ))}
        </span>
      ) : null}
    </>
  );
}
