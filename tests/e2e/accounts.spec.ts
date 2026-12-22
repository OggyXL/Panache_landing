import { writeFile } from "node:fs/promises"
import { PDFDocument } from "pdf-lib"
import { expect, test, type Page } from "@playwright/test"

const API = "http://localhost:8090/api/v1"
const PASSWORD = "correct horse battery"

/**
 * The form whose submit button is visible. Next keeps earlier pages in the DOM (hidden), so a
 * bare getByLabel("Email") could find the previous page's input; role queries skip hidden ones.
 */
const form = (page: Page, submit: string) =>
  page.locator("form").filter({ has: page.getByRole("button", { name: submit }) })

/** A unique address per test run, so reruns against a reused API don't collide. */
const newEmail = (label: string) =>
  `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`

/** The link from the latest email to `to`, read from the development API's log mailer. */
async function emailLink(page: Page, to: string, subject: RegExp) {
  for (let i = 0; i < 20; i++) {
    const res = await page.request.get(`${API}/dev/emails?to=${encodeURIComponent(to)}`)
    const { emails } = (await res.json()) as { emails: { subject: string; text: string }[] }
    const email = emails.findLast((e) => subject.test(e.subject))
    const link = email?.text.match(/http\S+#token=\S+/)?.[0]
    if (link) return link
    await page.waitForTimeout(250)
  }
  throw new Error(`No email to ${to} matching ${subject}`)
}

async function register(page: Page, email: string) {
  await page.goto("/register")
  await form(page, "Create account").getByLabel("Email").fill(email)
  await form(page, "Create account").getByLabel("Password").fill(PASSWORD)
  await page.getByRole("button", { name: "Create account" }).click()
  await expect(page).toHaveURL(/\/dashboard/)
  await expect(page.getByRole("heading", { name: "Your plan: Free account" })).toBeVisible()
}

test.describe("accounts", () => {
  test("register, confirm email, sign out and back in, reset password, delete", async ({
    page,
  }) => {
    const email = newEmail("ada")
    await register(page, email)
    await expect(page.getByText("Confirm your email address.")).toBeVisible()
    await expect(page.locator(".site-header").getByRole("link", { name: "Account" })).toBeVisible()

    // Confirm the address from the emailed link; the token leaves the address bar at once.
    await page.goto(await emailLink(page, email, /Confirm/))
    await expect(page.getByText("Your email address is confirmed.")).toBeVisible()
    expect(page.url()).not.toContain("token")
    await page.getByRole("link", { name: "Go to your account" }).click()
    await expect(page.getByText("Confirm your email address.")).toHaveCount(0)

    // Sign out from Settings.
    await page
      .getByRole("navigation", { name: "Account" })
      .getByRole("link", { name: "Settings" })
      .click()
    await page.getByRole("button", { name: "Sign out" }).click()
    await expect(page.locator(".site-header").getByRole("link", { name: "Sign in" })).toBeVisible()

    // A wrong password gets one generic, announced error.
    await page.goto("/login")
    await form(page, "Sign in").getByLabel("Email").fill(email)
    await form(page, "Sign in").getByLabel("Password").fill("not the password")
    await page.getByRole("button", { name: "Sign in" }).click()
    await expect(page.locator(".form-message-error")).toContainText("don't match an account")

    // Forgot password: the link sets a new one.
    await page.getByRole("link", { name: "Forgot your password?" }).click()
    await form(page, "Send reset link").getByLabel("Email").fill(email)
    await page.getByRole("button", { name: "Send reset link" }).click()
    await expect(page.locator(".form-message-success")).toContainText(
      "If there's an account for that email",
    )
    await page.goto(await emailLink(page, email, /Reset/))
    await form(page, "Set new password").getByLabel("New password").fill("a brand new passphrase")
    await page.getByRole("button", { name: "Set new password" }).click()
    await expect(page.locator(".form-message-success")).toContainText(
      "Your password has been changed",
    )

    await page.goto("/login?next=%2Fsettings")
    await form(page, "Sign in").getByLabel("Email").fill(email)
    await form(page, "Sign in").getByLabel("Password").fill("a brand new passphrase")
    await page.getByRole("button", { name: "Sign in" }).click()
    await expect(page).toHaveURL(/\/settings$/)

    // Delete the account; signing in no longer works.
    await page.getByRole("button", { name: "Delete account…" }).click()
    await form(page, "Delete my account")
      .getByLabel("Enter your password to confirm")
      .fill("a brand new passphrase")
    await page.getByRole("button", { name: "Delete my account" }).click()
    await expect(page).toHaveURL(/\/\?account=deleted$/)
    const login = await page.request.post(`${API}/auth/login`, {
      headers: { origin: "http://localhost:3100" },
      data: { email, password: "a brand new passphrase" },
    })
    expect(login.status()).toBe(401)
  })

  test("account pages ask to sign in, and are kept out of search", async ({ page }) => {
    for (const path of ["/dashboard", "/history", "/settings"]) {
      await page.goto(path)
      await expect(page.getByRole("heading", { name: "Sign in to continue" })).toBeVisible()
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/)
    }
    await page.getByRole("link", { name: "Sign in", exact: true }).last().click()
    await expect(page).toHaveURL(/\/login\?next=%2Fsettings$/)
  })

  test("pricing shows the plans and says honestly when paid plans aren't on sale", async ({
    page,
  }) => {
    await page.goto("/pricing")
    await expect(page.getByRole("heading", { level: 1, name: "Pricing" })).toBeVisible()
    for (const plan of ["No account", "Free account", "Pro"]) {
      await expect(page.getByRole("heading", { level: 2, name: plan })).toBeVisible()
    }
    await expect(page.locator(".plan-card-featured")).toContainText("Coming soon.")
    await expect(page.getByRole("link", { name: "Create a free account" })).toBeVisible()
  })

  test("large files processed while signed in appear in history, without names", async ({
    page,
  }, testInfo) => {
    test.setTimeout(180_000)
    await register(page, newEmail("history"))

    const doc = await PDFDocument.create()
    doc.addPage([300, 300])
    doc.context.register(doc.context.stream(new Uint8Array(101 * 1024 * 1024)))
    const file = testInfo.outputPath("secret-plans.pdf")
    await writeFile(file, Buffer.from(await doc.save({ useObjectStreams: false })))

    await page.goto("/tools/pdf/rotate-pdf")
    await expect(page.getByTestId("dropzone")).toHaveAttribute("data-ready", "true")
    await page.getByTestId("file-input").setInputFiles(file)
    const panel = page.locator(".server-processing")
    await panel.getByLabel("Upload and process on your servers").check()
    await panel.getByRole("button", { name: "Rotate PDF" }).click()
    await expect(panel.getByRole("button", { name: /Download/ })).toBeVisible({ timeout: 120_000 })

    await page.goto("/history")
    const row = page.locator(".history-table tbody tr").first()
    await expect(row).toContainText("Rotate PDF")
    await expect(row).toContainText("Done")
    await expect(page.locator(".history-table")).not.toContainText("secret-plans")

    // Usage counted against the account.
    await page.goto("/dashboard")
    await expect(page.locator(".usage-meter").first()).toContainText("1 of 100")

    // Clearing history also deletes the stored files.
    await page.goto("/history")
    await page.getByRole("button", { name: "Clear history" }).click()
    await page.getByRole("button", { name: "Yes, clear history" }).click()
    await expect(page.locator(".form-message-success")).toContainText(
      "History cleared, and 2 stored files deleted",
    )
  })
})
