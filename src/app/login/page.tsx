import { LoginPanel } from "@/components/login-panel";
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
    <main className="min-h-dvh bg-white">
      <section className="grid min-h-dvh lg:grid-cols-[39.5vw_1fr]">
        <div className="relative hidden min-h-full overflow-hidden bg-[#5d35ff] lg:block">
          <img
            alt="VibeLearning 登录页学习插图"
            className="absolute inset-0 size-full object-cover"
            src={settings.loginHeroImageUrl}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#5836ff]/10 via-transparent to-[#120828]/20" />
        </div>
        <LoginPanel settings={settings} error={params?.error} returnTo={readStudentReturnTo(params?.returnTo)}
          trialSelection={readTrialSelection(params?.trialRegion, params?.trialMajor, params?.trialSubject)} />
      </section>
    </main>
  );
}
