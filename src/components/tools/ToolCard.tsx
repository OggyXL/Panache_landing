import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { isLive, toolPath } from "@/tools/registry"
import { formatLabels } from "@/tools/formats"
import type { ToolDef } from "@/tools/types"

/** A live tool is a link; a planned one is shown as "Coming soon" and is not linked. */
export function ToolCard({ tool, headingLevel = 3 }: { tool: ToolDef; headingLevel?: 2 | 3 }) {
  const Heading = `h${headingLevel}` as const
  const body = (
    <>
      <Heading className="tool-card-name">
        {tool.name}
        {isLive(tool) && <ArrowUpRight size={16} aria-hidden="true" />}
      </Heading>
      <p className="tool-card-detail">{tool.tagline}</p>
      <p className="tool-card-meta">
        {formatLabels(tool.inputs)} → {formatLabels(tool.outputs)}
        {!isLive(tool) && <span className="badge">Coming soon</span>}
      </p>
    </>
  )
  return isLive(tool) ? (
    <Link href={toolPath(tool)} className="tool-card">
      {body}
    </Link>
  ) : (
    <div className="tool-card tool-card-planned">{body}</div>
  )
}

export function ToolGrid({ tools, headingLevel }: { tools: ToolDef[]; headingLevel?: 2 | 3 }) {
  return (
    <ul className="tool-grid">
      {tools.map((tool) => (
        <li key={tool.id}>
          <ToolCard tool={tool} headingLevel={headingLevel} />
        </li>
      ))}
    </ul>
  )
}
