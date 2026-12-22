import { NextResponse, type NextRequest } from "next/server"
import { getCategory } from "@/tools/categories"
import { getTool } from "@/tools/registry"

/**
 * Real 404s for unknown /tools URLs.
 *
 * With Cache Components, a page that calls notFound() at request time has already started
 * streaming with a 200 status (a "soft 404"), and a proxy rewrite still serves the matched
 * route's prerendered shell, which is blank without JavaScript. So unknown slugs are
 * answered here, before rendering, with a small self-contained page and a 404 status.
 */
export function proxy(request: NextRequest) {
  const segments = request.nextUrl.pathname.split("/")
  // Social share images (opengraph-image, twitter-image) sit under known category and tool pages.
  if (/^(opengraph|twitter)-image/.test(segments.at(-1) ?? "")) segments.pop()
  const [, , categorySlug, toolSlug, ...rest] = segments
  const known =
    rest.length === 0 &&
    (toolSlug === undefined
      ? getCategory(categorySlug) !== undefined
      : getTool(categorySlug, toolSlug) !== undefined)

  if (known) return NextResponse.next()
  return new NextResponse(NOT_FOUND_HTML, {
    status: 404,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
      "X-Robots-Tag": "noindex",
    },
  })
}

export const config = {
  matcher: ["/tools/:category/:path*"],
}

const NOT_FOUND_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Page not found | Filemora</title>
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<style>
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #19244a; background: #fff; }
  main { max-width: 560px; margin: 0 auto; padding: 96px 24px; text-align: center; }
  h1 { margin: 0; font-size: 40px; letter-spacing: -0.04em; }
  p { color: #535d77; font-size: 17px; line-height: 1.65; }
  a { display: inline-block; margin: 8px 6px 0; padding: 13px 19px; border-radius: 11px; font-weight: 700; font-size: 14px; text-decoration: none; }
  .primary { background: #5b52df; color: #fff; }
  .secondary { border: 1px solid #dcdcea; color: #353a68; }
  a:focus-visible { outline: 3px solid #5b52df; outline-offset: 2px; }
</style>
</head>
<body>
<main>
  <h1>Page not found</h1>
  <p>We don’t have a tool at this address. It may have moved, or the link may be mistyped.</p>
  <a class="primary" href="/tools">Browse all tools</a>
  <a class="secondary" href="/">Go to the homepage</a>
</main>
</body>
</html>`
