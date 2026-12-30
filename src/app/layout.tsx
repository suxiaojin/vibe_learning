import type { Metadata } from "next";
import { PostSuccessToast } from "@/components/post-success-toast";
import { StudentLearningTypographyScope } from "@/components/student-learning-typography-scope";
import { StudentThemeScope } from "@/components/student-theme-scope";
import { getActiveStudentTheme } from "@/lib/student-theme-server";
import { getSystemSettings } from "@/lib/system-settings";
import "katex/dist/katex.min.css";
import "pdfjs-dist/web/pdf_viewer.css";
import "./globals.css";
import "./student-theme.css";
import "./student-theme-preview.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSystemSettings(["browserTabTitle", "browserTabIconUpdatedAt"]);

  return {
    title: settings.browserTabTitle,
    description: "AI 驱动的专转本闯关学习 MVP",
    icons: {
      icon: `/api/site-icon?v=${settings.browserTabIconUpdatedAt?.getTime() ?? "default"}`
    }
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [settings, theme] = await Promise.all([
    getSystemSettings(["studentLearningFontFamily", "studentLearningFontSize"]),
    getActiveStudentTheme()
  ]);

  return (
    <html lang="zh-CN">
      <body>
        <StudentLearningTypographyScope
          fontFamily={settings.studentLearningFontFamily}
          fontSize={settings.studentLearningFontSize}
        >
          <StudentThemeScope initialTheme={theme}>
            <PostSuccessToast />
            {children}
          </StudentThemeScope>
        </StudentLearningTypographyScope>
      </body>
    </html>
  );
}
