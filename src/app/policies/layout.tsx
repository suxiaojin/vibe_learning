import type { CSSProperties } from "react";
import { HomepageHeader } from "@/app/_homepage/homepage-header";
import { getIndexConfig } from "@/lib/index-homepage";
import { indexThemeColor } from "@/lib/index-homepage-config";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function PolicyLayout({ children }: { children: React.ReactNode }) {
  const [config, user] = await Promise.all([getIndexConfig(), getCurrentUser()]);
  const profile = user ? await prisma.studentProfile.findUnique({
    where: { userId: user.id },
    select: { avatarImage: true, nickname: true }
  }) : null;
  const account = user ? { image: profile?.avatarImage || "", name: profile?.nickname || user.username } : null;
  return (
    <div className="min-h-screen bg-[#f3f7f5] text-[#152824]" style={{
      "--policy-filter-active-bg": indexThemeColor(config.header.theme) ?? "#102a24",
      "--policy-filter-active-fg": config.header.theme === "default" ? "#102a24" : "#fff"
    } as CSSProperties}>
      <HomepageHeader config={config.header} onHomepage={false} account={account} />
      {children}
    </div>
  );
}
