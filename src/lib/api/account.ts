import type { HistoryResponse, MeResponse, UserView } from "@filemora/shared"
import { API_URL, ApiError } from "./client-core"

/**
 * Optional accounts (Phase 5). On only when the API is configured and
 * NEXT_PUBLIC_ACCOUNTS_ENABLED=true; anonymous use never needs one.
 *
 * The session is an HttpOnly cookie set by the API, so scripts can't read it. The page keeps
 * only a "signed in" hint in localStorage, to choose links and skip pointless requests.
 */
export const ACCOUNTS_ENABLED =
  API_URL !== "" && process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED === "true"
export const BILLING_ENABLED =
  ACCOUNTS_ENABLED && process.env.NEXT_PUBLIC_BILLING_ENABLED === "true"

const HINT = "filemora-signed-in"
const listeners = new Set<() => void>()

export function isSignedIn(): boolean {
  try {
    return localStorage.getItem(HINT) === "1"
  } catch {
    return false
  }
}

export function setSignedIn(value: boolean) {
  try {
    if (value) localStorage.setItem(HINT, "1")
    else localStorage.removeItem(HINT)
  } catch {
    // Storage blocked: links fall back to "Sign in", which still works.
  }
  for (const listener of listeners) listener()
}

/** For useSyncExternalStore: follows sign-in in this tab and in others. */
export function subscribeSignedIn(listener: () => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => event.key === HINT && listener()
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", onStorage)
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_URL}/api/v1${path}`, {
      ...init,
      credentials: "include",
      headers: init.body ? { "Content-Type": "application/json" } : undefined,
    })
  } catch {
    throw new ApiError("UNAVAILABLE", "We couldn't reach the server. Check your connection.")
  }
  const body = res.status === 204 ? null : await res.json().catch(() => null)
  if (!res.ok) {
    const error = (body as { error?: { code: string; message: string } } | null)?.error
    if (res.status === 401 && error?.code === "UNAUTHORIZED") setSignedIn(false)
    throw new ApiError(
      error?.code ?? "UNAVAILABLE",
      error?.message ?? "Something went wrong. Try again in a moment.",
    )
  }
  return body as T
}

const post = <T>(path: string, body: unknown = {}) =>
  request<T>(path, { method: "POST", body: JSON.stringify(body) })

export async function register(email: string, password: string) {
  const result = await post<{ user: UserView }>("/auth/register", { email, password })
  setSignedIn(true)
  return result
}

export async function login(email: string, password: string) {
  const result = await post<{ user: UserView }>("/auth/login", { email, password })
  setSignedIn(true)
  return result
}

export async function logout() {
  await post("/auth/logout").catch(() => {})
  setSignedIn(false)
}

export const getMe = () => request<MeResponse>("/me")
export const verifyEmail = (token: string) =>
  post<{ user: UserView }>("/auth/verify-email", { token })
export const resendVerification = () => post("/auth/resend-verification")
export const forgotPassword = (email: string) => post("/auth/forgot-password", { email })
export async function resetPassword(token: string, password: string) {
  await post("/auth/reset-password", { token, password })
  setSignedIn(false)
}
export const changePassword = (currentPassword: string, newPassword: string) =>
  post("/me/password", { currentPassword, newPassword })
export const updatePreferences = (preferences: { keepHistory: boolean }) =>
  request<{ user: UserView }>("/me/preferences", {
    method: "PATCH",
    body: JSON.stringify(preferences),
  })
export async function deleteAccount(password: string) {
  await request("/me", { method: "DELETE", body: JSON.stringify({ password }) })
  setSignedIn(false)
}

export const getHistory = (cursor?: string) =>
  request<HistoryResponse>(`/history?limit=25${cursor ? `&cursor=${cursor}` : ""}`)
export const clearHistory = () =>
  request<{ entries: number; filesDeleted: number }>("/history", { method: "DELETE" })

export const startCheckout = (interval: "month" | "year") =>
  post<{ checkoutUrl: string }>("/billing/checkout", { planCode: "pro", interval })
export const openBillingPortal = () => post<{ url: string }>("/billing/portal")

/** The email-link token, from the URL fragment (never sent to any server by the browser). */
export function tokenFromHash(): string | null {
  const match = window.location.hash.match(/token=([A-Za-z0-9_-]{20,100})/)
  return match?.[1] ?? null
}
