import {
  ArrowRight,
  BookOpenCheck,
  BookText,
  Braces,
  Calculator,
  Languages,
  Mail,
  Phone,
  NotebookPen,
  Play,
  Star
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { PublicStudyOpenButton } from "@/components/ai-study/public-study-open";
import { StudentThemePublicBanner } from "@/components/student-theme-scope";
import { getCurrentUser } from "@/lib/auth";
import { getIndexConfig, listIndexBuddyProjects, listIndexCommunityMembers, listIndexCourseRegions } from "@/lib/index-homepage";
import { getIndexFeaturedPaperIds, indexImageUrl, indexMaterialSlots, indexThemeColor, type IndexConfig, type IndexImage } from "@/lib/index-homepage-config";
import { policyArticlePath, policyDateLabel, policyIndexPath } from "@/lib/policy-article-config";
import { listHomepagePolicies } from "@/lib/policy-articles";
import { prisma } from "@/lib/prisma";
import { HomepageCarousel } from "./homepage-carousel";
import { HomepageCommunityCarousel } from "./homepage-community-carousel";
import { HomepageCommunityMembers } from "./homepage-community-members";
import { HomepageHeader } from "./homepage-header";
import { HomepageWechatQr } from "./homepage-wechat-qr";
import { filterHomepagePastExamCatalog, getHomepagePastExamCatalog, listIndexPastExamGroups } from "./homepage-past-exam-data";
import { HomepagePastExams } from "./homepage-past-exams";
import styles from "./homepage.module.css";

const practiceSlots = [
  { icon: Languages, tone: "blue" },
  { icon: Calculator, tone: "slate" },
  { icon: BookText, tone: "mint" },
  { icon: Braces, tone: "lilac" },
  { icon: Star, tone: "berry" }
] as const;

const studyMaterialSlots = Array.from({ length: indexMaterialSlots }, (_, index) => index);

function SectionMore({ href }: { href?: string }) {
  return (
    <div className={styles.sectionFooter}>
      {href ? <Link href={href}>更多 <ArrowRight aria-hidden="true" size={14} /></Link> : <button type="button" disabled>
        更多 <ArrowRight aria-hidden="true" size={14} />
      </button>}
    </div>
  );
}

function slideshowImages(images: IndexImage[]) {
  return images.map(({ slot, alt }) => ({ src: indexImageUrl(slot), alt }));
}

function HomepageFooter({ config }: { config: IndexConfig["footer"] }) {
  const { brand, description, contactTitle, emailLabel, email, phone, wechatImage, logo, showLogo, bottomBrand, icp, icpUrl } = config;
  const qrUrl = indexImageUrl(wechatImage);
  const logoUrl = indexImageUrl(logo);

  return (
    <footer className={styles.footer} data-light-theme={config.theme === "default"} style={{ backgroundColor: indexThemeColor(config.theme) }}>
      <div className={styles.container}>
        <div className={styles.footerMain}>
          <div className={styles.footerAbout}>
            {brand || showLogo ? <div className={styles.brand}>
              {showLogo ? logoUrl
                ? <Image src={logoUrl} alt="" width={24} height={24} unoptimized />
                : <BookOpenCheck aria-hidden="true" size={23} />
                : null}
              {brand ? <span>{brand}</span> : null}
            </div> : null}
            {description ? <p>{description}</p> : null}
          </div>
          <div className={styles.footerContacts}>
            {contactTitle || email || phone ? <div className={styles.contact}>
              {contactTitle ? <h2>{contactTitle}</h2> : null}
              {email ? <p><Mail aria-hidden="true" size={17} />{emailLabel ? <span>{emailLabel}</span> : null}<a href={`mailto:${email}`}>{email}</a></p> : null}
              {phone ? <div className={styles.contactRow}><Phone aria-hidden="true" size={17} /><span>微信&amp;电话：</span>{qrUrl ? <HomepageWechatQr phone={phone} src={qrUrl} /> : <span>{phone}</span>}</div> : null}
            </div> : null}
          </div>
        </div>
        <div className={styles.footerBottom}>
          {bottomBrand ? <span>{bottomBrand}</span> : null}
          <span className={styles.footerBottomItem}>{bottomBrand ? <span aria-hidden="true">|</span> : null}<Link href="/user-agreement" target="_blank" rel="noopener noreferrer">用户协议</Link></span>
          <span className={styles.footerBottomItem}><span aria-hidden="true">|</span><Link href="/privacy-policy" target="_blank" rel="noopener noreferrer">隐私协议</Link></span>
          {icp ? <span className={styles.footerBottomItem}><span aria-hidden="true">|</span>{icpUrl ? <a href={icpUrl} target="_blank" rel="noopener noreferrer">{icp}</a> : <span>{icp}</span>}</span> : null}
        </div>
      </div>
    </footer>
  );
}

export async function Homepage() {
  const [config, pastExamCatalog, user] = await Promise.all([getIndexConfig(), getHomepagePastExamCatalog(), getCurrentUser()]);
  const profile = user ? await prisma.studentProfile.findUnique({
    where: { userId: user.id },
    select: { avatarImage: true, nickname: true }
  }) : null;
  const account = user ? { image: profile?.avatarImage || "", name: profile?.nickname || user.username } : null;
  const { cards } = config.courses;
  const [regions, availableProjects, { featured, latest }, communityMembers] = await Promise.all([
    cards.length ? listIndexCourseRegions([...new Set(cards.map(({ key }) => key.split(":")[0]))]) : [],
    listIndexBuddyProjects(config.buddy.projectKeys),
    listHomepagePolicies(config.policies.featuredArticleId),
    listIndexCommunityMembers(config.community.members)
  ]);
  const coursesByKey = new Map(regions.flatMap((region) =>
    region.courses.map((course) => [course.key, { name: course.name, scope: region.name }] as const)
  ));
  const courses = new Map(cards.flatMap(({ slot, key, description, iconSlot }) => {
    const course = coursesByKey.get(key);
    return course ? [[slot, { ...course, key, description, iconUrl: indexImageUrl(iconSlot ?? "") }] as const] : [];
  }));
  const projectsByKey = new Map(availableProjects.map((project) => [project.key, project]));
  const projects = config.buddy.projectKeys.flatMap((key) => {
    const project = projectsByKey.get(key);
    return project ? [project] : [];
  });
  const defaultPaperIds = getIndexFeaturedPaperIds(config.papers, listIndexPastExamGroups(pastExamCatalog));
  const visiblePastExamCatalog = filterHomepagePastExamCatalog(pastExamCatalog, defaultPaperIds);

  return (
    <div className={styles.page}>
      <a className={styles.skipLink} href="#homepage-content">跳到主要内容</a>
      <HomepageHeader config={config.header} account={account} />

      <main id="homepage-content" aria-label="Vibe Learning 备考首页">
        <h1 className="sr-only">Vibe Learning 专转本与专升本备考</h1>
        <StudentThemePublicBanner />
        <HomepageCarousel slides={slideshowImages(config.hero.images)} intervalMs={config.hero.seconds * 1000} />

        <section id="course-practice" className={styles.section} aria-labelledby="course-practice-title">
          <div className={styles.container}>
            <div className={styles.sectionHeading}>
              <h2 id="course-practice-title">{config.courses.title}</h2>
              {config.courses.subtitle ? <p>{config.courses.subtitle}</p> : null}
            </div>
            {courses.size === 0 ? <p className="sr-only">课程资料待配置。</p> : null}
            <div className={styles.practiceGrid}>
              {practiceSlots.map(({ icon: Icon, tone }, index) => {
                const course = courses.get(index);
                return (
                <article className={styles.practiceCard} key={tone} aria-hidden={!course}>
                  <div className={styles.courseArt} data-tone={tone}>
                    <span>
                      {course?.iconUrl ? <Image src={course.iconUrl} alt="" width={44} height={44} unoptimized />
                        : <Icon aria-hidden="true" size={35} strokeWidth={1.7} />}
                    </span>
                  </div>
                  <div className={styles.practiceCopy}>
                    {course ? <span className={styles.courseScope}>{course.scope}</span> : <span className={styles.cardMeta} />}
                    <h3>{course?.name ?? "课程名称"}</h3>
                    {course ? <p>{course.description}</p> : <span className={styles.practiceDescription} />}
                    <div className={styles.practiceActions}>
                      {course ? <form action="/api/learning/guest/preview" method="post"><input type="hidden" name="course" value={course.key} /><button name="target" value="challenge" type="submit"><Play aria-hidden="true" size={14} />在线闯关</button></form> : <button type="button" disabled><Play aria-hidden="true" size={14} />在线闯关</button>}
                      {course ? <form action="/api/learning/guest/preview" method="post"><input type="hidden" name="course" value={course.key} /><button name="target" value="practice" type="submit"><NotebookPen aria-hidden="true" size={14} />专项练习</button></form> : <button type="button" disabled><NotebookPen aria-hidden="true" size={14} />专项练习</button>}
                    </div>
                  </div>
                </article>
                );
              })}
            </div>
            <SectionMore href="/course-center?setup=1" />
          </div>
        </section>

        <section id="past-papers" className={`${styles.section} ${styles.tinted}`} aria-labelledby="past-papers-title">
          <div className={styles.container}>
            <div className={styles.sectionHeading}>
              <h2 id="past-papers-title">{config.papers.title}</h2>
              {config.papers.subtitle ? <p>{config.papers.subtitle}</p> : null}
            </div>
            <HomepagePastExams catalog={visiblePastExamCatalog} defaultPaperIds={defaultPaperIds} />
          </div>
        </section>

        <section id="study-buddy" className={styles.section} aria-labelledby="study-buddy-title">
          <div className={styles.container}>
            <div className={styles.sectionHeading}>
              <h2 id="study-buddy-title">{config.buddy.title}</h2>
              {config.buddy.subtitle ? <p>{config.buddy.subtitle}</p> : null}
            </div>
            {projects.length === 0 ? <p className="sr-only">公开项目资料待配置。</p> : null}
            <ul className={styles.materialGrid} aria-hidden={projects.length === 0}>
              {projects.length ? projects.map(({ key, title }) => (
                <li className={`${styles.materialCard} ${styles.materialCardClickable}`} key={key}>
                  <span className={styles.materialBadge}>PDF</span>
                  <span className={styles.materialTitle}>{title}</span>
                  <span className={styles.materialRead} aria-hidden="true">在线阅读</span>
                  <PublicStudyOpenButton className={styles.materialCardClick} kind={key.startsWith("official:") ? "official" : "ai"} id={key.slice(key.indexOf(":") + 1)} label={`在线阅读 ${title}`}>{null}</PublicStudyOpenButton>
                </li>
              )) : studyMaterialSlots.map((slot) => (
                <li className={styles.materialCard} key={slot}>
                  <span className={styles.materialBadge}>PDF</span>
                  <span className={styles.materialPlaceholder} />
                  <button className={styles.materialRead} type="button" disabled>在线阅读</button>
                </li>
              ))}
            </ul>
            <SectionMore href="/study-buddy" />
          </div>
        </section>

        <section id="community" className={`${styles.section} ${styles.tinted}`} aria-labelledby="community-title">
          <div className={styles.container}>
            <HomepageCommunityCarousel
              title={config.community.title}
              subtitle={config.community.subtitle}
              screenshots={slideshowImages(config.community.images).map((image) => ({ ...image, alt: "" }))}
              intervalMs={config.community.seconds * 1000}
              guest={!user}
            />
            <HomepageCommunityMembers members={communityMembers} title={config.community.membersTitle} />
          </div>
        </section>

        <section id="policies" className={styles.section} aria-labelledby="policies-title">
          <div className={styles.container}>
            <div className={styles.sectionHeading}>
              <h2 id="policies-title">{config.policies.title}</h2>
              {config.policies.subtitle ? <p>{config.policies.subtitle}</p> : null}
            </div>
            {featured ? (
              <div className={styles.policyLayout} data-has-latest={latest.length > 0}>
                <article className={styles.policyFeatured}>
                  <span className={styles.policyTag}>重点推荐</span>
                  <div className={styles.policyFeaturedCopy}>
                    <h3><Link href={policyArticlePath(featured.article.slug, featured.regionOption.provinceCode)}>{featured.title}</Link></h3>
                    {featured.summary ? <p className={styles.policyExcerpt}>{featured.summary}</p> : null}
                  </div>
                </article>
                {latest.length ? <ul className={styles.policyList}>
                  {latest.map((article) => {
                    const date = policyDateLabel(article.publishedAt);
                    return (
                      <li className={styles.policyCard} key={article.articleId}>
                        <time className={styles.policyDate} dateTime={article.publishedAt.toISOString()} aria-label={date}>
                          <span>{date.slice(0, 7)}</span>
                          <span>{date.slice(8)}</span>
                        </time>
                        <div className={styles.policyCardBody}>
                          <h3><Link href={policyArticlePath(article.article.slug, article.regionOption.provinceCode)}>{article.title}</Link></h3>
                          {article.summary ? <p>{article.summary}</p> : null}
                        </div>
                      </li>
                    );
                  })}
                </ul> : null}
              </div>
            ) : <p className={styles.policyEmpty}>暂未发布政策资讯。</p>}
            <div className={styles.sectionFooter}>
              <Link href={policyIndexPath} aria-label="更多政策资讯">更多 <ArrowRight aria-hidden="true" size={14} /></Link>
            </div>
          </div>
        </section>
      </main>

      <HomepageFooter config={config.footer} />
    </div>
  );
}
