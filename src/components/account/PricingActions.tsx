"use client"

import Link from "next/link"
import { useState, useSyncExternalStore } from "react"
import {
  ACCOUNTS_ENABLED,
  BILLING_ENABLED,
  isSignedIn,
  startCheckout,
  subscribeSignedIn,
} from "@/lib/api/account"
import { FormMessage, messageOf } from "./forms"

const YEARLY = process.env.NEXT_PUBLIC_PRO_PRICE_YEAR_LABEL

/** The button on a pricing card: create an account, or go to checkout. */
export function PricingAction({ plan }: { plan: "free" | "pro" }) {
  const signedIn = useSyncExternalStore(subscribeSignedIn, isSignedIn, () => false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (plan === "free") {
    if (!ACCOUNTS_ENABLED) return <p className="plan-soon">Accounts are coming soon.</p>
    return signedIn ? (
      <Link href="/dashboard" className="button-secondary">
        Go to your account
      </Link>
    ) : (
      <Link href="/register" className="button-secondary">
        Create a free account
      </Link>
    )
  }

  if (!BILLING_ENABLED) return <p className="plan-soon">Coming soon.</p>
  if (!signedIn) {
    return (
      <Link href="/register?next=%2Fpricing" className="button-primary">
        Create an account to upgrade
      </Link>
    )
  }
  const checkout = (interval: "month" | "year") => {
    setBusy(true)
    setError(null)
    startCheckout(interval).then(
      // The plan changes only once the provider confirms the payment, not on return.
      ({ checkoutUrl }) => window.location.assign(checkoutUrl),
      (e: unknown) => {
        setError(messageOf(e))
        setBusy(false)
      },
    )
  }
  return (
    <div className="plan-actions">
      <FormMessage error={error} />
      <button
        type="button"
        className="button-primary"
        disabled={busy}
        onClick={() => checkout("month")}
      >
        {busy ? "Opening checkout…" : "Upgrade monthly"}
      </button>
      {YEARLY && (
        <button
          type="button"
          className="button-secondary"
          disabled={busy}
          onClick={() => checkout("year")}
        >
          Upgrade yearly ({YEARLY})
        </button>
      )}
    </div>
  )
}

/** Shown when the visitor comes back from a cancelled checkout. */
export function CheckoutCancelled() {
  const cancelled = useSyncExternalStore(
    () => () => {},
    () => window.location.search.includes("checkout=cancelled"),
    () => false,
  )
  return cancelled ? <FormMessage success="Checkout cancelled. You haven't been charged." /> : null
}
