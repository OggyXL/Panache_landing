import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { JsonLd } from "@/components/seo/JsonLd"
import { breadcrumbJsonLd, type Crumb } from "@/lib/seo/json-ld"

/** Visible breadcrumb trail plus matching BreadcrumbList JSON-LD. The last crumb is the current page. */
export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  const trail = [{ name: "Home", path: "/" }, ...crumbs]
  return (
    <>
      <nav aria-label="Breadcrumb" className="breadcrumbs">
        <ol>
          {trail.map((crumb, i) => {
            const last = i === trail.length - 1
            return (
              <li key={crumb.path}>
                {last ? (
                  <span aria-current="page">{crumb.name}</span>
                ) : (
                  <>
                    <Link href={crumb.path}>{crumb.name}</Link>
                    <ChevronRight size={14} aria-hidden="true" />
                  </>
                )}
              </li>
            )
          })}
        </ol>
      </nav>
      <JsonLd data={breadcrumbJsonLd(trail)} />
    </>
  )
}
