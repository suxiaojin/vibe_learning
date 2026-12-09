import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { policyAdminPath, policyDateLabel, policyDateTimeInput } from "@/lib/policy-article-config";
import { listPolicyOptions } from "@/lib/policy-articles";
import { PolicyArticleForm } from "../_article-form";

export default async function NewPolicyArticle() {
  await requireAdmin();
  const options = await listPolicyOptions();
  const now = new Date();
  const currentYear = Number(policyDateLabel(now).slice(0, 4));
  return (
    <div className="space-y-5">
      <Link href={policyAdminPath} className="text-sm font-semibold text-teal hover:underline">返回文章管理</Link>
      <h1 className="text-2xl font-black text-ink">新建政策资讯</h1>
      <PolicyArticleForm currentYear={currentYear} currentTime={policyDateTimeInput(now)} options={options} />
    </div>
  );
}
