import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import { tryClaimGuestLearning } from "@/lib/guest-learning-claim";
import { studentAuthDestination } from "@/lib/student-auth-destination";
import { readStudentReturnTo, readTrialSelection, trialSelectionHref } from "@/lib/trial-course-selection";

function redirectTo(request: Request, path: string) {
  const origin = request.headers.get("origin") || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return NextResponse.redirect(new URL(path, origin), 303);
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "");
  const trialSelection = readTrialSelection(formData.get("trialRegion"), formData.get("trialMajor"), formData.get("trialSubject"));
  const returnTo = readStudentReturnTo(formData.get("returnTo"));

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ username }, { email: username.toLowerCase() }]
    }
  });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return redirectTo(request, trialSelectionHref("/login", trialSelection, "Invalid username or password", returnTo));
  }

  if (user.status === "disabled") {
    return redirectTo(request, trialSelectionHref("/login", trialSelection, "Account disabled", returnTo));
  }

  if (user.role !== "student") {
    return redirectTo(request, trialSelectionHref("/login", trialSelection, "Admin accounts must use admin login", returnTo));
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user);
  await tryClaimGuestLearning(user.id, true);

  return redirectTo(request, await studentAuthDestination(user.id, trialSelection, returnTo));
}
