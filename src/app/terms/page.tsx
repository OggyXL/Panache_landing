import type { Metadata } from "next"
import Link from "next/link"
import { ProsePage } from "@/components/layout/ProsePage"
import { buildMetadata } from "@/lib/seo/metadata"

export const metadata: Metadata = buildMetadata({
  title: "Terms of use",
  description:
    "The terms for using Filemora: free tools for your own files, offered as they are, with your responsibility for what you process.",
  path: "/terms",
})

export default function TermsPage() {
  return (
    <ProsePage
      title="Terms of use"
      path="/terms"
      intro="By using Filemora you agree to these terms. They are short, and written to be read."
      updated="Last updated 22 December 2026"
    >
      <h2>Using the tools</h2>
      <p>
        Filemora is free to use. Only process files you own or have the right to work with, and
        don’t use the tools for anything unlawful.
      </p>

      <h2>Keep your originals</h2>
      <p>
        The tools create new files and never change the ones you add. Still, keep a copy of anything
        important: conversions can lose formatting, and a damaged or unusual file may not convert
        correctly. Each tool page lists what it handles and its known limits.
      </p>

      <h2>No warranty</h2>
      <p>
        The tools are offered as they are, without any warranty. We work to make them reliable, but
        we can’t promise that every file will convert perfectly or that the site will always be
        available. To the extent the law allows, we aren’t liable for losses that come from using
        them.
      </p>

      <h2>Privacy</h2>
      <p>
        How we handle your files and data is described in the{" "}
        <Link href="/privacy">privacy policy</Link>.
      </p>

      <h2>Changes</h2>
      <p>
        We may update these terms. The date at the top shows when they last changed, and using the
        site after a change means you accept the new version.
      </p>
    </ProsePage>
  )
}
