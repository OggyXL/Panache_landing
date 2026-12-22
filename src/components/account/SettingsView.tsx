"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import type { MeResponse } from "@filemora/shared"
import * as account from "@/lib/api/account"
import { AccountGate, AccountNav } from "./AccountGate"
import { AccountForm, Field, FormMessage, SubmitButton, messageOf } from "./forms"

function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const run = async (work: () => Promise<string | void>) => {
    setBusy(true)
    setError(null)
    setSuccess(null)
    try {
      const message = await work()
      if (message) setSuccess(message)
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, success, run }
}

const field = (event: FormEvent<HTMLFormElement>, name: string) =>
  String(new FormData(event.currentTarget).get(name) ?? "")

function Preferences({ me, reload }: { me: MeResponse; reload: () => Promise<void> }) {
  const { busy, error, success, run } = useAction()
  const keep = me.user.preferences.keepHistory
  return (
    <section className="account-card" aria-labelledby="prefs-heading">
      <h2 id="prefs-heading">Privacy</h2>
      <FormMessage error={error} success={success} />
      <div className="option option-checkbox">
        <label>
          <input
            type="checkbox"
            checked={keep}
            disabled={busy}
            onChange={(event) => {
              const next = event.target.checked
              void run(async () => {
                await account.updatePreferences({ keepHistory: next })
                await reload()
                return next
                  ? "History is on."
                  : "History is off, and what was kept has been deleted."
              })
            }}
          />
          Keep a processing history
        </label>
        <p className="option-hint">
          Tool, outcome, sizes and time of large-file jobs, never file names or contents. Turning it
          off deletes what was kept.
        </p>
      </div>
    </section>
  )
}

function ChangePassword() {
  const { busy, error, success, run } = useAction()
  return (
    <section className="account-card" aria-labelledby="password-heading">
      <h2 id="password-heading">Password</h2>
      <AccountForm
        className="account-form"
        onSubmit={(event) => {
          event.preventDefault()
          const form = event.currentTarget
          const current = field(event, "current-password")
          const next = field(event, "new-password")
          void run(async () => {
            await account.changePassword(current, next)
            form.reset()
            return "Password changed. Other devices were signed out."
          })
        }}
      >
        <FormMessage error={error} success={success} />
        <Field
          id="current-password"
          label="Current password"
          type="password"
          autoComplete="current-password"
          required
        />
        <Field
          id="new-password"
          label="New password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={200}
          required
          hint="At least 10 characters."
        />
        <SubmitButton busy={busy} className="button-secondary">
          Change password
        </SubmitButton>
      </AccountForm>
    </section>
  )
}

function Billing({ me }: { me: MeResponse }) {
  const { busy, error, run } = useAction()
  if (!account.BILLING_ENABLED) return null
  return (
    <section className="account-card" aria-labelledby="billing-heading">
      <h2 id="billing-heading">Plan and billing</h2>
      <FormMessage error={error} />
      {me.user.billing.manageable ? (
        <>
          <p>Change your card, see invoices or cancel on our payment provider’s secure page.</p>
          <button
            type="button"
            className="button-secondary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                window.location.assign((await account.openBillingPortal()).url)
              })
            }
          >
            Manage billing
          </button>
        </>
      ) : (
        <p>
          You’re on the free plan. <Link href="/pricing">Compare plans</Link>.
        </p>
      )}
    </section>
  )
}

function DeleteAccount() {
  const router = useRouter()
  const { busy, error, run } = useAction()
  const [open, setOpen] = useState(false)
  return (
    <section className="account-card account-danger" aria-labelledby="delete-heading">
      <h2 id="delete-heading">Delete account</h2>
      <p>
        Deletes your account, your processing history, your settings and every file still stored for
        you, and cancels any paid plan straight away. This can’t be undone.
      </p>
      {open ? (
        <AccountForm
          className="account-form"
          onSubmit={(event) => {
            event.preventDefault()
            const password = field(event, "delete-password")
            void run(async () => {
              await account.deleteAccount(password)
              router.push("/?account=deleted")
            })
          }}
        >
          <FormMessage error={error} />
          <Field
            id="delete-password"
            label="Enter your password to confirm"
            type="password"
            autoComplete="current-password"
            required
          />
          <div className="account-actions">
            <SubmitButton busy={busy} className="button-danger">
              {busy ? "Deleting…" : "Delete my account"}
            </SubmitButton>
            <button type="button" className="button-secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </AccountForm>
      ) : (
        <button type="button" className="button-danger" onClick={() => setOpen(true)}>
          Delete account…
        </button>
      )}
    </section>
  )
}

function SignOut() {
  const router = useRouter()
  return (
    <button
      type="button"
      className="button-secondary"
      onClick={() => void account.logout().then(() => router.push("/"))}
    >
      Sign out
    </button>
  )
}

export function SettingsView() {
  return (
    <AccountGate path="/settings">
      {(me, reload) => (
        <div className="account-page">
          <AccountNav current="settings" />
          <section className="account-card" aria-labelledby="account-heading">
            <h2 id="account-heading">Account</h2>
            <p>
              {me.user.email}{" "}
              <span className="account-muted">
                ({me.user.emailVerified ? "confirmed" : "not confirmed yet"})
              </span>
            </p>
            <SignOut />
          </section>
          <Preferences me={me} reload={reload} />
          <ChangePassword />
          <Billing me={me} />
          <DeleteAccount />
        </div>
      )}
    </AccountGate>
  )
}
