import { Check, ChevronDown } from "lucide-react";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { BuddyErrorNotice } from "@/components/buddy-error-notice";
import { BuddyFeedLoadMore } from "@/components/buddy-feed-load-more";
import { BuddyPostComposer } from "@/components/buddy-post-composer";
import { getBuddyPostPermissions } from "@/lib/buddy-post-extras";
import { BuddyFeedFilters } from "@/components/buddy-feed-filters";
import { GuestBuddyFeed } from "@/components/guest-buddy-feed";
import { GuestLoginButton } from "@/components/guest-login-reminder";
import { DiscoveryFeedReadMarker } from "@/components/discovery-feed-read-marker";
import { FollowingFeedReadMarker } from "@/components/following-feed-read-marker";
import { SocialAvatar } from "@/components/social-post-card";
import { StudentPageShell } from "@/components/student-page-shell";
import { SurfaceCard } from "@/components/student-ui";
import {
  getFollowingFeedUnreadCount,
  listBuddyFeed,
  listGuestBuddyFeed,
  markDiscoveryFeedRead,
  markFollowingFeedRead,
  type BuddyFeedScope,
  type BuddyFeedSort
} from "@/lib/buddy-posts";
import { formatBuddyError } from "@/lib/buddies";
import { getCurrentUser, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { followUser, listRecommendedFollows, type SocialRecommendation } from "@/lib/social";
import { cn } from "@/lib/utils";
import { getFeedFilterOptions } from "@/lib/buddy-feed-filter-options";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type CircleSearchParams = {
  error?: string;
  majorId?: string;
  notice?: string;
  province?: string;
  sort?: string;
  studySystem?: string;
  tab?: string;
};

const errorText: Record<string, string> = {
  BUDDY_POST_EMPTY: "动态内容不能为空。",
  BUDDY_POST_LINK_NOT_ALLOWED: "发帖内容不能包含超链接。",
  BUDDY_POST_NOT_VISIBLE: "这条帖子当前不可互动。",
  BUDDY_POST_REPOST_ALREADY_EXISTS: "你已经转帖过这条帖子。",
  BUDDY_POST_REPOST_NOT_FOUND: "转帖不存在或已取消。",
  BUDDY_POST_REPOST_SOURCE_UNAVAILABLE: "原帖当前不可转帖。",
  SOCIAL_BLOCK_SELF_NOT_ALLOWED: "不能屏蔽自己。",
  SOCIAL_FOLLOW_SELF_NOT_ALLOWED: "不能关注自己。",
  SOCIAL_PROFILE_NOT_FOUND: "用户不存在或暂不可访问。",
  UNKNOWN: "操作失败，请稍后再试。"
};

export default async function BuddyCirclePage({
  searchParams
}: {
  searchParams?: Promise<CircleSearchParams>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    return <StudentPageShell active="buddy-circle" maxWidthClassName="max-w-[1520px]">
      <BuddyCircleLayout
        header={<FeedHeader followingUnreadCount={0} guest scope="discover" sort="latest" />}
        composer={<BuddyPostComposer guest />}
        filters={<BuddyFeedFilters guest majors={[]} regions={[]} scope="discover" sort="latest" />}
        recommendations={<RecommendedFollowPanel guest returnTo="/buddy-circle" users={[]} />}
      >
        <GuestBuddyFeed initial={await listGuestBuddyFeed()} />
      </BuddyCircleLayout>
    </StudentPageShell>;
  }
  if (user.role !== "student") {
    redirect("/sxjvbcontrol");
  }

  const query = await searchParams;
  const cookieStore = await cookies();
  const readSavedFilter = (name: string) => {
    try { return decodeURIComponent(cookieStore.get(name)?.value || ""); } catch { return ""; }
  };
  const requestedProvince = query?.province ?? readSavedFilter("buddyFeedProvince");
  const requestedStudySystem = query?.studySystem ?? readSavedFilter("buddyFeedStudySystem");
  const requestedMajorId = query?.majorId ?? readSavedFilter("buddyFeedMajorId");
  const scope = getScope(query?.tab);
  const sort = getSort(query?.sort);
  const discoveryReadThroughAt = new Date();
  const followingReadThroughAt = new Date();
  const [regions, majors, recommendedFollows, followingUnreadCount] = await Promise.all([
    prisma.region.findMany({
      where: { status: "active" },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
    }),
    prisma.major.findMany({
      where: { status: "published" },
      select: { id: true, name: true, regions: { select: { regionId: true, displayName: true } } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }]
    }),
    listRecommendedFollows(user.id, { limit: 5 }),
    scope === "following" ? Promise.resolve(0) : getFollowingFeedUnreadCount(user.id)
  ]);
  const allOptions = getFeedFilterOptions(regions, majors, "", "");
  const province = allOptions.provinces.includes(requestedProvince) ? requestedProvince : "";
  const provinceOptions = getFeedFilterOptions(regions, majors, province, "");
  const studySystem = provinceOptions.studySystems.includes(requestedStudySystem) ? requestedStudySystem : "";
  const validMajors = getFeedFilterOptions(regions, majors, province, studySystem).majors;
  const majorId = validMajors.some((major) => major.id === requestedMajorId) ? requestedMajorId : "";
  const params = { ...query, province, studySystem, majorId };
  const feed = await listBuddyFeed(user.id, { majorId: majorId || undefined, province: province || undefined, scope, sort, studySystem: studySystem || undefined, limit: 20 });
  const returnTo = buildCircleHref(params);
  const postPermissions = await getBuddyPostPermissions(user.id);

  return (
    <StudentPageShell active="buddy-circle" hideBuddyCircleUnread={scope === "discover"} maxWidthClassName="max-w-[1520px]">
      {scope === "discover" ? (
        <DiscoveryFeedReadMarker action={markDiscoveryFeedAsRead} readThroughAt={discoveryReadThroughAt.toISOString()} />
      ) : null}
      {scope === "following" ? (
        <FollowingFeedReadMarker action={markFollowingFeedAsRead} readThroughAt={followingReadThroughAt.toISOString()} />
      ) : null}

      <BuddyCircleLayout
        header={<FeedHeader followingUnreadCount={followingUnreadCount} params={params} scope={scope} sort={sort} />}
        notice={params?.error ? <BuddyErrorNotice code={params.error} message={errorText[params.error] || errorText.UNKNOWN} /> : null}
        composer={<BuddyPostComposer permissions={postPermissions} />}
        filters={<BuddyFeedFilters key={`${params?.province || ""}:${params?.studySystem || ""}:${params?.majorId || ""}:${scope}:${sort}`} majors={majors} params={params} regions={regions.map(({ id, province, studySystem }) => ({ id, province, studySystem }))} scope={scope} sort={sort} />}
        recommendations={<RecommendedFollowPanel returnTo={returnTo} users={recommendedFollows.items} />}
      >
            <BuddyFeedLoadMore
              initialItems={feed.items}
              initialPinnedItems={feed.pinnedItems}
              muted={postPermissions.isMuted}
              initialNextCursor={feed.nextCursor}
              majorId={params?.majorId || undefined}
              province={params?.province || undefined}
              scope={scope}
              sort={sort}
              studySystem={params?.studySystem || undefined}
            />
      </BuddyCircleLayout>
    </StudentPageShell>
  );
}

function BuddyCircleLayout({ header, notice, composer, filters, recommendations, children }: {
  header: ReactNode; notice?: ReactNode; composer: ReactNode; filters: ReactNode; recommendations: ReactNode; children: ReactNode;
}) {
  return <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
    <div className="min-w-0 space-y-4">
      {header}
      {notice}
      {composer}
      <section className="space-y-4">{children}</section>
    </div>
    <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
      {filters}
      {recommendations}
    </aside>
  </div>;
}

function FeedHeader({
  followingUnreadCount,
  guest = false,
  params,
  scope,
  sort
}: {
  followingUnreadCount: number;
  guest?: boolean;
  params?: CircleSearchParams;
  scope: BuddyFeedScope;
  sort: BuddyFeedSort;
}) {
  return (
    <section className="surface-card sticky top-0 z-30 overflow-visible bg-surface/95 p-0 backdrop-blur">
      <div className="grid min-h-[64px] grid-cols-2">
        <FeedTab active={scope === "discover"} guest={guest} label="发现" params={params} sort={sort} tab="discover" unreadCount={0} />
        <FeedTab active={scope === "following"} guest={guest} label="关注" params={params} sort={sort} tab="following" unreadCount={followingUnreadCount} />
      </div>
    </section>
  );
}

function FeedTab({
  active,
  guest,
  label,
  params,
  sort,
  tab,
  unreadCount
}: {
  active: boolean;
  guest: boolean;
  label: string;
  params?: CircleSearchParams;
  sort: BuddyFeedSort;
  tab: BuddyFeedScope;
  unreadCount: number;
}) {
  const options: Array<{ key: BuddyFeedSort; label: string }> = [
    { key: "hot", label: "热门" },
    { key: "latest", label: "最新" }
  ];
  const tabClass = "inline-flex min-h-12 items-center justify-center gap-1 px-8 outline-none focus-visible:ring-2 focus-visible:ring-teal/30";
  const optionClass = "flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50";

  return (
    <div
      className={cn(
        "group relative grid min-h-[64px] place-items-center border-b-2 text-base font-semibold transition",
        active ? "border-teal text-ink" : "border-transparent text-slate-500 hover:bg-slate-50/80 hover:text-ink"
      )}
    >
      {guest && tab === "following" ? <GuestLoginButton className={tabClass} message="登录后可查看关注动态">
        {label}<ChevronDown size={16} aria-hidden="true" />
      </GuestLoginButton> : <a
        aria-current={active ? "page" : undefined}
        className={tabClass}
        href={`/buddy-circle?tab=${tab}`}
      >
        <span className={cn("relative inline-flex items-center", unreadCount > 0 && "mr-4")}>
          {label}
          {unreadCount > 0 ? (
            <span
              aria-label={`${unreadCount > 10 ? "10条以上" : unreadCount}未读帖子`}
              className="absolute -right-5 -top-3 flex h-5 min-w-5 items-center justify-center rounded-full bg-coral px-1 text-[11px] font-bold leading-none text-white shadow-sm"
            >
              {unreadCount > 10 ? "10+" : unreadCount}
            </span>
          ) : null}
        </span>
        <ChevronDown className="transition group-hover:rotate-180 group-focus-within:rotate-180" size={16} />
      </a>}
      <div className="invisible absolute top-full z-40 w-36 rounded-2xl border border-border-soft bg-white py-2 opacity-0 shadow-popover transition group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
        {options.map((option) => guest && (tab === "following" || option.key === "hot") ? (
          <GuestLoginButton className={optionClass} key={option.key} message={tab === "following" ? "登录后可查看关注动态" : "登录后可查看热门动态"} wide>{option.label}</GuestLoginButton>
        ) : (
          <a
            key={option.key}
            className={optionClass}
            href={buildCircleHref(params, { sort: option.key, tab })}
          >
            {option.label}
            {active && sort === option.key ? <Check className="text-teal" size={17} /> : null}
          </a>
        ))}
      </div>
    </div>
  );
}

function RecommendedFollowPanel({ guest = false, returnTo, users }: { guest?: boolean; returnTo: string; users: SocialRecommendation[] }) {
  return (
    <SurfaceCard className="border-border-soft/70 bg-surface/80 p-4 shadow-none">
      <h2 className="text-sm font-semibold text-ink">推荐关注</h2>
      <div className="mt-3 space-y-3">
        {guest ? <GuestLoginButton className="secondary-button min-h-9 rounded-full px-4 text-sm" message="登录后可查看推荐关注">查看推荐</GuestLoginButton> : users.length === 0 ? (
          <p className="rounded-xl bg-surface-muted px-4 py-6 text-center text-sm font-medium text-slate-500">暂时没有同条件推荐。</p>
        ) : (
          users.map((user) => (
            <div key={user.id} className="flex items-center justify-between gap-3 rounded-xl px-1 py-1">
              <a className="flex min-w-0 items-center gap-3" href={`/students/${user.id}`}>
                <SocialAvatar size="sm" user={user} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink">{user.nickname}</span>
                  <span className="block truncate text-xs font-medium text-slate-500">@{user.username}</span>
                </span>
              </a>
              <form action={followFromCircle}>
                <input name="targetId" type="hidden" value={user.id} />
                <input name="returnTo" type="hidden" value={returnTo} />
                <button className="secondary-button min-h-9 rounded-full px-4 text-sm" type="submit">
                  关注
                </button>
              </form>
            </div>
          ))
        )}
      </div>
    </SurfaceCard>
  );
}

function getScope(tab?: string): BuddyFeedScope {
  return tab === "following" ? "following" : "discover";
}

function getSort(sort?: string): BuddyFeedSort {
  return sort === "hot" ? "hot" : "latest";
}

function buildCircleHref(params?: CircleSearchParams, overrides?: { sort?: BuddyFeedSort; tab?: BuddyFeedScope }) {
  const query = new URLSearchParams();
  query.set("tab", overrides?.tab || getScope(params?.tab));
  const sort = overrides?.sort || getSort(params?.sort);
  if (sort === "hot") query.set("sort", sort);
  if (params?.province) query.set("province", params.province);
  if (params?.studySystem) query.set("studySystem", params.studySystem);
  if (params?.majorId) query.set("majorId", params.majorId);
  return `/buddy-circle?${query.toString()}`;
}

async function markFollowingFeedAsRead(readThroughAt: string) {
  "use server";
  const user = await requireUser();
  if (user.role !== "student") {
    return;
  }
  const parsedReadThroughAt = new Date(readThroughAt);
  if (!Number.isFinite(parsedReadThroughAt.getTime())) {
    return;
  }
  await markFollowingFeedRead(user.id, parsedReadThroughAt);
}

async function markDiscoveryFeedAsRead(readThroughAt: string) {
  "use server";
  const user = await requireUser();
  if (user.role !== "student") {
    return;
  }
  const parsedReadThroughAt = new Date(readThroughAt);
  if (!Number.isFinite(parsedReadThroughAt.getTime())) {
    return;
  }
  await markDiscoveryFeedRead(user.id, parsedReadThroughAt);
}

async function followFromCircle(formData: FormData) {
  "use server";
  const user = await requireUser();
  try {
    await followUser(user.id, String(formData.get("targetId") || ""));
  } catch (error) {
    redirectWithError(formData, error);
  }
  revalidatePath("/buddy-circle");
  redirect(getReturnTo(formData));
}

function getReturnTo(formData: FormData) {
  const returnTo = String(formData.get("returnTo") || "/buddy-circle");
  return returnTo.startsWith("/buddy-circle") ? returnTo : "/buddy-circle";
}

function redirectWithError(formData: FormData, error: unknown): never {
  const buddyError = formatBuddyError(error);
  const returnTo = new URL(`http://local${getReturnTo(formData)}`);
  returnTo.searchParams.set("error", buddyError?.code || "UNKNOWN");
  redirect(`${returnTo.pathname}${returnTo.search}`);
}
import type { ReactNode } from "react";
