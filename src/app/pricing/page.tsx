import type { Metadata } from "next"
import Link from "next/link"
import { Check } from "lucide-react"
import { PLANS } from "@filemora/shared"
import { CheckoutCancelled, PricingAction } from "@/components/account/PricingActions"
import { Breadcrumbs } from "@/components/layout/Breadcrumbs"
import { formatBytes } from "@/lib/files/format-bytes"
import { buildMetadata } from "@/lib/seo/metadata"

export const metadata: Metadata = buildMetadata({
  title: "Pricing",
  description:
    "Every Filemora browser tool is free and unlimited, with no account. Optional accounts add processing history and higher daily limits for large files.",
  path: "/pricing",
})

/** Shown only when set: no price is ever invented in code. */
const PRO_PRICE = process.env.NEXT_PUBLIC_PRO_PRICE_MONTH_LABEL
const ANON_JOBS = Number(process.env.NEXT_PUBLIC_ANON_JOBS_PER_DAY ?? 50)

export default function PricingPage() {
  const free = PLANS.free
  const pro = PLANS.pro
  return (
    <main id="main-content" className="page">
      <Breadcrumbs crumbs={[{ name: "Pricing", path: "/pricing" }]} />
      <header className="page-hero">
        <h1>Pricing</h1>
        <p>
          The tools are free. Files processed in your browser are never limited and never uploaded.
          Plans only change how many large files we process on our servers each day.
        </p>
      </header>
      <CheckoutCancelled />
      <div className="plan-grid">
        <section className="plan-card" aria-labelledby="plan-none">
          <h2 id="plan-none">No account</h2>
          <p className="plan-price">Free</p>
          <ul>
            <li>
              <Check size={16} aria-hidden="true" /> Every browser tool, unlimited
            </li>
            <li>
              <Check size={16} aria-hidden="true" /> Up to {ANON_JOBS} large-file jobs a day
            </li>
            <li>
              <Check size={16} aria-hidden="true" /> Nothing to sign up for
            </li>
          </ul>
          <Link href="/tools" className="button-secondary">
            Use the tools
          </Link>
        </section>
        <section className="plan-card" aria-labelledby="plan-free">
          <h2 id="plan-free">{free.name}</h2>
          <p className="plan-price">Free</p>
          <ul>
            {free.features.map((feature) => (
              <li key={feature}>
                <Check size={16} aria-hidden="true" /> {feature}
              </li>
            ))}
          </ul>
          <PricingAction plan="free" />
        </section>
        <section className="plan-card plan-card-featured" aria-labelledby="plan-pro">
          <h2 id="plan-pro">{pro.name}</h2>
          <p className="plan-price">{PRO_PRICE ?? "Paid plan"}</p>
          <ul>
            {pro.features.map((feature) => (
              <li key={feature}>
                <Check size={16} aria-hidden="true" /> {feature}
              </li>
            ))}
          </ul>
          <PricingAction plan="pro" />
        </section>
      </div>
      <div className="prose pricing-notes">
        <h2>Good to know</h2>
        <ul>
          <li>
            Daily limits reset at midnight UTC. A “job” is one run of a tool on our servers; data is
            the total size of the files you upload, up to {formatBytes(free.quota.bytesPerDay)} a
            day on a free account.
          </li>
          <li>
            Payments are handled by our payment provider; we never see or store your card number.
            Cancel any time from Settings: Pro stays active until the end of the period you paid
            for.
          </li>
          <li>
            Deleting your account cancels a paid plan straight away and deletes your files, history
            and settings. See the <Link href="/privacy">privacy policy</Link>.
          </li>
        </ul>
      </div>
    </main>
  )
}
