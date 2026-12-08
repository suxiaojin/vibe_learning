import Link from "next/link";

const linkClassName = "inline-flex min-h-9 items-center rounded-sm hover:text-slate-900 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";

export function SiteFooterLinks({
  agreementLabel = "用户协议",
  privacyLabel = "隐私协议"
}: {
  agreementLabel?: string;
  privacyLabel?: string;
}) {
  return (
    <nav aria-label="网站信息" className="flex flex-wrap justify-center gap-x-5 text-center text-sm text-slate-600">
      <a className={linkClassName} href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">
        苏ICP备18028390号-1
      </a>
      <Link className={linkClassName} href="/index" prefetch={false} target="_blank" rel="noopener noreferrer">
        网站首页
      </Link>
      <Link className={linkClassName} href="/user-agreement" prefetch={false} target="_blank" rel="noopener noreferrer">
        {agreementLabel}
      </Link>
      <Link className={linkClassName} href="/privacy-policy" prefetch={false} target="_blank" rel="noopener noreferrer">
        {privacyLabel}
      </Link>
    </nav>
  );
}
