"use client"

import {
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
  type FormHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from "react"
import Link from "next/link"
import { AlertCircle, CheckCircle2 } from "lucide-react"
import { ACCOUNTS_ENABLED } from "@/lib/api/account"
import { ApiError } from "@/lib/api/client-core"

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  /** The form field name. */
  id: string
  label: string
  hint?: ReactNode
}

/**
 * A labelled input with an optional hint, wired up for screen readers. The element ID is
 * unique per instance: Next keeps previous pages in the DOM (hidden), so a fixed ID like
 * "email" would repeat and point the label at the wrong input.
 */
export function Field({ id: name, label, hint, ...input }: FieldProps) {
  const id = `${name}-${useId()}`
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} name={name} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && (
        <p id={`${id}-hint`} className="option-hint">
          {hint}
        </p>
      )}
    </div>
  )
}

/** An error or success message that is announced and takes focus when it appears. */
export function FormMessage({
  error,
  success,
}: {
  error?: string | null
  success?: string | null
}) {
  const ref = useRef<HTMLDivElement>(null)
  const text = error ?? success
  useEffect(() => {
    if (text) ref.current?.focus()
  }, [text])
  if (!text) return null
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role={error ? "alert" : "status"}
      className={error ? "form-message form-message-error" : "form-message form-message-success"}
    >
      {error ? (
        <AlertCircle size={18} aria-hidden="true" />
      ) : (
        <CheckCircle2 size={18} aria-hidden="true" />
      )}
      <p>{text}</p>
    </div>
  )
}

export const messageOf = (error: unknown) =>
  error instanceof ApiError ? error.message : "Something went wrong. Try again in a moment."

export function AccountsUnavailable() {
  return (
    <div className="auth-card">
      <h2>Accounts aren’t available yet</h2>
      <p>
        You don’t need one: every tool works without an account.{" "}
        <Link href="/tools">Browse the tools</Link>.
      </p>
    </div>
  )
}

/** Renders children only when accounts are on. */
export function AccountsOnly({ children }: { children: ReactNode }) {
  return ACCOUNTS_ENABLED ? <>{children}</> : <AccountsUnavailable />
}

/** An internal path to go to after signing in, from ?next=. Never another site. */
export function nextPath(fallback = "/dashboard") {
  const next = new URLSearchParams(window.location.search).get("next")
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")
    ? next
    : fallback
}

const noop = () => () => {}
/** False in the server HTML and until hydration; true once handlers are attached. */
export function useHydrated() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  )
}

/**
 * A form that can't be submitted before the page is interactive. A native submit before
 * hydration would send a GET and put the password in the address bar and server logs, so
 * the submit button stays disabled until then (which also blocks pressing Enter), and the
 * method is POST as a backstop.
 */
export function AccountForm({
  children,
  ...form
}: FormHTMLAttributes<HTMLFormElement> & { children: ReactNode }) {
  const hydrated = useHydrated()
  return (
    <form method="post" data-ready={hydrated ? "true" : "false"} {...form}>
      {children}
    </form>
  )
}

export function SubmitButton({
  busy,
  className = "button-primary",
  children,
}: {
  busy?: boolean
  className?: string
  children: ReactNode
}) {
  const hydrated = useHydrated()
  return (
    <button type="submit" className={className} disabled={!hydrated || busy}>
      {children}
    </button>
  )
}
