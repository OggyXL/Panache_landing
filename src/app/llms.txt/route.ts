import { SITE_DESCRIPTION, SITE_NAME } from "@/config/site"
import { absoluteUrl } from "@/lib/seo/json-ld"
import { categoryPath, getCategoryById } from "@/tools/categories"
import { CATEGORIES, isCategoryLive, liveTools, toolPath } from "@/tools/registry"

/** A plain-text map of the site for AI assistants and answer engines (llmstxt.org). */
export function GET() {
  const tools = liveTools()
  const lines = [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    "Browser tools process files on the visitor's device; files are not uploaded. No account is needed.",
    "",
    "## Tools",
    "",
    ...tools.map(
      (tool) =>
        `- [${tool.name}](${absoluteUrl(toolPath(tool))}) (${getCategoryById(tool.category).name}): ${tool.description}`,
    ),
    "",
    "## Categories",
    "",
    ...CATEGORIES.filter(isCategoryLive).map(
      (category) =>
        `- [${category.name}](${absoluteUrl(categoryPath(category))}): ${category.description}`,
    ),
    "",
    "## About",
    "",
    `- [All tools](${absoluteUrl("/tools")})`,
    `- [Help](${absoluteUrl("/help")})`,
    `- [Privacy policy](${absoluteUrl("/privacy")})`,
    `- [About ${SITE_NAME}](${absoluteUrl("/about")})`,
    "",
  ]
  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  })
}
