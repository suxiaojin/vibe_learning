import type { CSSProperties } from "react";
import { HomepageHeader } from "@/app/_homepage/homepage-header";
import { getIndexConfig } from "@/lib/index-homepage";
import { indexThemeColor } from "@/lib/index-homepage-config";

export default async function PolicyLayout({ children }: { children: React.ReactNode }) {
  const config = await getIndexConfig();
  return (
    <div className="min-h-screen bg-[#f3f7f5] text-[#152824]" style={{
      "--policy-filter-active-bg": indexThemeColor(config.header.theme) ?? "#102a24",
      "--policy-filter-active-fg": config.header.theme === "default" ? "#102a24" : "#fff"
    } as CSSProperties}>
      <HomepageHeader config={config.header} onHomepage={false} />
      {children}
    </div>
  );
}
