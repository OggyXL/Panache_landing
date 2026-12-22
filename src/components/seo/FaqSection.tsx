import type { ToolContent } from "@/tools/types"

/**
 * Visible FAQ for a tool page. No FAQPage structured data: Google limits that rich result,
 * and the blueprint (docs/file-platform/07-seo.md) asks us to avoid FAQ schema spam.
 */
export function FaqSection({ faq }: { faq: ToolContent["faq"] }) {
  if (faq.length === 0) return null
  return (
    <section className="page-section" aria-labelledby="faq-heading">
      <h2 id="faq-heading">Questions</h2>
      <div className="faq-list">
        {faq.map((item) => (
          <details key={item.question}>
            <summary>{item.question}</summary>
            <p>{item.answer}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
