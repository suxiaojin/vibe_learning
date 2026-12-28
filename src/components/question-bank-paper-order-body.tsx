"use client";

import { Children, cloneElement, isValidElement, useRef, useState, useTransition, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { reorderCopiedQuestionBankPapers } from "@/app/sxjvbcontrol/actions";
import { moveQuestionBankPaper } from "@/lib/question-bank-paper-order";
import { cn } from "@/lib/utils";

type Props = {
  enabled: boolean;
  ownerType: "major" | "public_subject";
  ownerId: string;
  province: string;
  examType: string;
  allPaperIds: string[];
  visiblePaperIds: string[];
  columnCount: number;
  children: ReactNode;
};

function rowId(target: EventTarget | null) {
  return target instanceof Element ? target.closest<HTMLElement>("tr[data-paper-order-id]")?.dataset.paperOrderId : undefined;
}

export function QuestionBankPaperOrderBody({ enabled, ownerType, ownerId, province, examType, allPaperIds, visiblePaperIds, columnCount, children }: Props) {
  const router = useRouter();
  const [order, setOrder] = useState(allPaperIds);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const dragged = useRef<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [targetId, setTargetId] = useState<string | null>(null);

  if (!enabled || !visiblePaperIds.length) return <tbody>{children}</tbody>;

  const rowElements = Children.toArray(children);
  const rows = new Map(visiblePaperIds.map((id, index) => [id, rowElements[index]]));

  function move(from: string, to: string) {
    if (pending) return;
    const next = moveQuestionBankPaper(order, from, to);
    if (next === order) return;
    const originalOrder = order;
    setError("");
    setOrder(next);
    startTransition(async () => {
      try {
        const result = await reorderCopiedQuestionBankPapers({ ownerType, ownerId, province, examType, originalOrder, order: next });
        if (result.error) throw new Error(result.error);
        router.refresh();
      } catch (caught) {
        setOrder(originalOrder);
        setError(caught instanceof Error ? caught.message : "排序保存失败，请重试。");
      }
    });
  }

  function startDrag(event: DragEvent<HTMLTableSectionElement>) {
    if (!(event.target instanceof Element) || !event.target.closest("[data-paper-drag-handle]")) return;
    if (pending) {
      event.preventDefault();
      return;
    }
    const id = rowId(event.target);
    if (!id) return;
    dragged.current = id;
    setDraggedId(id);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", id);
  }

  function clearDrag() {
    dragged.current = null;
    setDraggedId(null);
    setTargetId(null);
  }

  function dragOver(event: DragEvent<HTMLTableSectionElement>) {
    if (!dragged.current || pending) return;
    const id = rowId(event.target);
    if (!id) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setTargetId(id);
  }

  function drop(event: DragEvent<HTMLTableSectionElement>) {
    if (!dragged.current) return;
    event.preventDefault();
    const from = dragged.current;
    const to = rowId(event.target);
    clearDrag();
    if (to) move(from, to);
  }

  function keyDown(event: KeyboardEvent<HTMLTableSectionElement>) {
    if (!(event.target instanceof Element) || !event.target.closest("[data-paper-drag-handle]") ||
      (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    const from = rowId(event.target);
    if (!from) return;
    const visibleOrder = order.filter((id) => rows.has(id));
    const to = visibleOrder[visibleOrder.indexOf(from) + (event.key === "ArrowUp" ? -1 : 1)];
    if (to) {
      event.preventDefault();
      move(from, to);
    }
  }

  return (
    <tbody aria-busy={pending} onDragStart={startDrag} onDragOver={dragOver} onDrop={drop} onDragEnd={clearDrag} onKeyDown={keyDown}>
      {pending || error ? <tr><td className={cn("px-3 py-2 text-xs", error ? "text-red-600" : "text-slate-500")} colSpan={columnCount} role={error ? "alert" : "status"}>{error || "正在保存排序…"}</td></tr> : null}
      {order.filter((id) => rows.has(id)).map((id) => {
        const row = rows.get(id);
        return isValidElement<{ className?: string }>(row) ? cloneElement(row, {
          className: cn(row.props.className, draggedId === id && "opacity-50", targetId === id && draggedId !== id && "outline outline-2 -outline-offset-2 outline-[#006aff]")
        }) : row;
      })}
    </tbody>
  );
}
