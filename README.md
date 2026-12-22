# Filemora

Online tools for everyday file work: convert, merge, split and tidy PDFs, images and data files. The first release processes files in the browser, so they never leave the visitor's device.

Audio and video are out of scope. See [PROJECT_FLOW.md](PROJECT_FLOW.md) for the full scope, the phase plan and the developer workflow.

## Stack

Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, shadcn/ui, Vitest, Playwright with axe-core, pnpm.

> Next.js 16 has breaking changes. Read the matching guide in `node_modules/next/dist/docs/` before writing Next.js code (see [AGENTS.md](AGENTS.md)).

## Getting started

Requires Node 22 or later and pnpm (the version is pinned in `package.json`).

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

The site runs at http://localhost:3000.

## Scripts

| Command                | What it does                                                               |
| ---------------------- | -------------------------------------------------------------------------- |
| `pnpm dev`             | Start the dev server                                                       |
| `pnpm build`           | Production build                                                           |
| `pnpm start`           | Serve the production build                                                 |
| `pnpm lint`            | ESLint                                                                     |
| `pnpm typecheck`       | Generate route types, then `tsc --noEmit`                                  |
| `pnpm format`          | Format everything with Prettier                                            |
| `pnpm test`            | Unit tests (Vitest)                                                        |
| `pnpm test:e2e`        | End-to-end, accessibility and SEO tests on a production build              |
| `pnpm check`           | Lint, typecheck, format check and unit tests: run before a PR              |
| `pnpm lighthouse`      | Lighthouse mobile scores on the production build (run `pnpm build` first)  |
| `pnpm fixtures:office` | Rebuild office golden fixtures and renders (needs LibreOffice and poppler) |

A pre-commit hook (Husky and lint-staged) lints and formats staged files.

End-to-end tests run in Chromium by default. Set `E2E_BROWSERS=chromium,firefox,webkit` to test more browsers (install them with `pnpm exec playwright install --with-deps firefox webkit`).

## Environment variables

| Variable                               | Purpose                                                                                         |
| -------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`                 | Canonical site URL, no trailing slash. Defaults to `https://filemora.vercel.app` in production. |
| `NEXT_PUBLIC_ENABLE_INDEXING`          | Unset: indexed on Vercel production only. `"true"` forces it on, `"false"` turns it off.        |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | Google Search Console verification token (the meta tag's `content` value).                      |
| `NEXT_PUBLIC_BING_SITE_VERIFICATION`   | Bing Webmaster Tools verification token.                                                        |
| `NEXT_PUBLIC_YANDEX_VERIFICATION`      | Yandex Webmaster verification token.                                                            |

On Vercel, `VERCEL_PROJECT_PRODUCTION_URL` is used when `NEXT_PUBLIC_SITE_URL` is not set.

## Project layout

```
src/app/                 routes: home, /tools, /tools/[category], /tools/[category]/[tool], policy pages
src/tools/registry.ts    every tool; routes, sitemap and links are generated from it
src/tools/               categories, formats, limits and per-tool content
src/components/          layout (header, footer, breadcrumbs), workspace (dropzone, queue…), seo
src/lib/files/           format detection, size checks, safe file names, downloads
src/lib/seo/             metadata, JSON-LD and sitemap helpers
src/proxy.ts             real 404s for unknown /tools URLs
tests/unit/  tests/e2e/  Vitest and Playwright tests
docs/file-platform/      product and architecture blueprint
```

To add a tool, follow the per-tool workflow in [PROJECT_FLOW.md](PROJECT_FLOW.md) (Phase 2).

## Backend (Phase 4)

Files too large for the browser can be processed on the server: a REST API, image and PDF workers, and a janitor that deletes files after 24 hours. It runs locally with no external services:

```bash
pnpm --filter @filemora/api dev:all            # API on :8080 with workers (in-memory, files on disk)
NEXT_PUBLIC_API_URL=http://localhost:8080 pnpm dev
```

Connect MongoDB, S3-compatible storage and ClamAV through `.env.server.example`, or run the full stack with `docker compose up --build`. See [infra/README.md](infra/README.md).

**Accounts, history and paid plans (Phase 5)** are optional and off until configured. They
need email (SMTP) and, for paid plans, Stripe. To try them locally:

```bash
pnpm --filter @filemora/api dev:all       # accounts are on in development; emails are logged
NEXT_PUBLIC_API_URL=http://localhost:8080 NEXT_PUBLIC_ACCOUNTS_ENABLED=true pnpm dev
```

**Office conversion (Phase 6)** turns Word, Excel, PowerPoint and OpenDocument files into PDF
and CSV with LibreOffice in an isolated worker. With LibreOffice installed, add
`OFFICE_TOOLS_ENABLED=true` to `dev:all` and `NEXT_PUBLIC_OFFICE_TOOLS=true` to the website.

## Documentation

- [PROJECT_FLOW.md](PROJECT_FLOW.md): phases, scope, workflow and Definition of Done
- [docs/file-platform/](docs/file-platform/README.md): PRD, architecture, API, SEO, security and technical validation
