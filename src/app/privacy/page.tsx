import type { Metadata } from "next"
import Link from "next/link"
import { ProsePage } from "@/components/layout/ProsePage"
import { buildMetadata } from "@/lib/seo/metadata"

const ANALYTICS_SERVICES: Record<string, string> = {
  plausible: "Plausible Analytics",
  umami: "Umami",
}
/** What this deployment actually does, so the policy never describes features that are off. */
const SERVER_PROCESSING = Boolean(process.env.NEXT_PUBLIC_API_URL)
const ACCOUNTS = SERVER_PROCESSING && process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED === "true"
const BILLING = ACCOUNTS && process.env.NEXT_PUBLIC_BILLING_ENABLED === "true"

const ANALYTICS_SERVICE = process.env.NEXT_PUBLIC_ANALYTICS_SRC
  ? ANALYTICS_SERVICES[process.env.NEXT_PUBLIC_ANALYTICS_PROVIDER ?? ""]
  : undefined

export const metadata: Metadata = buildMetadata({
  title: "Privacy policy",
  description:
    "How Filemora handles your files and data: browser tools process files on your device and never upload them.",
  path: "/privacy",
})

export default function PrivacyPage() {
  return (
    <ProsePage
      title="Privacy policy"
      path="/privacy"
      intro="Your files are personal. This page explains what happens to them and to any other data when you use Filemora."
      updated="Last updated 22 December 2026"
    >
      <h2>Your files</h2>
      <p>
        Tools marked <strong>“Processed in your browser”</strong> work entirely on your device. The
        files you add are read by your browser, processed there, and saved back to your device. They
        are never uploaded to us or to anyone else, and we can’t see them.
      </p>
      {SERVER_PROCESSING ? (
        <>
          <h3>Files processed on our servers</h3>
          <p>
            When a file is too large for your browser, or a tool needs a server (such as converting
            Word documents), the page says so and asks before anything is uploaded. Those files are:
          </p>
          <ul>
            <li>sent over an encrypted connection and stored privately, never publicly;</li>
            <li>
              checked for malware and processed in an isolated worker with no internet access;
            </li>
            <li>
              deleted automatically 24 hours after processing (1 hour if it failed), or straight
              away when you press “Delete from our servers now”;
            </li>
            <li>
              never looked at by people, used to train anything, or shared, except as needed to run
              the service (our hosting and storage providers).
            </li>
          </ul>
          <p>
            We keep a short technical record of each job (the tool, its outcome, file sizes and
            timings) without file names or contents, to run and protect the service.
          </p>
        </>
      ) : (
        <p>
          Some tools planned for later need a server, for example to convert Word documents. Each of
          those tools will say so on its page before you add a file, and this policy will be updated
          to explain how long files are kept and how they are deleted before any such tool opens.
        </p>
      )}

      {ACCOUNTS ? (
        <>
          <h2>Accounts (optional)</h2>
          <p>
            You don’t need an account to use Filemora. If you create one, we store your email
            address, a securely hashed password (never the password itself), your settings and,
            unless you turn it off, a processing history: the tool, outcome, sizes and time of
            large-file jobs, never file names or contents. History is kept for 30 days on a free
            account and a year on Pro.
          </p>
          <p>
            Signing in sets one cookie that keeps you signed in. It is used for nothing else. The
            site doesn’t set advertising or tracking cookies.
          </p>
          <p>
            We email you only about your account: confirming your address, resetting your password,
            and telling you when your password changes or your account is deleted.
          </p>
          <p>
            You can clear your history, or delete your account, at any time in Settings. Deleting
            your account removes your files, history, settings and sign-ins straight away
            {BILLING ? ", and cancels a paid plan" : ""}.
          </p>
          {BILLING && (
            <>
              <h2>Payments</h2>
              <p>
                Payments are handled by Stripe, which processes your card details under its own
                privacy policy; we never see or store card numbers. We keep a record of each payment
                (amount, currency, date and plan) as accounting law requires, even after an account
                is deleted.
              </p>
            </>
          )}
        </>
      ) : (
        <>
          <h2>No account, no tracking cookies</h2>
          <p>
            You don’t need an account to use Filemora. The site doesn’t set advertising or tracking
            cookies.
          </p>
        </>
      )}

      <h2>Analytics</h2>
      {ANALYTICS_SERVICE ? (
        <>
          <p>
            We use {ANALYTICS_SERVICE}, a privacy-friendly analytics service that sets no cookies
            and doesn’t identify you. It counts page visits and, for each tool, how often it is
            opened and whether it succeeded or failed.
          </p>
          <p>
            Events contain only the tool’s name, a rough number of files (such as “2–5”) and a short
            error type (such as “file too large”). File names, file contents, sizes and error
            messages are never sent.
          </p>
        </>
      ) : (
        <p>
          The site doesn’t run analytics today. If we add them, we will use a privacy-friendly,
          cookie-free service that counts page visits and tool use in aggregate. File names and file
          contents are never sent to it. This page will name the service before it goes live.
        </p>
      )}

      <h2>Error reports</h2>
      <p>
        If something breaks in your browser, the page sends us a short technical error report so we
        can fix it. Before it is sent, file names, web addresses of your files and e-mail addresses
        are removed from it. It includes the page address (without any query) and your browser type,
        and is stored in our server logs.
      </p>

      <h2>Server logs</h2>
      <p>
        Like any website, our hosting provider records basic technical information when pages load,
        such as IP address, browser type and the page requested. It is used to keep the site secure
        and working, and is kept only for a limited time.
      </p>

      <h2>Changes and questions</h2>
      <p>
        We’ll update this page when anything here changes, and the date at the top shows when it
        last did. For anything else, see <Link href="/help">Help</Link>.
      </p>
    </ProsePage>
  )
}
