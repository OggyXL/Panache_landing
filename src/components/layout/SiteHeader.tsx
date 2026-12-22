import Image from "next/image"
import Link from "next/link"
import { ArrowRight, ArrowUpRight } from "lucide-react"
import { AccountLink } from "@/components/account/AccountLink"

export function SiteHeader() {
  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <div className="announcement">
        <span className="announcement-dot" />
        Your everyday file toolkit, all in one place
        <Link href="/tools" className="announcement-link">
          Take a look <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
      <header className="site-header">
        <Link href="/" className="brand" aria-label="Filemora home">
          <Image src="/filemora-logo.svg" alt="Filemora" width={188} height={48} priority />
        </Link>
        <nav className="desktop-nav" aria-label="Main navigation">
          <Link href="/tools">All tools</Link>
          <Link href="/#how-it-works">How it works</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/help">Help</Link>
        </nav>
        <div className="header-actions">
          <AccountLink />
          <Link href="/tools" className="header-cta">
            Explore tools <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </header>
    </>
  )
}
