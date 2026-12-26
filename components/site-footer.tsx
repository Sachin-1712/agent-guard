import Link from "next/link";
import { Logo } from "@/components/logo";
import { LINKS } from "@/lib/links";

const LINK = "inline-flex min-h-11 items-center hover:text-white";

export function SiteFooter() {
  return (
    <footer className="on-navy bg-navy text-white">
      <div className="hatch h-3" />
      <div className="wrap flex flex-wrap items-center justify-between gap-x-10 gap-y-4 py-8">
        <Logo />
        <nav aria-label="Footer" className="flex flex-wrap gap-x-7 text-sm text-navy-muted">
          <Link href="/health-check" className={LINK}>
            Check an API
          </Link>
          <Link href={LINKS.blog} className={LINK}>
            Blog
          </Link>
          <a href={LINKS.report} className={LINK}>
            Report
          </a>
          <a href={LINKS.repo} className={LINK}>
            GitHub
          </a>
        </nav>
        <p className="text-sm text-navy-muted">© 2026 AgentGuard</p>
      </div>
    </footer>
  );
}
