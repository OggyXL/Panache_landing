"use client"

import Link from "next/link"
import { useSyncExternalStore } from "react"
import { UserRound } from "lucide-react"
import { ACCOUNTS_ENABLED, isSignedIn, subscribeSignedIn } from "@/lib/api/account"

/** "Sign in" or "Account" in the header. Nothing at all while accounts are off. */
export function AccountLink() {
  // null on the server and during hydration: the static HTML has no link, so nothing shifts
  // for the common case of accounts being off, and there's no hydration mismatch.
  const signedIn = useSyncExternalStore(subscribeSignedIn, isSignedIn, () => null)
  if (!ACCOUNTS_ENABLED || signedIn === null) return null
  return signedIn ? (
    <Link href="/dashboard" className="account-link">
      <UserRound size={15} aria-hidden="true" /> Account
    </Link>
  ) : (
    <Link href="/login" className="account-link">
      Sign in
    </Link>
  )
}
