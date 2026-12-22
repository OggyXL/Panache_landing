"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import type { MeResponse } from "@filemora/shared"
import { AccountsOnly, FormMessage } from "./forms"
import { useAccount } from "./useAccount"

/** Shows its children only to a signed-in account; otherwise a way to sign in. */
export function AccountGate({
  path,
  children,
}: {
  path: string
  children: (me: MeResponse, reload: () => Promise<void>) => ReactNode
}) {
  const { state, reload } = useAccount()
  return (
    <AccountsOnly>
      {state.status === "loading" && (
        <p role="status" className="account-loading">
          Loading your account…
        </p>
      )}
      {state.status === "signed-out" && (
        <div className="auth-card">
          <h2>Sign in to continue</h2>
          <p>This page belongs to your Filemora account.</p>
          <Link href={`/login?next=${encodeURIComponent(path)}`} className="button-primary">
            Sign in
          </Link>
          <p className="auth-links">
            <span>
              No account? <Link href="/register">Create one</Link>. You don’t need one to use the
              tools.
            </span>
          </p>
        </div>
      )}
      {state.status === "error" && <FormMessage error={state.message} />}
      {state.status === "ready" && children(state.me, reload)}
    </AccountsOnly>
  )
}

export function AccountNav({ current }: { current: "dashboard" | "history" | "settings" }) {
  const links = [
    { id: "dashboard", href: "/dashboard", label: "Overview" },
    { id: "history", href: "/history", label: "History" },
    { id: "settings", href: "/settings", label: "Settings" },
  ] as const
  return (
    <nav className="account-nav" aria-label="Account">
      {links.map((link) => (
        <Link
          key={link.id}
          href={link.href}
          aria-current={link.id === current ? "page" : undefined}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  )
}
