import {
  ArrowRight,
  BookOpenCheck,
  BookText,
  Braces,
  Calculator,
  Languages,
  Mail,
  NotebookPen,
  Play,
  Star
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getIndexConfig, listIndexBuddyProjects, listIndexCourseRegions } from "@/lib/index-homepage";
import { getIndexFeaturedPaperIds, indexImageUrl, indexMaterialSlots, indexThemeColor, type IndexConfig, type IndexImage } from "@/lib/index-homepage-config";
import { HomepageCarousel } from "./homepage-carousel";
import { HomepageCommunityCarousel } from "./homepage-community-carousel";
import { HomepageHeader } from "./homepage-header";
import { getHomepagePastExamCatalog, listIndexPastExamGroups } from "./homepage-past-exam-data";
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

const policySlots = [1, 2, 3, 4, 5, 6];

function SectionMore() {
  return (
    <div className={styles.sectionFooter}>
      <button type="button" disabled>
        更多 <ArrowRight aria-hidden="true" size={14} />
      </button>
    </div>
  );
}

function slideshowImages(images: IndexImage[]) {
  return images.map(({ slot, alt }) => ({ src: indexImageUrl(slot), alt }));
}

function HomepageFooter({ config }: { config: IndexConfig["footer"] }) {
  const { brand, description, contactTitle, emailLabel, email, wechatTitle, wechatImage, logo, showLogo, bottomBrand, icp, icpUrl } = config;
  const qrUrl = indexImageUrl(wechatImage);
  const logoUrl = indexImageUrl(logo);

  return (
    <footer className={styles.footer} data-light-theme={config.theme === "default"} style={{ backgroundColor: indexThemeColor(config.theme) }}>
      <div className={styles.container}>
        <div className={styles.footerMain}>
          <div>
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
            {contactTitle || email ? <div className={styles.contact}>
              {contactTitle ? <h2>{contactTitle}</h2> : null}
              {email ? <p><Mail aria-hidden="true" size={17} />{emailLabel ? <span>{emailLabel}</span> : null}<a href={`mailto:${email}`}>{email}</a></p> : null}
            </div> : null}
            {wechatTitle || qrUrl ? <div className={`${styles.contact} ${styles.wechatContact}`}>
              {wechatTitle ? <h2>{wechatTitle}</h2> : null}
              {qrUrl ? <a href={qrUrl} target="_blank" rel="noopener noreferrer" aria-label="查看客服微信二维码大图">
                <Image src={qrUrl} alt="客服微信二维码" width={128} height={128} unoptimized />
              </a> : null}
            </div> : null}
          </div>
        </div>
        {bottomBrand || icp ? <div className={styles.footerBottom}>
          {bottomBrand ? <span>{bottomBrand}</span> : null}
          {icp ? icpUrl ? <a href={icpUrl} target="_blank" rel="noopener noreferrer">{icp}</a> : <span>{icp}</span> : null}
        </div> : null}
      </div>
    </footer>
  );
}

export async function Homepage() {
  const [config, pastExamCatalog] = await Promise.all([getIndexConfig(), getHomepagePastExamCatalog()]);
  const { cards } = config.courses;
  const [regions, availableProjects] = await Promise.all([
    cards.length ? listIndexCourseRegions([...new Set(cards.map(({ key }) => key.split(":")[0]))]) : [],
    listIndexBuddyProjects(config.buddy.projectKeys)
  ]);
  const coursesByKey = new Map(regions.flatMap((region) =>
    region.courses.map((course) => [course.key, { name: course.name, scope: region.name }] as const)
  ));
  const courses = new Map(cards.flatMap(({ slot, key, description, iconSlot }) => {
    const course = coursesByKey.get(key);
    return course ? [[slot, { ...course, description, iconUrl: indexImageUrl(iconSlot ?? "") }] as const] : [];
  }));
  const projectsByKey = new Map(availableProjects.map((project) => [project.key, project]));
  const projects = config.buddy.projectKeys.flatMap((key) => {
    const project = projectsByKey.get(key);
    return project ? [project] : [];
  });
  const defaultPaperIds = getIndexFeaturedPaperIds(config.papers, listIndexPastExamGroups(pastExamCatalog));

  return (
    <div className={styles.page}>
      <a className={styles.skipLink} href="#homepage-content">跳到主要内容</a>
      <HomepageHeader config={config.header} />

      <main id="homepage-content" aria-label="Vibe Learning 备考首页">
        <h1 className="sr-only">Vibe Learning 专转本与专升本备考</h1>
        <HomepageCarousel slides={slideshowImages(config.hero.images)} intervalMs={config.hero.seconds * 1000} />

        <section id="course-practice" className={styles.section} aria-labelledby="course-practice-title">
          <div className={styles.container}>
            <div className={styles.sectionHeading}>
              <h2 id="course-practice-title">课程练习</h2>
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
                      <button type="button" disabled><Play aria-hidden="true" size={14} />在线闯关</button>
                      <button type="button" disabled><NotebookPen aria-hidden="true" size={14} />专项练习</button>
                    </div>
                  </div>
                </article>
                );
              })}
            </div>
            <SectionMore />
          </div>
        </section>

        <section id="past-papers" className={`${styles.section} ${styles.tinted}`} aria-labelledby="past-papers-title">
          <div className={styles.container}>
            <div className={styles.sectionHeading}>
              <h2 id="past-papers-title">历年真题</h2>
              {config.papers.subtitle ? <p>{config.papers.subtitle}</p> : null}
            </div>
            <HomepagePastExams catalog={pastExamCatalog} defaultPaperIds={defaultPaperIds} />
            <SectionMore />
          </div>
        </section>

        <section id="study-buddy" className={styles.section} aria-labelledby="study-buddy-title">
          <div className={styles.container}>
            <div className={styles.sectionHeading}>
              <h2 id="study-buddy-title">学习搭子</h2>
              {config.buddy.subtitle ? <p>{config.buddy.subtitle}</p> : null}
            </div>
            {projects.length === 0 ? <p className="sr-only">公开项目资料待配置。</p> : null}
            <ul className={styles.materialGrid} aria-hidden={projects.length === 0}>
              {projects.length ? projects.map(({ key, title, href }) => (
                <li className={styles.materialCard} key={key}>
                  <span className={styles.materialBadge}>PDF</span>
                  <span className={styles.materialTitle}>{title}</span>
                  <Link className={styles.materialRead} href={href} prefetch={false}>在线阅读</Link>
                </li>
              )) : studyMaterialSlots.map((slot) => (
                <li className={styles.materialCard} key={slot}>
                  <span className={styles.materialBadge}>PDF</span>
                  <span className={styles.materialPlaceholder} />
                  <button className={styles.materialRead} type="button" disabled>在线阅读</button>
                </li>
              ))}
            </ul>
            <SectionMore />
          </div>
        </section>

        <section id="community" className={`${styles.section} ${styles.tinted}`} aria-labelledby="community-title">
          <div className={styles.container}>
            <HomepageCommunityCarousel
              subtitle={config.community.subtitle}
              screenshots={slideshowImages(config.community.images)}
              intervalMs={config.community.seconds * 1000}
            />
          </div>
        </section>

        <section id="policies" className={styles.section} aria-labelledby="policies-title">
          <div className={styles.container}>
            <div className={styles.sectionHeading}>
              <h2 id="policies-title">政策资讯</h2>
              {config.policies.subtitle ? <p>{config.policies.subtitle}</p> : null}
            </div>
            <p className="sr-only">政策资讯待配置。</p>
            <div className={styles.policyLayout} aria-hidden="true">
              <article className={styles.policyFeatured}>
                <span className={styles.policyTag}>报考指南</span>
                <div className={styles.policyFeaturedCopy}>
                  <h3>重点推荐</h3>
                  <span className={styles.policyLines} />
                </div>
              </article>
              <ul className={styles.policyList}>
                {policySlots.map((slot) => (
                  <li className={styles.policyCard} key={slot}>
                    <span className={styles.policyDate}>
                      <span>年-月</span>
                      <span>日</span>
                    </span>
                    <span className={styles.policyLines} />
                    <button className={styles.policyDetail} type="button" disabled>
                      查看详情 <ArrowRight aria-hidden="true" size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <SectionMore />
          </div>
        </section>
      </main>

      <HomepageFooter config={config.footer} />
    </div>
  );
}
