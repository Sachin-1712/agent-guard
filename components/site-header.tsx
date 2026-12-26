import Link from "next/link";
import { Logo } from "@/components/logo";
import { LINKS } from "@/lib/links";

const LINK = "min-h-11 items-center text-sm whitespace-nowrap font-medium text-muted transition-colors hover:text-ink";

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-paper">
      <div className="wrap flex items-center justify-between gap-4 py-2.5">
        <Logo />
        <nav aria-label="Main" className="flex items-center gap-4 sm:gap-7">
          <Link href={LINKS.blog} className={`${LINK} inline-flex`}>
            Blog
          </Link>
          <a href={LINKS.report} className={`${LINK} hidden md:inline-flex`}>
            Report
          </a>
          <a href={LINKS.repo} className={`${LINK} hidden md:inline-flex`}>
            GitHub
          </a>
          <Link href="/health-check" className="btn btn-navy px-4 whitespace-nowrap sm:px-6">
            Check an API
          </Link>
        </nav>
      </div>
    </header>
  );
}
