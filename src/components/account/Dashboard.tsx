"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { PLANS, type MeResponse } from "@filemora/shared"
import { BILLING_ENABLED, resendVerification } from "@/lib/api/account"
import { formatBytes } from "@/lib/files/format-bytes"
import { AccountGate, AccountNav } from "./AccountGate"
import { FormMessage, messageOf } from "./forms"

function Meter({
  label,
  used,
  limit,
  format,
}: {
  label: string
  used: number
  limit: number
  format: (n: number) => string
}) {
  const percent = Math.min(100, Math.round((used / Math.max(1, limit)) * 100))
  return (
    <div className="usage-meter">
      <div className="usage-meter-label">
        <span>{label}</span>
        <span>
          {format(used)} of {format(limit)}
        </span>
      </div>
      <progress
        max={limit}
        value={Math.min(used, limit)}
        aria-label={`${label}: ${percent}% used`}
      />
    </div>
  )
}

function VerifyBanner() {
  const [sent, setSent] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="notice">
      <p>
        <strong>Confirm your email address.</strong> We sent you a link when you signed up. You need
        a confirmed address to reset your password or buy a plan.
      </p>
      <button
        type="button"
        className="button-secondary"
        onClick={() =>
          resendVerification().then(
            () => setSent("Sent. Check your inbox (and spam folder)."),
            (e: unknown) => setError(messageOf(e)),
          )
        }
      >
        Send the link again
      </button>
      <FormMessage error={error} success={sent} />
    </div>
  )
}

/** After checkout the plan changes only when the provider confirms it: poll briefly. */
function CheckoutNotice({ me, reload }: { me: MeResponse; reload: () => Promise<void> }) {
  const [returned] = useState(
    () => typeof window !== "undefined" && window.location.search.includes("checkout=success"),
  )
  const confirmed = me.user.plan === "pro"
  useEffect(() => {
    if (!returned || confirmed) return
    let tries = 0
    const timer = setInterval(() => {
      if (++tries > 10) clearInterval(timer)
      else void reload()
    }, 3000)
    return () => clearInterval(timer)
  }, [returned, confirmed, reload])
  if (!returned) return null
  return (
    <FormMessage
      success={
        confirmed
          ? "Payment confirmed: you're on Pro. Thank you!"
          : "Thanks! Your plan will update as soon as the payment provider confirms the payment. This usually takes a few seconds."
      }
    />
  )
}

export function Dashboard() {
  return (
    <AccountGate path="/dashboard">
      {(me, reload) => {
        const plan = PLANS[me.user.plan]
        return (
          <div className="account-page">
            <AccountNav current="dashboard" />
            <CheckoutNotice me={me} reload={reload} />
            {!me.user.emailVerified && <VerifyBanner />}
            <section className="account-card" aria-labelledby="plan-heading">
              <h2 id="plan-heading">Your plan: {plan.name}</h2>
              <p className="account-muted">Signed in as {me.user.email}</p>
              {me.user.billing.renewsAt && (
                <p className="account-muted">
                  {me.user.billing.cancelAtPeriodEnd ? "Ends" : "Renews"} on{" "}
                  {new Date(me.user.billing.renewsAt).toLocaleDateString()}
                  {me.user.billing.status === "past_due" &&
                    ". Your last payment failed: update your card in Settings."}
                </p>
              )}
              {me.user.plan === "free" && BILLING_ENABLED && (
                <Link href="/pricing" className="button-secondary">
                  See Pro
                </Link>
              )}
            </section>
            <section className="account-card" aria-labelledby="usage-heading">
              <h2 id="usage-heading">Large-file processing today</h2>
              <p className="account-muted">
                Browser tools are unlimited. These limits cover files processed on our servers, and
                reset at{" "}
                {new Date(me.usage.resetAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                .
              </p>
              <Meter
                label="Jobs"
                used={me.usage.used.jobs}
                limit={me.usage.limits.jobs}
                format={(n) => n.toLocaleString()}
              />
              <Meter
                label="Data"
                used={me.usage.used.bytes}
                limit={me.usage.limits.bytes}
                format={formatBytes}
              />
            </section>
            <section className="account-card" aria-labelledby="next-heading">
              <h2 id="next-heading">Shortcuts</h2>
              <ul className="account-links">
                <li>
                  <Link href="/tools">All tools</Link>
                </li>
                <li>
                  <Link href="/history">Processing history</Link>
                </li>
                <li>
                  <Link href="/settings">Settings, password and account deletion</Link>
                </li>
              </ul>
            </section>
          </div>
        )
      }}
    </AccountGate>
  )
}
