import Link from "next/link";
import { SocialAvatar } from "@/components/social-post-card";
import type { listIndexCommunityMembers } from "@/lib/index-homepage";
import styles from "./homepage.module.css";

export function HomepageCommunityMembers({ members, title }: {
  members: Awaited<ReturnType<typeof listIndexCommunityMembers>>;
  title: string;
}) {
  if (!members.length) return null;

  return (
    <section className={styles.communityMembers} aria-labelledby="community-members-title">
      <h3 id="community-members-title">{title}</h3>
      <ul className={styles.communityMemberGrid}>
        {members.map((member) => {
          const href = `/students/${encodeURIComponent(member.id)}`;
          return (
            <li className={styles.communityMember} key={member.id}>
              <Link className={styles.communityMemberAvatarLink} href={href} prefetch={false} aria-label={`查看 ${member.nickname} 的个人中心`}>
                <SocialAvatar className={styles.communityMemberAvatar} size="lg" user={member} />
              </Link>
              <div className={styles.communityMemberIdentity}>
                <h4><Link className={styles.communityMemberNameLink} href={href} prefetch={false}>{member.nickname}</Link></h4>
                {member.regionMajor ? <p>{member.regionMajor}</p> : null}
              </div>
              <p className={styles.communityMemberReason}>{member.reason}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
