import type { Metadata } from "next"
import Link from "next/link"
import { ProsePage } from "@/components/layout/ProsePage"
import { buildMetadata } from "@/lib/seo/metadata"

export const metadata: Metadata = buildMetadata({
  title: "Help: using Filemora",
  description:
    "How to use Filemora, what to do when a file is rejected, and answers to common questions about privacy and file limits.",
  path: "/help",
})

export default function HelpPage() {
  return (
    <ProsePage
      title="Help"
      path="/help"
      intro="How the tools work, and what to try when something doesn’t go as expected."
    >
      <h2>Using a tool</h2>
      <ol>
        <li>
          Find the tool you need on the <Link href="/tools">All tools</Link> page.
        </li>
        <li>Drop your files onto the page, or press “Choose files” to pick them.</li>
        <li>Set any options, run the tool, and download the result.</li>
      </ol>
      <p>
        Everything works with a keyboard: press Tab to reach the “Choose files” button and Enter to
        open the file picker.
      </p>

      <h2>Why was my file rejected?</h2>
      <ul>
        <li>
          <strong>It’s too large.</strong> Each tool page lists its size, file count and page
          limits. Tools that run in your browser keep limits that a typical phone can handle.
        </li>
        <li>
          <strong>It isn’t the format the tool expects.</strong> We check what a file really is from
          its contents, not only its name, so a renamed file is caught.
        </li>
        <li>
          <strong>It’s empty or damaged.</strong> Try opening it in another app to check.
        </li>
      </ul>

      <h2>Are my files private?</h2>
      <p>
        Tools marked “Processed in your browser” never upload your files. See the{" "}
        <Link href="/privacy">privacy policy</Link> for details.
      </p>

      <h2>Why does a tool say “Coming soon”?</h2>
      <p>
        We list tools we’re building so you know what’s on the way. They become available one at a
        time, once each has been tested.
      </p>
    </ProsePage>
  )
}
