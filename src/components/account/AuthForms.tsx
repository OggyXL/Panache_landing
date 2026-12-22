"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState, type FormEvent } from "react"
import * as account from "@/lib/api/account"
import { ApiError } from "@/lib/api/client-core"
import {
  AccountForm,
  AccountsOnly,
  Field,
  FormMessage,
  SubmitButton,
  messageOf,
  nextPath,
} from "./forms"

function useSubmit() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    setSuccess(null)
    try {
      await work()
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, success, setSuccess, run }
}

const value = (event: FormEvent<HTMLFormElement>, name: string) =>
  String(new FormData(event.currentTarget).get(name) ?? "")

export function LoginForm() {
  const router = useRouter()
  const { busy, error, run } = useSubmit()
  return (
    <AccountsOnly>
      <AccountForm
        className="auth-card"
        onSubmit={(event) => {
          event.preventDefault()
          const email = value(event, "email")
          const password = value(event, "password")
          void run(async () => {
            await account.login(email, password)
            router.push(nextPath())
          })
        }}
      >
        <FormMessage error={error} />
        <Field id="email" label="Email" type="email" autoComplete="email" required />
        <Field
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          required
        />
        <SubmitButton busy={busy} className="button-primary">
          {busy ? "Signing in…" : "Sign in"}
        </SubmitButton>
        <p className="auth-links">
          <Link href="/forgot-password">Forgot your password?</Link>
          <span>
            New here? <Link href="/register">Create an account</Link>
          </span>
        </p>
      </AccountForm>
    </AccountsOnly>
  )
}

export function RegisterForm() {
  const router = useRouter()
  const { busy, error, run } = useSubmit()
  return (
    <AccountsOnly>
      <AccountForm
        className="auth-card"
        onSubmit={(event) => {
          event.preventDefault()
          const email = value(event, "email")
          const password = value(event, "password")
          void run(async () => {
            await account.register(email, password)
            router.push(nextPath("/dashboard?welcome=1"))
          })
        }}
      >
        <FormMessage error={error} />
        <Field id="email" label="Email" type="email" autoComplete="email" required />
        <Field
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={200}
          required
          hint="At least 10 characters. A few unrelated words make a strong, memorable password."
        />
        <SubmitButton busy={busy} className="button-primary">
          {busy ? "Creating account…" : "Create account"}
        </SubmitButton>
        <p className="option-hint">
          By creating an account you agree to the <Link href="/terms">terms</Link>. See how we
          handle your data in the <Link href="/privacy">privacy policy</Link>.
        </p>
        <p className="auth-links">
          <span>
            Already have an account? <Link href="/login">Sign in</Link>
          </span>
        </p>
      </AccountForm>
    </AccountsOnly>
  )
}

export function ForgotPasswordForm() {
  const { busy, error, success, setSuccess, run } = useSubmit()
  return (
    <AccountsOnly>
      <AccountForm
        className="auth-card"
        onSubmit={(event) => {
          event.preventDefault()
          const email = value(event, "email")
          void run(async () => {
            await account.forgotPassword(email)
            setSuccess(
              "If there's an account for that email, we've sent it a link to reset the password. The link expires in 1 hour.",
            )
          })
        }}
      >
        <FormMessage error={error} success={success} />
        <Field id="email" label="Email" type="email" autoComplete="email" required />
        <SubmitButton busy={busy} className="button-primary">
          {busy ? "Sending…" : "Send reset link"}
        </SubmitButton>
        <p className="auth-links">
          <Link href="/login">Back to sign in</Link>
        </p>
      </AccountForm>
    </AccountsOnly>
  )
}

export function ResetPasswordForm() {
  const { busy, error, success, setSuccess, run } = useSubmit()
  return (
    <AccountsOnly>
      <AccountForm
        className="auth-card"
        onSubmit={(event) => {
          event.preventDefault()
          const password = value(event, "password")
          void run(async () => {
            const token = account.tokenFromHash()
            if (!token)
              throw new ApiError(
                "INVALID_TOKEN",
                "This link is incomplete. Open it from the email again.",
              )
            await account.resetPassword(token, password)
            history.replaceState(null, "", window.location.pathname)
            setSuccess("Your password has been changed, and every device was signed out.")
          })
        }}
      >
        <FormMessage error={error} success={success} />
        {success ? (
          <Link href="/login" className="button-primary">
            Sign in
          </Link>
        ) : (
          <>
            <Field
              id="password"
              label="New password"
              type="password"
              autoComplete="new-password"
              minLength={10}
              maxLength={200}
              required
              hint="At least 10 characters."
            />
            <SubmitButton busy={busy} className="button-primary">
              {busy ? "Saving…" : "Set new password"}
            </SubmitButton>
          </>
        )}
      </AccountForm>
    </AccountsOnly>
  )
}

export function VerifyEmail() {
  const [state, setState] = useState<"working" | "done" | "failed">("working")
  const [message, setMessage] = useState<string | null>(null)
  useEffect(() => {
    if (!account.ACCOUNTS_ENABLED) return
    const token = account.tokenFromHash()
    // Remove the token from the address bar and history straight away.
    history.replaceState(null, "", window.location.pathname)
    const result = token
      ? account.verifyEmail(token)
      : Promise.reject(
          new ApiError("INVALID_TOKEN", "This link is incomplete. Open it from the email again."),
        )
    result.then(
      () => setState("done"),
      (error: unknown) => {
        setMessage(messageOf(error))
        setState("failed")
      },
    )
  }, [])
  return (
    <AccountsOnly>
      <div className="auth-card">
        {state === "working" && <p role="status">Confirming your email address…</p>}
        {state === "done" && (
          <>
            <FormMessage success="Your email address is confirmed. Thanks!" />
            <Link href="/dashboard" className="button-primary">
              Go to your account
            </Link>
          </>
        )}
        {state === "failed" && (
          <>
            <FormMessage error={message} />
            <p>
              Signed in? Send a new link from <Link href="/dashboard">your account</Link>.
            </p>
          </>
        )}
      </div>
    </AccountsOnly>
  )
}
