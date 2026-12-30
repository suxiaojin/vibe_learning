import Link from "next/link";
import { ChevronLeft, ChevronRight, Mail, Send } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { renderNotificationTemplateHtml, renderNotificationTemplateText, sanitizeNotificationHtml, stripNotificationHtml } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

type Channel = "in_app" | "email";
type Tone = "success" | "muted" | "warning" | "error" | "info";

type NotificationRecord = {
  id: string;
  title: string;
  contentHtml: string;
  source: string;
  sender: string | null;
  recipientLabel: string;
  recipientDetail?: string;
  statusLabel: string;
  tone: Tone;
  time: Date;
  timeLabel: string;
  error?: string | null;
};

const pageSize = 10;
const sourceLabels: Record<string, string> = {
  manual: "立即发送", immediate: "立即发送", scheduled: "定时发送", automated: "自动发送"
};
const toneClasses: Record<Tone, string> = {
  success: "bg-teal/10 text-teal",
  muted: "bg-slate-100 text-slate-500",
  warning: "bg-amber-50 text-amber-700",
  error: "bg-red-50 text-red-700",
  info: "bg-blue-50 text-blue-700"
};

function formatTime(date: Date) {
  return date.toLocaleString("zh-CN", {
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Shanghai"
  });
}

function recordsHref(studentId: string, channel: Channel, page = 1) {
  const params = new URLSearchParams({ tab: "notifications", notificationChannel: channel });
  if (page > 1) params.set("notificationPage", String(page));
  return `/sxjvbcontrol/students/${studentId}?${params.toString()}`;
}

async function loadInAppRecords(where: Prisma.NotificationRecipientWhereInput, skip: number): Promise<NotificationRecord[]> {
  const receipts = await prisma.notificationRecipient.findMany({
    where, orderBy: [{ deliveredAt: "desc" }, { id: "desc" }], skip, take: pageSize,
    select: {
      id: true, deliveredAt: true, readAt: true,
      notification: { select: { title: true, contentHtml: true, source: true, status: true, expiresAt: true, author: { select: { username: true } } } }
    }
  });
  return receipts.map(({ id, deliveredAt, readAt, notification }) => {
    const withdrawn = notification.status === "archived";
    const expired = Boolean(notification.expiresAt && notification.expiresAt <= new Date());
    return {
      id, title: notification.title, contentHtml: notification.contentHtml, source: notification.source,
      sender: notification.author?.username ?? null,
      recipientLabel: readAt ? "已读" : "未读",
      recipientDetail: readAt ? formatTime(readAt) : undefined,
      statusLabel: withdrawn ? "已撤回" : expired ? "已过期" : "已发送",
      tone: withdrawn || expired ? "muted" : "success",
      time: deliveredAt, timeLabel: "送达时间"
    };
  });
}

function emailState(deliveryStatus: string, jobStatus: string): { label: string; tone: Tone } {
  if (deliveryStatus === "sent") return { label: "发送成功", tone: "success" };
  if (deliveryStatus === "skipped") return { label: "已跳过", tone: "muted" };
  if (deliveryStatus === "failed") return { label: "发送失败", tone: "error" };
  if (jobStatus === "cancelled") return { label: "已取消", tone: "muted" };
  if (jobStatus === "failed") return { label: "发送失败", tone: "error" };
  return jobStatus === "processing" ? { label: "正在发送", tone: "info" } : { label: "等待发送", tone: "warning" };
}

async function loadEmailRecords(where: Prisma.NotificationDispatchRecipientWhereInput, skip: number): Promise<NotificationRecord[]> {
  const recipients = await prisma.notificationDispatchRecipient.findMany({
    where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take: pageSize,
    select: {
      id: true, usernameSnapshot: true, provinceSnapshot: true, studySystemSnapshot: true, majorNameSnapshot: true,
      emailSnapshot: true, deliveryStatus: true, deliveredAt: true, failedAt: true, deliveryLastError: true,
      job: { select: { titleSnapshot: true, contentHtmlSnapshot: true, type: true, status: true, scheduledAt: true, cancelledAt: true, failedAt: true, author: { select: { username: true } } } }
    }
  });
  return recipients.map((recipient) => {
    const { job } = recipient;
    const state = emailState(recipient.deliveryStatus, job.status);
    const variables = {
      username: recipient.usernameSnapshot,
      email: recipient.emailSnapshot || "",
      province: recipient.provinceSnapshot || "",
      studySystem: recipient.studySystemSnapshot || "",
      majorName: recipient.majorNameSnapshot || ""
    };
    const failedAt = recipient.failedAt || job.failedAt;
    return {
      id: recipient.id,
      title: renderNotificationTemplateText(job.titleSnapshot, variables),
      contentHtml: renderNotificationTemplateHtml(job.contentHtmlSnapshot, variables),
      source: job.type, sender: job.author?.username ?? null,
      recipientLabel: recipient.emailSnapshot || "暂无邮箱",
      statusLabel: state.label, tone: state.tone,
      time: recipient.deliveredAt || failedAt || job.cancelledAt || job.scheduledAt,
      timeLabel: recipient.deliveredAt ? "发送时间" : failedAt ? "处理时间" : job.cancelledAt ? "取消时间" : "计划发送时间",
      error: recipient.deliveryLastError
    };
  });
}

export async function StudentNotificationRecords({ studentId, channel: requestedChannel, page: requestedPage }: {
  studentId: string; channel?: string; page?: string;
}) {
  const channel: Channel = requestedChannel === "email" ? "email" : "in_app";
  const inAppWhere: Prisma.NotificationRecipientWhereInput = { userId: studentId, notification: { status: { in: ["sent", "archived"] } } };
  const emailWhere: Prisma.NotificationDispatchRecipientWhereInput = { userId: studentId, job: { channel: "email" } };
  const [inAppCount, emailCount] = await Promise.all([
    prisma.notificationRecipient.count({ where: inAppWhere }),
    prisma.notificationDispatchRecipient.count({ where: emailWhere })
  ]);
  const total = channel === "email" ? emailCount : inAppCount;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const parsedPage = Number(requestedPage || 1);
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? Math.min(parsedPage, totalPages) : 1;
  const skip = (page - 1) * pageSize;
  const records = channel === "email" ? await loadEmailRecords(emailWhere, skip) : await loadInAppRecords(inAppWhere, skip);
  const channels = [
    { key: "in_app" as const, label: "站内通知", count: inAppCount, icon: Send },
    { key: "email" as const, label: "邮件通知", count: emailCount, icon: Mail }
  ];

  return (
    <div className="space-y-4 p-5 sm:px-8">
      <nav aria-label="通知渠道" className="flex flex-wrap gap-3">
        {channels.map(({ key, label, count, icon: Icon }) => (
          <Link key={key} href={recordsHref(studentId, key)} aria-current={channel === key ? "page" : undefined}
            className={cn("inline-flex items-center gap-2 rounded border px-4 py-2 text-sm font-semibold", channel === key ? "border-teal bg-teal/10 text-teal" : "border-slate-200 text-slate-600 hover:bg-slate-50")}>
            <Icon size={16} aria-hidden="true" />{label}<span className="rounded-full bg-white px-2 py-0.5 text-xs">{count}</span>
          </Link>
        ))}
      </nav>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[780px] border-separate border-spacing-0 text-left text-sm">
          <thead><tr className="text-slate-500">
            <th className="w-[42%] border-b border-slate-200 py-3 pr-4 font-semibold">标题与内容</th>
            <th className="border-b border-slate-200 py-3 pr-4 font-semibold">{channel === "email" ? "收件邮箱" : "阅读状态"}</th>
            <th className="border-b border-slate-200 py-3 pr-4 font-semibold">来源</th>
            <th className="border-b border-slate-200 py-3 pr-4 font-semibold">发送状态</th>
            <th className="border-b border-slate-200 py-3 font-semibold">时间</th>
          </tr></thead>
          <tbody>
            {!records.length ? <tr><td className="py-12 text-center text-slate-500" colSpan={5}>暂无{channel === "email" ? "邮件" : "站内"}通知记录。</td></tr> : records.map((record) => (
              <tr key={record.id} className="align-top text-slate-700">
                <td className="border-b border-slate-100 py-4 pr-4">
                  <p className="break-words font-bold text-ink">{record.title}</p>
                  <p className="mt-1 line-clamp-2 break-words text-xs leading-5 text-slate-500">{stripNotificationHtml(record.contentHtml)}</p>
                  <details className="mt-2 text-xs">
                    <summary className="cursor-pointer font-semibold text-teal">查看完整内容</summary>
                    <div className="mt-2 max-h-80 overflow-auto break-words rounded border border-slate-200 bg-slate-50 p-3 text-sm leading-6 [&_img]:h-auto [&_img]:max-w-full [&_a]:text-teal [&_a]:underline" dangerouslySetInnerHTML={{ __html: sanitizeNotificationHtml(record.contentHtml) }} />
                  </details>
                </td>
                <td className="border-b border-slate-100 py-4 pr-4"><p className="break-all font-medium">{record.recipientLabel}</p>{record.recipientDetail && <p className="mt-1 text-xs text-slate-500">{record.recipientDetail}</p>}</td>
                <td className="border-b border-slate-100 py-4 pr-4"><p>{sourceLabels[record.source] || record.source}</p><p className="mt-1 text-xs text-slate-500">{record.sender || (record.source === "automated" ? "系统" : "未知")}</p></td>
                <td className="border-b border-slate-100 py-4 pr-4"><span className={cn("badge whitespace-nowrap", toneClasses[record.tone])}>{record.statusLabel}</span>{record.error && <p className="mt-1 max-w-48 break-words text-xs leading-5 text-red-600">{record.error}</p>}</td>
                <td className="border-b border-slate-100 py-4"><p className="whitespace-nowrap">{formatTime(record.time)}</p><p className="mt-1 text-xs text-slate-500">{record.timeLabel}</p></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && <div className="flex flex-wrap items-center justify-end gap-2 text-xs font-semibold text-slate-600">
        <span className="mr-2">共 {total} 条记录 · 第 {page} / {totalPages} 页</span>
        {page > 1 ? <Link className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 hover:border-teal hover:text-teal" href={recordsHref(studentId, channel, page - 1)}><ChevronLeft size={14} />上一页</Link> : <span className="inline-flex items-center gap-1 rounded border border-slate-100 px-2 py-1 text-slate-300"><ChevronLeft size={14} />上一页</span>}
        {page < totalPages ? <Link className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 hover:border-teal hover:text-teal" href={recordsHref(studentId, channel, page + 1)}>下一页<ChevronRight size={14} /></Link> : <span className="inline-flex items-center gap-1 rounded border border-slate-100 px-2 py-1 text-slate-300">下一页<ChevronRight size={14} /></span>}
      </div>}
    </div>
  );
}
