import { SocialMedalBadge } from "@/components/social-medal-badge";
import { GuestLoginButton } from "@/components/guest-login-reminder";
import type { MedalLevel } from "@/lib/rewards";
import { cn } from "@/lib/utils";

type SocialPostAuthor = {
  id: string;
  username: string;
  nickname: string;
  gender?: "male" | "female" | null;
  province?: string | null;
  studySystem?: string | null;
  majorName?: string | null;
  medalLevel: MedalLevel;
  medalLabel: string;
};

export function SocialPostAuthorHeader({
  author,
  className,
  dateLabel,
  guest = false
}: {
  author: SocialPostAuthor;
  className?: string;
  dateLabel: string;
  guest?: boolean;
}) {
  const profileLabel = [author.province, author.studySystem, author.majorName].filter(Boolean).join(" · ") || "资料未完善";

  return (
    <div className={cn("min-w-0", className)}>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-base">
        <SocialMedalBadge gender={author.gender} label={author.medalLabel} level={author.medalLevel} />
        {guest ? (
          <GuestLoginButton className="font-semibold text-ink hover:text-teal" message="登录后可查看作者档案">{author.nickname}</GuestLoginButton>
        ) : (
          <a className="font-semibold text-ink hover:text-teal" href={`/students/${author.id}`}>
            {author.nickname}
          </a>
        )}
        <span className="text-sm font-medium text-slate-400">@{author.username}</span>
      </div>
      <p className="mt-1 text-[13px] font-medium text-slate-500">
        {profileLabel} · {dateLabel}
      </p>
    </div>
  );
}
