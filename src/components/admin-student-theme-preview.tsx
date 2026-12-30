"use client";

import { ArrowLeft, Bell, BookMarked, BookOpenText, Gem, GraduationCap, MoreHorizontal, Sparkles, UserRound, UsersRound } from "lucide-react";
import { getStudentThemeStyle, getThemeLoginHeroUrl, getThemeNavIconUrl, type StudentThemeBaseMedia, type StudentThemeConfig } from "@/lib/student-theme";
import { ThemeDecoration, ThemeGreeting } from "@/components/student-theme-scope";
import { ThemeNavIconImage, useThemeImageSources } from "@/components/student-theme-media";

export type ThemePreviewPage = "learn" | "course-center" | "login" | "profile" | "homepage";
export const themePreviewPages: { key: ThemePreviewPage; label: string }[] = [
  { key: "learn", label: "学习首页" }, { key: "course-center", label: "课程中心" },
  { key: "login", label: "登录注册" }, { key: "profile", label: "个人档案" }, { key: "homepage", label: "网站首页" }
];

const navigation = [
  { key: "learn", text: "学习", page: "learn", icon: GraduationCap },
  { key: "course-center", text: "课程中心", page: "course-center", icon: BookMarked },
  { key: "study-buddy", text: "学习搭子", page: "", icon: Sparkles },
  { key: "buddy-circle", text: "一起上岸", page: "", icon: UsersRound },
  { key: "profile", text: "个人档案", page: "profile", icon: UserRound },
  { key: "more", text: "更多", page: "", icon: MoreHorizontal }
] as const;

export function AdminStudentThemePreview({ config, baseMedia, page = "learn", device = "desktop", classic = false, classicChallengeColor = "#58CC02" }: {
  config: StudentThemeConfig; baseMedia: StudentThemeBaseMedia; page?: ThemePreviewPage; device?: "desktop" | "mobile"; classic?: boolean; classicChallengeColor?: string;
}) {
  const isMobile = device === "mobile";
  const isAuth = page === "login";
  const isPublic = page === "homepage";
  const selectedArea = page === "learn" || page === "course-center" ? "learning" : page === "profile" ? "profile" : isAuth ? "auth" : "public";
  const enabled = !classic && config.areas.includes(selectedArea);
  const mediaConfig = enabled ? config : null;
  const { imageUrl: loginHeroUrl, onImageError } = useThemeImageSources(getThemeLoginHeroUrl(mediaConfig), baseMedia.loginHeroUrl, "/login-hero-vibelearning.png");
  const effective = enabled ? config : { ...config, primary: "#1F9D8A", accent: "#FFC857", background: "#F4F7FB", surface: "#FFFFFF", decoration: "none" as const, greetingTitle: "", greetingSubtitle: "", yearMark: "", backgroundAssetId: null };
  const challenge = enabled ? "var(--theme-brand)" : classicChallengeColor;
  return (
    <div className="theme-preview-frame" data-preview-device={device} data-preview-page={page} data-student-theme={enabled ? "active" : undefined} data-theme-decoration={effective.decoration} style={getStudentThemeStyle(effective)}>
      {!isAuth && !isPublic ? <aside className="theme-preview-sidebar">
        <strong className="theme-preview-logo student-theme-wordmark">Vibe Learning</strong>
        <nav>{navigation.map(({ key, text, icon: Icon, page: target }) => (
          <div className={target === page ? "theme-preview-nav-selected" : undefined} key={key}>
            <ThemeNavIconImage themeUrl={getThemeNavIconUrl(mediaConfig, key)} originalUrl={baseMedia.navIconUrls[key]} className="theme-preview-nav-image object-contain" fallback={<Icon size={16} />} />
            <span>{text}</span>
          </div>
        ))}</nav>
        {!isMobile ? <div className="theme-preview-account"><UserRound size={17} /><Gem size={17} color="#0ea5e9" /><Bell size={17} /></div> : null}
      </aside> : null}
      <div className="theme-preview-main student-theme-content">
        <ThemeDecoration config={effective} />
        {page === "learn" ? <div className="theme-preview-map">
          <ThemeGreeting config={effective} />
          <div className="theme-preview-header" style={{ backgroundColor: challenge, borderColor: enabled ? "var(--theme-strong)" : "#45a000" }}>
            <div><small><ArrowLeft size={12} /> 心理学</small><strong>综合闯关</strong></div>
            <span><BookOpenText size={13} /> 指南</span>
          </div>
          <div className="theme-preview-divider"><div><small>章节关卡</small><b>心理学</b><small>0/1 已通过</small></div></div>
          <div className="theme-preview-node">
            <span className="theme-preview-start">开始</span>
            <div className="theme-preview-circle" style={{ background: challenge, boxShadow: enabled ? "0 0 0 6px var(--theme-ring), inset 0 -5px 0 var(--theme-strong)" : "0 0 0 6px #58cc0233, inset 0 -5px 0 #45a000" }}><Sparkles /></div>
            <b>综合闯关</b><small>20 题</small>
          </div>
        </div> : null}
        {page === "course-center" ? <div className="theme-preview-standard">
          <h2>课程中心</h2><p>江苏专转本 · 高等数学 + 计算机专业</p>
          <div className="theme-preview-course-grid">{["高等数学", "计算机专业"].map((item) => <div className="theme-preview-card" key={item}><h3>{item}</h3><p>学习进度 35%</p><div className="theme-preview-progress"><span /></div><p>当前学习 · 第 1 章</p><button tabIndex={-1} type="button">继续学习 →</button></div>)}</div>
        </div> : null}
        {page === "profile" ? <div className="theme-preview-standard">
          <h2>个人档案</h2><div className="theme-preview-card theme-preview-profile"><UserRound size={26} /><h3>学习者</h3><p>今天也要加油</p><hr /><p>我的课程　·　我的钻石　·　错题本</p></div>
        </div> : null}
        {isAuth ? <div className="theme-preview-auth">
          <div className="theme-preview-auth-art">{loginHeroUrl ? <img key={loginHeroUrl} src={loginHeroUrl} alt="登录页插图" onError={onImageError} /> : <><GraduationCap /><strong>Vibe Learning</strong></>}</div>
          <div className="theme-preview-card"><ThemeGreeting config={effective} /><h2>Welcome to <span>VibeLearning</span></h2><p>登录 / 注册</p><div className="theme-preview-input">用户名</div><div className="theme-preview-input">密码</div><button tabIndex={-1} type="button">登录</button></div>
        </div> : null}
        {isPublic ? <div className="theme-preview-standard">
          <div className="theme-preview-public-nav"><strong>Vibe Learning</strong><span>首页　课程练习　历年真题</span></div>
          <ThemeGreeting config={effective} /><div className="theme-preview-card text-center"><h2>Vibe Learning</h2><p>AI 驱动的专转本学习平台</p><button type="button" tabIndex={-1}>开启学习</button></div>
        </div> : null}
      </div>
    </div>
  );
}
