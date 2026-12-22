import type { Metadata } from "next"
import Link from "next/link"
import { ProsePage } from "@/components/layout/ProsePage"
import { buildMetadata } from "@/lib/seo/metadata"

export const metadata: Metadata = buildMetadata({
  title: "About Filemora",
  description:
    "Filemora offers simple, private tools for everyday file jobs: PDFs, images and data, processed in your browser wherever possible.",
  path: "/about",
})

export default function AboutPage() {
  return (
    <ProsePage
      title="About Filemora"
      path="/about"
      intro="Simple tools for the small file jobs that shouldn’t take up your whole day."
    >
      <h2>What we’re building</h2>
      <p>
        Filemora brings everyday file tasks into one calm, clear place: merging and splitting PDFs,
        converting and resizing images, and tidying data files such as JSON, YAML and CSV.
      </p>

      <h2>Private by design</h2>
      <p>
        Wherever a job can be done in your browser, it is, so your files never leave your device.
        Read more in the <Link href="/privacy">privacy policy</Link>.
      </p>

      <h2>Honest about limits</h2>
      <p>
        Every tool page says what it accepts, how large a file it can handle, and what may not carry
        over in a conversion. We’d rather tell you up front than surprise you later.
      </p>
    </ProsePage>
  )
}
