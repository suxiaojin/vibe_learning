"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { parsePolicyDateTime, policyAdminPath, policyArticleSchema, policyDateTimeInput, policyIndexPath } from "@/lib/policy-article-config";
import { prisma } from "@/lib/prisma";

export async function savePolicyDraft(id: string | null, revision: number, _state: string, form: FormData) {
  await requireAdmin();
  const parsed = policyArticleSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return "请检查标题、考试年度、发布时间、摘要、正文及来源链接。";

  const { author, sourceName, sourceUrl, ...fields } = parsed.data;
  const data = { ...fields, publishedAt: parsePolicyDateTime(fields.publishedAt)!, author: author || null, sourceName: sourceName || null, sourceUrl: sourceUrl || null };
  const [current, options] = await Promise.all([
    id ? prisma.policyArticle.findUnique({ where: { id }, select: { region: true, category: true, publishedAt: true } }) : null,
    prisma.policyOption.findMany({
      where: { id: { in: [data.region, data.category] } }, select: { id: true, kind: true, isActive: true }
    })
  ]);
  if (current && policyDateTimeInput(current.publishedAt) === fields.publishedAt) data.publishedAt = current.publishedAt;
  if (!options.some((option) => option.kind === "region" && option.id === data.region && (option.isActive || option.id === current?.region)) ||
      !options.some((option) => option.kind === "category" && option.id === data.category && (option.isActive || option.id === current?.category))) {
    return "请选择可用的地区与考试和分类。";
  }
  if (id) {
    const updated = await prisma.policyArticle.updateMany({
      where: { id, revision }, data: { ...data, revision: { increment: 1 } }
    });
    if (!updated.count) return "此文章已在其他页面更新。请保留当前输入，再打开最新草稿。";
  } else {
    const slug = `${data.region}-${data.examYear}-${data.category}-${randomBytes(8).toString("hex")}`;
    ({ id } = await prisma.policyArticle.create({ data: { ...data, slug }, select: { id: true } }));
  }

  revalidatePath(policyAdminPath);
  const editor = `${policyAdminPath}/${id}`;
  redirect(form.get("next") === "preview" ? `${editor}/preview` : `${editor}?notice=saved`);
}

function refreshPublishedPolicy() {
  revalidatePath(policyIndexPath, "layout");
  for (const path of ["/index", "/homepage", policyIndexPath, "/sitemap.xml", policyAdminPath]) {
    revalidatePath(path);
  }
}

export async function publishPolicyArticle(id: string, revision: number) {
  await requireAdmin();
  const editor = `${policyAdminPath}/${id}`;
  const result = await prisma.$transaction(async (tx) => {
    // Keep the previewed revision stable while copying it into the public record.
    const [locked] = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "policy_articles" WHERE "id" = ${id} FOR UPDATE
    `;
    if (!locked) return null;

    const { slug, updatedAt, createdAt, id: articleId, revision: currentRevision, ...fields } = await tx.policyArticle.findUniqueOrThrow({ where: { id } });
    if (revision !== currentRevision) return false;
    const publication = { ...fields, revision, isPublished: true };
    await tx.policyPublication.upsert({
      where: { articleId },
      create: { articleId, ...publication },
      update: publication
    });
    return slug;
  });
  if (result === null) notFound();
  if (result === false) redirect(`${editor}/preview?error=stale`);

  refreshPublishedPolicy();
  redirect(`${editor}?notice=published`);
}

export async function unpublishPolicyArticle(id: string, revision: number, returnPage: number | null) {
  await requireAdmin();
  const article = await prisma.policyArticle.findUnique({ where: { id }, select: { slug: true } });
  if (!article) notFound();
  const updated = await prisma.policyPublication.updateMany({
    where: { articleId: id, revision, isPublished: true }, data: { isPublished: false }
  });
  if (updated.count) refreshPublishedPolicy();
  const result = new URLSearchParams(updated.count ? { notice: "unpublished" } : { error: "stale" });
  if (returnPage && returnPage > 1) result.set("page", String(returnPage));
  redirect(`${returnPage ? policyAdminPath : `${policyAdminPath}/${id}`}?${result}`);
}

export async function deletePolicyArticle(id: string, revision: number) {
  await requireAdmin();
  const article = await prisma.policyArticle.findUnique({ where: { id }, select: { slug: true } });
  if (!article) redirect(policyAdminPath);

  const editor = `${policyAdminPath}/${id}`;
  const deleted = await prisma.policyArticle.deleteMany({ where: { id, revision } });
  if (!deleted.count) redirect(`${editor}?error=delete-stale`);

  refreshPublishedPolicy();
  revalidatePath(editor);
  revalidatePath(`${editor}/preview`);
  revalidatePath("/sxjvbcontrol/settings");
  redirect(`${policyAdminPath}?notice=deleted`);
}
