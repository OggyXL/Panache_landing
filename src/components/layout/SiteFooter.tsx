import Image from "next/image"
import Link from "next/link"

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <Link href="/" className="footer-brand" aria-label="Filemora home">
        <Image src="/filemora-logo.svg" alt="" width={150} height={38} />
      </Link>
      <p>Useful little tools for the files in your life.</p>
      <nav className="footer-links" aria-label="Footer">
        <Link href="/tools">All tools</Link>
        <Link href="/pricing">Pricing</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/help">Help</Link>
        <Link href="/about">About</Link>
      </nav>
      <span className="footer-copyright">© 2026 Filemora</span>
    </footer>
  )
}
