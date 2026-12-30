export type InAppNotificationRecord = {
  id: string;
  title: string;
  contentHtml: string;
  source: string;
  status: string;
  sentAt: Date | null;
  createdAt: Date;
  authorId: string | null;
  author: { username: string } | null;
  recipients: Array<{ id: string; userId: string; readAt: Date | null; user: { username: string } }>;
  dispatchJob: {
    id: string;
    titleSnapshot: string;
    contentHtmlSnapshot: string;
    audienceSnapshot: unknown;
    recipients: Array<{ userId: string | null }>;
  } | null;
};

export type InAppNotificationBatch = {
  items: InAppNotificationRecord[];
  title: string;
  contentHtml: string;
  hasSnapshot: boolean;
  recordAt: Date;
};

function legacyBatchKey(record: InAppNotificationRecord) {
  return record.sentAt ? JSON.stringify([record.source, record.authorId, record.sentAt.toISOString()]) : record.id;
}

function savedNotificationIds(snapshot: unknown): string[] {
  if (!snapshot || typeof snapshot !== "object" || !("notificationIds" in snapshot) || !Array.isArray(snapshot.notificationIds)) {
    return [];
  }
  return snapshot.notificationIds.filter((id): id is string => typeof id === "string");
}

export function groupInAppNotifications(records: InAppNotificationRecord[]): InAppNotificationBatch[] {
  const byId = new Map(records.map((record) => [record.id, record]));
  const legacyBuckets = new Map<string, InAppNotificationRecord[]>();
  const assigned = new Set<string>();
  const batches: InAppNotificationBatch[] = [];

  for (const record of records) {
    const key = legacyBatchKey(record);
    const bucket = legacyBuckets.get(key) || [];
    bucket.push(record);
    legacyBuckets.set(key, bucket);
  }

  function addBatch(anchor: InAppNotificationRecord, related: InAppNotificationRecord[]) {
    const items = Array.from(new Map([anchor, ...related].map((record) => [record.id, record])).values())
      .filter((record) => !assigned.has(record.id));
    if (items.length === 0) return;
    items.forEach((record) => assigned.add(record.id));
    batches.push({
      items,
      title: anchor.dispatchJob?.titleSnapshot ?? anchor.title,
      contentHtml: anchor.dispatchJob?.contentHtmlSnapshot ?? anchor.contentHtml,
      hasSnapshot: Boolean(anchor.dispatchJob),
      recordAt: anchor.sentAt || anchor.createdAt
    });
  }

  // A dispatch job is authoritative for new batches, including personalized sends.
  for (const anchor of records) {
    const job = anchor.dispatchJob;
    if (!job) continue;
    const ids = savedNotificationIds(job.audienceSnapshot);
    if (ids.length > 0) {
      const related = ids.map((id) => byId.get(id)).filter((record): record is InAppNotificationRecord => Boolean(record));
      addBatch(anchor, related);
      continue;
    }

    // Older scheduled jobs only referenced their first generated notification.
    const bucket = legacyBuckets.get(legacyBatchKey(anchor)) || [];
    const recipients = new Set(job.recipients.map((recipient) => recipient.userId));
    const related = anchor.source === "scheduled" && anchor.sentAt && bucket.filter((record) => record.dispatchJob).length === 1
      ? bucket.filter((record) => !record.dispatchJob && record.recipients.length === 1 && recipients.has(record.recipients[0].userId))
      : [];
    addBatch(anchor, related);
  }

  // Historical direct sends share the exact server-generated send time. Only
  // combine single-recipient notifications with distinct recipients.
  for (const record of records) {
    if (assigned.has(record.id)) continue;
    const bucket = (legacyBuckets.get(legacyBatchKey(record)) || []).filter((item) => !assigned.has(item.id));
    const personalized = record.source === "manual" && record.sentAt && bucket.every((item) => item.recipients.length === 1);
    const distinctRecipients = new Set(bucket.flatMap((item) => item.recipients.map((recipient) => recipient.userId)));
    addBatch(record, personalized && distinctRecipients.size === bucket.length ? bucket : []);
  }

  return batches;
}
