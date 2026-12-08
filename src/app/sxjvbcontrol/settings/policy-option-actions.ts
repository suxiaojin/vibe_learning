"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { policyAdminPath, policyIndexPath, policyOptionIdSchema, policyOptionKindSchema, policyOptionLabelSchema, policyProvinceCodes } from "@/lib/policy-article-config";
import { prisma } from "@/lib/prisma";

const settings = "/sxjvbcontrol/settings?tab=homepage&homeSection=policies";

export async function savePolicyOption(optionKind: string, optionId: string | null, mode: "add" | "rename" | "remove", form: FormData) {
  await requireAdmin();
  const kind = policyOptionKindSchema.safeParse(optionKind);
  if (!kind.success || (mode !== "add" && mode !== "rename" && mode !== "remove")) {
    redirect(`${settings}&error=policy-option-invalid`);
  }
  const label = policyOptionLabelSchema.safeParse(form.get("label"));
  const id = policyOptionIdSchema.safeParse(optionId);
  if ((mode !== "remove" && !label.success) || (mode !== "add" && !id.success)) {
    redirect(`${settings}&error=policy-option-invalid`);
  }

  const provinceCode = form.get("provinceCode");
  if (mode === "add" && kind.data === "region" && (typeof provinceCode !== "string" || !policyProvinceCodes.has(provinceCode))) {
    redirect(`${settings}&error=policy-option-invalid`);
  }

  try {
    if (mode === "add" && label.success) {
      const existing = await prisma.policyOption.findUnique({
        where: { kind_label: { kind: kind.data, label: label.data } }, select: { provinceCode: true }
      });
      if (kind.data === "region" && existing && existing.provinceCode !== provinceCode) {
        redirect(`${settings}&error=policy-option-duplicate`);
      }
      await prisma.policyOption.upsert({
        where: { kind_label: { kind: kind.data, label: label.data } },
        create: { kind: kind.data, label: label.data, provinceCode: kind.data === "region" ? String(provinceCode) : null },
        update: { isActive: true }
      });
    } else if (id.success) {
      const updated = await prisma.policyOption.updateMany({
        where: { id: id.data, kind: kind.data, isActive: true },
        data: mode === "remove" ? { isActive: false } : { label: label.data }
      });
      if (!updated.count) redirect(`${settings}&error=policy-option-invalid`);
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      redirect(`${settings}&error=policy-option-duplicate`);
    }
    throw error;
  }

  revalidatePath("/sxjvbcontrol/settings");
  revalidatePath(policyAdminPath, "layout");
  revalidatePath(policyIndexPath, "layout");
  revalidatePath("/index");
  revalidatePath("/homepage");
  redirect(`${settings}&notice=${mode === "remove" ? "policy-option-removed" : "policy-option-saved"}`);
}
