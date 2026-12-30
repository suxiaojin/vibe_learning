import { LoginPanel } from "@/components/login-panel";
import { StudentThemeLoginHero } from "@/components/student-theme-media";
import { getSystemSettings } from "@/lib/system-settings";
import { readStudentReturnTo, readTrialSelection } from "@/lib/trial-course-selection";

export default async function LoginPage({
  searchParams
}: {
  searchParams?: Promise<{ error?: string; trialRegion?: string; trialMajor?: string; trialSubject?: string; returnTo?: string }>;
}) {
  const params = await searchParams;
  const settings = await getSystemSettings([
    "loginHeroImageUrl",
    "loginMarketingIcon",
    "loginMarketingTitle",
    "loginMarketingDescription",
    "loginWelcomeTitle"
  ]);

  return (
    <main className="student-theme-auth min-h-dvh bg-white">
      <section className="grid min-h-dvh lg:grid-cols-[39.5vw_1fr]">
        <StudentThemeLoginHero alt="VibeLearning 登录页学习插图" originalUrl={settings.loginHeroImageUrl} />
        <LoginPanel settings={settings} error={params?.error} returnTo={readStudentReturnTo(params?.returnTo)}
          trialSelection={readTrialSelection(params?.trialRegion, params?.trialMajor, params?.trialSubject)} />
      </section>
    </main>
  );
}
