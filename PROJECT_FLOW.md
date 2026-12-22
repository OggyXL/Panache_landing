# Filemora: Project Flow & Phase Plan

> Product name: **Filemora** — live at https://filemora.vercel.app (see [src/config/site.ts](src/config/site.ts)).
> Stack: Next.js 16 (App Router) + TypeScript (strict), Tailwind CSS v4, shadcn/ui, pnpm.
> Detailed product and technical design is in [docs/file-platform/](docs/file-platform/README.md). This file is the **developer workflow**: what to build, in what order, and when each step is done.
>
> Guiding principle: **ship a few tools that work reliably before you add more.** Every tool must be honest about the formats it supports, its limits and its output quality.

---

## 0. How to read this plan

- Each phase has a **goal**, **tasks**, **deliverables** and a **"done when"** checklist. Do not start a phase until the previous phase's checklist passes.
- Phases 0 to 3 need **no backend**. Every tool in them runs in the user's browser, so files never leave the device. This is the fastest route to a useful, private, cheap-to-run public launch.
- Phase 4 adds the backend (upload, job queue, workers) for files that are too big or too heavy for the browser.
- **The MVP is the end of Phase 3.**

```
Phase 0  Repo reset & foundation                 ─┐
Phase 1  Site shell, tool registry & SEO pages    │  MVP (static, browser-only,
Phase 2  Browser tools: data, image, PDF          │  no backend)
Phase 3  Hardening & public launch               ─┘
Phase 4  Backend: upload + job platform + workers
Phase 5  Accounts, history & paid tier
Phase 6  Document & spreadsheet conversion (LibreOffice / Pandoc)
Phase 7  Archives & extra image formats
Phase 8  Ongoing: new tools, i18n, growth

SEO, accessibility, security and testing run through every phase. They are not a launch-week task.
```

---

## 1. Scope

### In scope

| Category     | Formats                                     | Phase |
| ------------ | ------------------------------------------- | ----- |
| Data         | JSON, YAML, CSV, TSV                        | 2     |
| Images       | JPEG, PNG, WebP (+ AVIF/TIFF on server)     | 2 (4) |
| PDF          | PDF (merge, split, organize, preview)       | 2     |
| Documents    | DOC/DOCX, ODT, TXT, Markdown, HTML, EPUB    | 6     |
| Spreadsheets | XLS/XLSX, ODS → PDF/CSV                     | 6     |
| Archives     | ZIP, TAR, GZ                                | 7     |
| Images extra | GIF, BMP, SVG (restricted), HEIC (if legal) | 7     |

### Out of scope (do not build, do not advertise)

| Item                                                   | Reason                                                                                  |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| **Audio** (MP3, WAV, AAC, M4A, FLAC, OGG, WMA)         | Not needed now. Needs FFmpeg, codec and patent licensing review, and expensive workers. |
| **Video** (MP4, MKV, AVI, MOV, WebM, WMV, MPEG)        | Same as audio, plus very high CPU, storage and bandwidth cost.                          |
| OCR, PDF → DOCX                                        | Low fidelity; needs separate engine evaluation.                                         |
| PDF password removal, any "unlock" or cracking feature | Security and legal risk.                                                                |
| RAR, 7z, ISO, XPS                                      | License and renderer questions are unresolved.                                          |
| "Convert any file to any format" selector              | Only tested input → output pairs are shown.                                             |

Rules that follow from this:

- No audio or video category, tool, route, SEO page, sitemap entry or FFmpeg dependency.
- Do not add "coming soon" placeholders for out-of-scope items.
- To bring audio or video back, update this file and the [feature inventory](docs/file-platform/02-feature-inventory.md) first, then do a separate cost, licensing and security review.

---

## 2. Developer workflow (applies to every phase)

### Before writing code

- This repo uses **Next.js 16**, which has breaking changes. Read the relevant guide in `node_modules/next/dist/docs/` before writing routing, metadata, caching or proxy code (see [AGENTS.md](AGENTS.md)).
- Find the tool or task in this file. If it is not listed, add it here first.

### Branches and commits

- `main` is always deployable. Work on `feat/<phase>-<topic>`, `fix/<topic>` or `docs/<topic>`, for example `feat/p2-json-to-yaml`.
- Use short conventional commits: `feat(tools): add JSON to YAML converter`.
- Keep each PR to one tool or one concern. A PR description includes: what changed, how it was tested, screenshots for UI, and the phase checklist items it closes.

### Quality gates

| Gate                   | Command / tool                           | When                |
| ---------------------- | ---------------------------------------- | ------------------- |
| Lint + format (staged) | Husky + lint-staged                      | Every commit        |
| Full check             | `pnpm check` (lint, types, format, unit) | Before opening a PR |
| E2E + a11y + SEO crawl | `pnpm test:e2e` (Playwright + axe)       | CI on every PR      |
| Preview deployment     | Vercel preview, `noindex`                | Every PR            |
| Review                 | 1 approval                               | Before merge        |

### Definition of Done for a tool

A tool is shipped only when **all** of these are true:

1. It has a registry entry (section 4) with inputs, outputs, limits, processing mode and `status: "live"`.
2. The processor is a pure function with unit tests on fixtures: valid, corrupt, mislabelled (wrong extension), empty and over-limit files.
3. Files are validated by **signature (magic bytes) and parser**, not only by extension or browser MIME type.
4. The workspace UI covers every state: idle, file selected, rejected (with reason), processing, done, error (retry-safe or not).
5. The tool page has its own copy: what it does, accepted formats, limits, steps, quality caveats, privacy, FAQ.
6. E2E covers the happy path plus one rejection, and axe reports no violations.
7. It works with keyboard only and on a 360 px wide mobile screen.
8. Analytics events contain no filenames or file contents.

---

## Phase 0: Repo reset & foundation

**Goal:** turn the repo into a clean File Tools project. The README, `package.json` and tests still come from the earlier typing-test project.

### Tasks

1. **Remove typing-test leftovers**
   - `package.json`: rename `typing-test` to `file-tools`. Remove dependencies that are no longer used (`dexie`, `dexie-react-hooks`, `fake-indexeddb`, `zustand`, `serwist`, `@serwist/turbopack`, `esbuild`, `cn`) unless a phase below needs them again.
   - Delete the typing-test suites in `tests/unit/*` and `tests/e2e/*`. Keep `a11y.spec.ts`, `mobile.spec.ts` and `seo.spec.ts` only after rewriting them for File Tools.
   - Rewrite `README.md` for File Tools: setup, scripts, env vars, a link to this file.
   - Clean `.env.example` so it lists only the variables the site reads.
2. **Landing page scope:** the homepage shows only in-scope categories (done: audio and video removed; Data and Archive added).
3. **Tooling:** `pnpm check` and `pnpm build` pass on a clean clone. Add CI (`.github/workflows/ci.yml`) running check, build and e2e.
4. **Decisions to record** in [docs/file-platform/01-prd.md](docs/file-platform/01-prd.md) → Open decisions:
   - Final name and domain; canonical host and trailing-slash policy.
   - Hosting (Vercel for the web app), and later the region for backend and storage.
   - Browser file-size caps per tool family (starting suggestion: data 10 MB, images 25 MB / 50 MP, PDF 100 MB / 500 pages; benchmark before publishing).
   - Analytics provider (privacy-friendly, no file data).
5. **Add base libraries:** `zod` (option schemas), `pdf-lib`, `pdfjs-dist`, `yaml`, `papaparse` (or a vetted CSV parser), `fflate` (ZIP for batch downloads). Check each license (MIT or Apache-2.0 expected) and record it in [docs/file-platform/10-technical-validation.md](docs/file-platform/10-technical-validation.md).

### Deliverables

Clean repo, CI green, decisions recorded, README updated.

### Done when

- [x] No typing-test code, tests, dependencies or copy remain (`grep -ri "typing\|wpm" src tests` returns nothing).
- [x] No audio or video references remain in `src/`.
- [ ] `pnpm check`, `pnpm build` and CI pass. (`check`, `build` and `test:e2e` pass locally; CI is added but has not run until the repo is pushed.)
- [ ] Open decisions have an owner and a date. (Proposals are in the PRD; owners and dates are still TBD.)

---

## Phase 1: Site shell, tool registry & SEO pages

**Goal:** the site structure, navigation and SEO foundation, driven by a single tool registry. No tool logic yet.

### Target folder structure

```
src/
  app/
    page.tsx                        homepage
    tools/page.tsx                  all tools directory
    tools/[category]/page.tsx       category page (pdf, image, data, …)
    tools/[category]/[tool]/page.tsx  tool page: server copy + client workspace
    privacy/ terms/ about/ help/    static policy and help pages
    sitemap.ts robots.ts not-found.tsx
  config/site.ts                    brand, URL, indexing switch
  tools/
    registry.ts                     single source of truth for all tools
    categories.ts                   category metadata (only in-scope categories)
    <tool-id>/
      content.ts                    page copy, steps, FAQ, caveats
      schema.ts                     zod options schema
      process.ts                    pure processing function
      Workspace.tsx                 tool-specific options UI (client)
  components/
    layout/                         header, footer, breadcrumbs
    workspace/                      Dropzone, FileQueue, OptionsPanel, Progress, ResultCard, ErrorSummary
    seo/                            JsonLd, FaqSection
  lib/
    files/                          signature sniffing, size checks, safe filenames, download helpers
    seo/                            buildMetadata(), JSON-LD builders
  workers/                          Web Workers for heavy browser processing
tests/unit  tests/e2e  tests/fixtures
```

### Tasks

1. **Tool registry** (`src/tools/registry.ts`), typed:
   ```ts
   type ToolDef = {
     id: string // "json-to-yaml"
     category: "pdf" | "image" | "data" | "document" | "spreadsheet" | "archive"
     slug: string // URL segment
     title: string
     inputs: FileFormat[] // e.g. ["json"]
     outputs: FileFormat[] // e.g. ["yaml"]
     processing: "browser" | "server"
     limits: { maxBytes: number; maxFiles: number; maxPages?: number; maxPixels?: number }
     status: "live" | "planned" | "disabled"
   }
   ```
   The category type deliberately has no `audio` or `video` member. Routes, the sitemap, navigation and "related tools" are all generated from the registry. Only `live` tools are linked, indexed or listed in the sitemap.
2. **Layout:** extract the header and footer from `src/app/page.tsx` into `components/layout/`. Category cards link to `/tools/<category>`, quick tools link to real tool pages.
3. **Routes:** `/tools`, `/tools/[category]`, `/tools/[category]/[tool]`, using static params from the registry. Unknown slugs return a real 404.
4. **SEO base:** `buildMetadata()` (title, description, canonical, Open Graph), BreadcrumbList JSON-LD, a sitemap generated from the registry, robots rules, and `noindex` on previews (already controlled by `NEXT_PUBLIC_ENABLE_INDEXING`).
5. **Shared workspace components** (no tool logic): Dropzone (drag-drop + file picker + keyboard), FileQueue (name, size, detected type, remove), Progress, ResultCard (download, start over), ErrorSummary, and a polite `aria-live` region for status changes.
6. **Policy pages:** privacy, terms and help, first drafts, stating "processed in your browser, never uploaded" for browser tools.

### Decisions made while building Phase 1

- **Planned tools have pages, but hidden ones.** `planned` tool pages render (so they can be built and tested) with `noindex`, are left out of the sitemap, and are never linked: listings show them as "Coming soon" text. `disabled` tools return 404.
- **Category pages** are indexed and listed in the sitemap only once they have at least one `live` tool. Homepage cards show "N tools" or "Coming soon" from the registry.
- **Homepage quick tools** link to the tool page once it is `live`, and to its category page until then. "Compress PDF" was replaced by "Split PDF".
- **Real 404s come from `src/proxy.ts`.** With Cache Components, `notFound()` in a dynamic page runs after streaming starts, so it would send a 200 ("soft 404"); a proxy rewrite serves a blank shell without JavaScript. The proxy checks `/tools/...` slugs against the registry and answers unknown ones itself with a 404 page.
- **Page copy for live tools** goes in `src/tools/<tool-id>/content.ts` and is registered in `src/tools/content.ts`. A unit test fails if a live tool has none.
- **Class names:** `prettier-plugin-tailwindcss` trims spaces inside class strings, so never build a class with `` `a${cond ? " b" : ""}` ``; write the full strings (`cond ? "a b" : "a"`).
- **Tests wait for hydration:** the dropzone sets `data-ready` once interactive; e2e tests wait for it before using the workspace.

### Done when

- [x] Every category and tool URL is generated from the registry. Adding a registry entry creates the page, sitemap entry and links.
- [x] Unit tests: registry slugs are unique, every `live` tool has content, titles ≤ 60 characters, descriptions ≤ 160 characters.
- [x] E2E crawls the sitemap with JavaScript disabled: status 200, one `h1`, canonical, title, description, valid JSON-LD.
- [x] Dropzone works with mouse, keyboard and touch, and rejects files over the registry limit with a clear message.

---

## Phase 2: Browser tools (MVP)

**Goal:** the first set of useful tools, all running in the browser. Files never leave the device, so there is no storage, upload or deletion pipeline to build yet.

Build in this order. Each step uses the patterns proven in the step before it.

### 2a. Data tools ✅ live (simplest; proves the whole tool pattern)

> **Done.** JSON formatter, JSON → YAML, YAML → JSON, CSV → TSV and TSV → CSV are live. Pattern for the next tools: `schema.ts` (zod options) + `process.ts` (pure, returns a result, never throws) + `Workspace.tsx` + `content.ts`, registered in `src/tools/data/runner.ts`, `src/tools/workspaces.ts` and `src/tools/content.ts`. Text tools run in `src/workers/data.worker.ts`. YAML output also follows YAML 1.1 quoting so older readers don't turn "yes"/"on" into booleans. Test fixtures live in `tests/fixtures/` and are excluded from Prettier.

| Tool                     | Input → output    | Notes                                                                |
| ------------------------ | ----------------- | -------------------------------------------------------------------- |
| JSON formatter/validator | JSON → JSON       | Pretty-print or minify; show the parse error line and column         |
| JSON → YAML              | JSON → YAML       |                                                                      |
| YAML → JSON              | YAML → JSON       | Safe schema only; reject custom tags; limit aliases (billion-laughs) |
| CSV ↔ TSV                | CSV/TSV → TSV/CSV | Delimiter, quoting and encoding options; never evaluate formulas     |

Also allow pasting text, not only file upload.

### 2b. Image tools ✅ live (Canvas / OffscreenCanvas in a Web Worker)

> **Done.** Convert, resize, crop and rotate (one image at a time, with a draggable and keyboard-operable crop box), and compress are live. Each tool's `process.ts` is a pure planner (options + image size → `RenderPlan`), unit-tested in Node; `src/workers/image.worker.ts` reads the size from the file header and refuses images over the pixel cap before decoding, decodes with EXIF orientation applied, then draws and encodes (`src/tools/image/render.ts`). Browsers that can't encode a format (Safari and WebP) get a clear message. Several results download together as a ZIP (`src/lib/files/zip.ts`, fflate, stored without recompression).

| Tool          | Input → output                    | Notes                                                              |
| ------------- | --------------------------------- | ------------------------------------------------------------------ |
| Convert image | JPEG, PNG, WebP → JPEG, PNG, WebP | Warn that JPEG drops transparency (choose a background colour)     |
| Resize image  | same                              | Width/height, keep aspect ratio, fit modes; apply EXIF orientation |
| Crop / rotate | same                              | Crop box UI, rotate 90°, flip                                      |
| Compress      | JPEG, WebP                        | Quality slider; show before/after size; output may not be smaller  |

- Decode with `createImageBitmap`. Enforce a pixel cap before decoding to avoid running out of memory.
- Strip metadata by default (privacy). Say so on the page.
- AVIF and TIFF output wait for the Sharp server worker in Phase 4. Do not list them before then.

### 2c. PDF tools ✅ live (pdf-lib + PDF.js, in a Web Worker)

> **Done.** All eight PDF tools are live. pdf-lib tools run in `src/workers/pdf.worker.ts` through `src/tools/pdf/runner.ts`; Organize thumbnails and PDF → images use PDF.js (`src/lib/pdfjs.ts`), which parses in its own worker and renders one page at a time. PDF.js fonts, CMaps and decoders are copied to `public/pdfjs/` by `scripts/copy-pdfjs-assets.mjs` before `dev` and `build` (not committed). Encrypted PDFs are detected with `doc.isEncrypted` (pdf-lib's own error isn't reliably typed) and refused. Page numbers and watermarks are placed in the page's _visual_ coordinates (`src/tools/pdf/placement.ts`), so pages with `/Rotate` get them in the right spot; unit tests check this with PDF.js text positions. Watermark text is limited to the WinAnsi characters of the built-in fonts for now.

| Tool                  | Notes                                                                   |
| --------------------- | ----------------------------------------------------------------------- |
| Merge PDF             | Reorder files by drag and keyboard                                      |
| Split / extract pages | Validated page ranges (`1-3, 5`)                                        |
| Organize pages        | Thumbnail grid via PDF.js: reorder, delete, rotate                      |
| Rotate PDF            | Whole document or selected pages                                        |
| Add page numbers      | Position, start number, font size                                       |
| Add watermark         | Text watermark; state clearly that this is **not** redaction            |
| Images → PDF          | JPEG/PNG, one per page; page size and orientation                       |
| PDF → images          | PNG/JPEG per page via PDF.js; DPI and page cap; ZIP download via fflate |

- Reject encrypted PDFs with a clear message (no password removal).
- **Do not ship "Compress PDF"** in this phase. It appears in the homepage quick tools today; replace it with "Split PDF" until compression is benchmarked on real files (Phase 4 or later).

### Per-tool workflow

1. Add the registry entry with `status: "planned"`.
2. Add fixtures to `tests/fixtures/<category>/`: valid, corrupt, wrong extension, empty, over-limit.
3. Write `process.ts` and its unit tests (TDD).
4. Build `Workspace.tsx` from the shared workspace components.
5. Write `content.ts`: unique copy, steps, limits, caveats, FAQ.
6. Add an E2E test: upload fixture → process → download → check the output reopens.
7. Set `status: "live"` and open the PR.

### Done when

- [x] Every tool above meets the Definition of Done (section 2).
- [x] The UI thread never freezes: heavy work runs in a Web Worker, and a file over the limit is rejected before processing starts.
- [x] Outputs reopen correctly (PDF in PDF.js, images decode, JSON/YAML parse again).
- [ ] Tested on current Chrome, Firefox and Safari, plus one Android and one iOS device. (Chromium is covered by e2e; Firefox/WebKit projects and real devices are Phase 3.)

---

## Phase 3: Hardening & public launch

**Goal:** make the MVP discoverable, fast, accessible and supportable. **This is the public launch.**

### Tasks

1. **Content:** final copy for the homepage, categories and every live tool. Remove or hide any category with no live tool (for example Document and Spreadsheet until Phase 6, or show them honestly as "coming soon").
2. **SEO:** Search Console and Bing verification, submit the sitemap, Open Graph images, internal links between related tools. Validate structured data.
3. **Performance:** Lighthouse mobile ≥ 90; LCP < 2.5 s, INP < 200 ms, CLS < 0.1. Lazy-load pdf.js and workers only on tool pages.
4. **Accessibility:** WCAG 2.2 AA audit; keyboard-only and screen-reader passes on every tool; 200% zoom; reduced motion.
5. **Security headers:** CSP (no inline scripts beyond what Next requires), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`.
6. **Analytics and errors:** privacy-friendly analytics (tool opened, processed, succeeded, failed by error code) and client error tracking with filenames redacted.
7. **Legal:** privacy policy and terms reviewed.
8. **Launch:** set `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_ENABLE_INDEXING=true` in production only.

### What was built in Phase 3

- **Performance:** each tool page loads only its own workspace (`src/tools/workspaces.tsx` uses client-side `next/dynamic`; a server-side map had shipped every tool's code to every page). PDF.js loads on first use. Lighthouse CI (`pnpm lighthouse`, `lighthouserc.cjs`) asserts mobile performance ≥ 90, accessibility ≥ 95, best practices ≥ 90, SEO ≥ 90, LCP < 2.5 s, CLS < 0.1, TBT < 300 ms. First run: 100 performance and 100 accessibility on all seven sampled pages; JSON formatter LCP 0.8 s, CLS 0.
- **Accessibility:** axe with WCAG 2.2 AA rules on every sitemap page plus the 404 and a planned page; reflow at 320 CSS px (400% zoom) on every page; keyboard and reduced-motion checks.
- **Security headers:** CSP, COOP, Permissions-Policy, and HSTS on HTTPS deployments, built in `src/config/csp.ts`. Pages are static, so the CSP follows Next's "without nonces" guidance (`script-src 'unsafe-inline'` for Next's bootstrap scripts); `'wasm-unsafe-eval'` is allowed for PDF.js decoders, `blob:` for workers and previews. An e2e test runs the tools and fails on any CSP violation.
- **Analytics:** Plausible or Umami via `NEXT_PUBLIC_ANALYTICS_*`; events carry the tool id, an outcome, a file-count bucket and a coarse error code only (`src/lib/telemetry/`). The privacy page describes whichever provider is configured.
- **Error tracking:** uncaught errors and worker crashes are reported to `/api/client-errors`, redacted (file names, blob URLs, e-mails, query strings) in the browser and again on the server, size-capped and rate-limited, logged as JSON, and optionally forwarded to `ERROR_REPORT_WEBHOOK_URL`.
- **Browsers:** `E2E_BROWSERS=chromium,firefox,webkit` (CI runs all three; Firefox and WebKit run the tool tests). Chromium and Firefox pass locally; WebKit needs system libraries only CI installs.

### Done when

- [x] All live tools pass the Definition of Done on the production build (Chromium and Firefox; WebKit in CI).
- [ ] Lighthouse, axe and the SEO crawl pass in CI. (All pass locally; CI is configured and runs once the repo is pushed.)
- [x] No unsupported tool is linked or indexed.
- [ ] Error and analytics dashboards are live. (Code is ready; set `NEXT_PUBLIC_ANALYTICS_*` and optionally `ERROR_REPORT_WEBHOOK_URL` in Vercel.)

---

## Phase 4: Backend: upload + job platform + workers

**Goal:** process files that are too large or too heavy for the browser, securely. Follow [03-architecture.md](docs/file-platform/03-architecture.md), [05-api.md](docs/file-platform/05-api.md) and [08-security-performance.md](docs/file-platform/08-security-performance.md).

### Tasks

1. **Monorepo:** use pnpm workspaces: `apps/web` (Next.js), `apps/api` (Node REST), `workers/image`, `workers/pdf`, `packages/shared` (registry, zod schemas, error codes, types).
2. **Infrastructure:** MongoDB (metadata only), private S3-compatible storage, a managed queue with dead-letter, and dev/staging/prod environments with secrets management.
3. **API (`/api/v1`):** anonymous session and quota → `POST /uploads` (signed URL) → `POST /uploads/{id}/complete` → validation (size, signature, parser, malware scan) → `POST /jobs` (idempotent) → `GET /jobs/{id}` (poll) → `POST /jobs/{id}/download` (short-lived URL) → `DELETE /files/{id}`.
4. **Job state machine:** `created → uploading → validating → queued → processing → succeeded | failed | cancelled → expired/deleted`, using compare-and-set updates and stable error codes.
5. **Workers:** Sharp worker (adds AVIF/TIFF output and large images) and pdf-lib worker (large PDFs). Unprivileged containers, no network egress, CPU/memory/time limits, output re-validated before success.
6. **Deletion:** scheduled deletion (target: 24 h after completion, 1 h for failed jobs), a reconciler for orphaned objects, and the bucket lifecycle as a backstop.
7. **Routing:** the registry gains a per-tool size threshold. Small files stay in the browser; larger ones go to the server, and the UI says so before upload.
8. **Admin kill switch:** turn off any tool or change its limits without a deploy.

### What was built in Phase 4

Everything runs today without external services, and switches to real ones through configuration (`.env.server.example`; see [infra/README.md](infra/README.md)).

- **Monorepo (adjusted):** pnpm workspaces with the Next.js site kept at the root (moving it to `apps/web` would break the Vercel setup for no gain), plus `packages/shared` (states, error codes, API contracts), `packages/server` (config, drivers, services), `apps/api` (Fastify REST API, janitor, `dev:all`), `workers/image` (Sharp) and `workers/pdf` (pdf-lib). Workers reuse the tested processors in `src/tools/`; server limits live in the registry (`server` on each tool).
- **Drivers behind interfaces:** MongoDB or in-memory metadata store; S3-compatible or local signed storage; MongoDB-backed or in-memory queue (leases, retry with backoff, dead letters); ClamAV (INSTREAM) or none. Staging/production refuse in-memory drivers, local storage, the default signing secret and running without a scanner (unless explicitly allowed).
- **API `/api/v1`:** anonymous sessions (hashed tokens), quota, `POST /uploads` (signed PUT, size/type/tool checked first), `POST /uploads/{id}/complete`, `GET /files/{id}`, `POST /jobs` (idempotent, options validated by the tool's schema), `GET /jobs/{id}`, `POST /jobs/{id}/cancel`, `POST /jobs/{id}/download`, `DELETE /files/{id}`, `GET /tools`, `GET /usage`, `/healthz`, `/readyz`, and admin (`/admin/tools`, `/admin/metrics`). Errors follow the blueprint format with stable codes.
- **Validation:** exact size, real format from the bytes, malware scan; rejected bytes deleted at once. Parser checks run in the worker.
- **State machine:** `created → queued → processing → succeeded | failed | cancelled → expired/deleted`, every change a compare-and-set.
- **Workers:** each job in a worker thread with heap and wall-clock limits, its own scratch directory (always removed), outputs reopened before success; Sharp adds AVIF/TIFF and refuses decompression bombs from the header. Containers: unprivileged, read-only, capabilities dropped, internal-only network (`docker-compose.yml`, `Dockerfile.service`).
- **Deletion:** janitor deletes results 24 h after success and 1 h after failure, abandoned and rejected uploads, requeues jobs from crashed workers, and removes orphaned objects; the bucket lifecycle rule is a backstop.
- **Routing:** with `NEXT_PUBLIC_API_URL` set, files over the browser limit but within the server limit are offered server processing; the page explains it and asks for consent before uploading, and offers "Delete from our servers now".
- **Kill switch:** `PATCH /api/v1/admin/tools/{toolId}` disables a tool or lowers its limits without a deploy (never above the registry maximum), audit-logged.
- **Tests:** 20 backend integration tests (end-to-end flows, IDOR on every endpoint, upload checks, signed-URL tampering, malware and disguised files, damaged/encrypted PDFs, decompression bomb, idempotency, cancel, janitor expiry and orphans, stuck-job recovery, thread time and memory limits, config safety, admin) and an e2e test that routes a 101 MB PDF through the real API.

### Done when

- [x] Cross-user access tests pass (no IDOR); malformed, oversized and decompression-bomb files fail safely.
- [ ] Every terminal job state cleans scratch files; expiry is demonstrated in staging. (Scratch clean-up and expiry are tested; the staging demonstration needs the real services.)
- [ ] Queue age, failure rate, deletion lag and storage growth are monitored with alerts. (`/api/v1/admin/metrics` exposes them; alert thresholds are in infra/README.md; connect them to your monitoring service.)
- [ ] Load test results set the published limits. (`infra/load/jobs.k6.js` is ready; server limits in the registry are provisional until it runs on staging.)

---

## Phase 5: Accounts, history & paid tier

**Goal:** optional accounts and a path to revenue. Anonymous use keeps working.

### Tasks

- Auth (register, login, email verification, password reset), sessions, `/dashboard`, `/history`, `/settings`.
- History stores metadata only (tool, status, size, time), never file contents. "Clear history" also deletes linked files.
- Plans and usage limits with atomic quota counters. Payment provider checkout and signed webhooks (never trust redirects).
- Account deletion removes all files and metadata.

### What was built in Phase 5

Off by default when deployed. Turn it on with configuration (see "Accounts, history and billing" in
[infra/README.md](infra/README.md)). Anonymous use is unchanged.

- **Auth:**
  - Register, sign in and out, email verification, forgot and reset password, change password.
  - Passwords are hashed with scrypt (OWASP parameters) and common ones are refused.
  - Sign-in gives one generic error, with per-IP and per-account throttling.
  - Email-link tokens are single-use and expire. They travel in the URL fragment, never in
    server logs.
  - A reset signs out every device; changing the password signs out the other devices.
- **Sessions:** an `HttpOnly`, `SameSite=Lax` cookie on the API. Changes made with the cookie
  must come from the site's own Origin (CSRF). Anonymous bearer sessions keep working. Files and
  jobs created while signed in belong to the account on every device, and to no one else.
- **Pages:**
  - Account pages: `/login`, `/register`, `/forgot-password`, `/reset-password`,
    `/verify-email`, `/dashboard` (plan and today's usage), `/history` and `/settings` (history
    preference, password, billing, sign out, delete account).
  - `/pricing` shows the plans. It shows a price only when one is configured, and says "Coming
    soon" until billing is on.
  - Account pages are `noindex`. Their forms can't be submitted before the page is
    interactive, so a password can never end up in a URL.
  - The header shows "Sign in" or "Account" only when accounts are on.
- **History:** metadata only (tool, outcome, file count, sizes, duration; never names, options
  or contents), with cursor pagination. It's kept 30 days (free) or 365 days (Pro), and can be
  turned off, which deletes it. "Clear history" also deletes every file still stored for the
  account.
- **Plans and quota:**
  - The plan catalog is in `packages/shared/src/plans.ts` (free account and Pro).
  - Quota is per account across devices, or per anonymous session.
  - Counting is atomic: a conditional increment that never goes over the limit, plus an atomic
    claim on each input file, with usage refunded when a job can't be created.
- **Billing (Stripe over its REST API):**
  - Checkout requires a confirmed email. The customer portal handles card changes and
    cancellation.
  - The plan changes only from signed, timestamp-checked webhooks (each event processed once)
    and from reconciliation, which always re-reads the subscription from Stripe. A browser
    redirect never changes it.
  - Payments are recorded once per invoice. The janitor reconciles customers every 6 hours.
- **Account deletion:** cancels the subscription and deletes the Stripe customer first (stopping
  if that fails). Then it deletes files (bytes first), jobs, history, sessions, tokens and the
  account. Payment records are kept for accounting. An audit event and a confirmation email
  follow.
- **Tests:**
  - 22 integration tests against a fake Stripe server, covering:
    - auth flows, CSRF, throttling, token reuse
    - cross-device ownership and IDOR
    - quota under 12 and 10 concurrent requests
    - history privacy and pagination
    - webhook signature, replay, duplicates and stale events
    - reconciliation, and deletion end to end
  - A store contract test, which runs on MongoDB when `TEST_DATABASE_URL` is set.
  - 4 Playwright tests, including a large-file job made while signed in showing up in history.

### Done when

- [ ] Quota enforcement is atomic and tested under concurrency. (Tested on the in-memory store
      and through the API. The same contract test runs on MongoDB with `TEST_DATABASE_URL`;
      run it once a database is available.)
- [ ] Billing state reconciles with the provider; webhooks are idempotent. (Tested against a fake
      Stripe; confirm with Stripe test mode and `stripe listen` before going live.)
- [x] Account deletion is verified end to end.

---

## Phase 6: Document & spreadsheet conversion

**Goal:** office formats, added only after fidelity, licensing and cost are validated.

### Tasks

- Isolated LibreOffice worker (macros disabled, one profile per job, fonts installed): DOCX/ODT → PDF, XLSX/ODS → PDF/CSV, PPTX/ODP → PDF.
- Evaluate Pandoc for Markdown/HTML/TXT/EPUB ↔ DOCX/PDF with filters disabled.
- Golden-fixture corpus with visual comparison; fidelity caveats on every tool page.
- License review (MPL/LGPL obligations) and SBOM.

### What was built in Phase 6

Details, measurements and the license review are in
[10-technical-validation.md](docs/file-platform/10-technical-validation.md#office-conversion-phase-6).
Operations are in [infra/README.md](infra/README.md#office-conversion-phase-6).

- **Office worker (`workers/office`, `Dockerfile.office`):**
  - LibreOffice without Java or a desktop UI, plus metric-compatible fonts (Liberation,
    Carlito, Caladea, Noto, DejaVu).
  - Each file gets its own process, with:
    - a fresh hardened profile: macros disabled, linked files and images blocked, links never
      updated, formulas never recalculated;
    - its own process group, killed on timeout and when the worker exits;
    - an address-space cap (prlimit) and a minimal environment (no secrets).
  - It runs on the internal network, with no internet.
  - Before LibreOffice sees a file, its ZIP directory is checked. Bombs, encryption, the wrong
    container type and damaged files are refused.
  - Outputs are reopened (PDF) or decoded (CSV), and capped at 2,000 pages.
- **Tools:**
  - Word, ODT, PowerPoint, ODP, Excel and ODS to PDF.
  - Excel and ODS to CSV (each sheet or the first; comma, semicolon or tab; UTF-8; values as
    shown).
  - CSV to Excel, which runs **in the browser** with a small XLSX writer: text stays text,
    leading zeros are kept, nothing is ever a formula, and only plain numbers become numbers.
  - Server-only pages go live only when `NEXT_PUBLIC_OFFICE_TOOLS=true`. The API runs them
    only with `OFFICE_TOOLS_ENABLED=true`. They're queued on the `office` queue.
  - Each page explains the upload and asks for consent first.
- **Fidelity caveats:** on every tool page. The shared lists are in `src/tools/office/content.ts`.
- **Golden fixtures:**
  - Readable flat-ODF sources are built into real DOCX/ODT/XLSX/ODS/PPTX/ODP files, with
    golden renders of every page and a manifest of the LibreOffice version
    (`pnpm fixtures:office`).
  - Tests check page counts, text, exact CSV output, and a per-page visual diff against the
    same engine version.
  - The browser-built XLSX is round-tripped through LibreOffice.
- **Security tests (real LibreOffice):**
  - a linked local image and section never reach the output (a default profile **does** leak
    the image);
  - a document-open macro doesn't run;
  - the hardened settings are present in each job's profile;
  - timeouts leave no process behind;
  - a renamed workbook is refused;
  - the page cap holds;
  - relative scratch paths work (they used to hang).
- **Cost and limits (measured):** typical file 1.3–1.5 s and ~216 MB; 577-page DOCX 5.4 s;
  100k-row XLSX → PDF 12 s. Limits are 5 files of 50 MB, a 5-minute timeout, 1.5 GB of memory
  and 2,000 pages.
- **Rollback switch:**
  - one tool: the admin kill switch, with no deploy;
  - the API: `OFFICE_TOOLS_ENABLED=false`;
  - the website: `NEXT_PUBLIC_OFFICE_TOOLS=false`.
- **Licenses and SBOM:** license review for LibreOffice (MPL-2.0/LGPL), the fonts, sharp/libvips
  (LGPL) and others. CI builds a CycloneDX SBOM (pnpm's built-in generator) as an artifact.
- **Pandoc:** evaluated and **not shipped**. A safe configuration is written down for when
  Markdown ↔ DOCX is wanted.
- **Tests:** 19 LibreOffice tests (in the new CI `office` job), 5 package-check tests, 8 XLSX
  writer tests, and 4 Playwright tests (office tools are skipped where LibreOffice isn't
  installed).

### Done when

- [x] Each published input → output pair passes golden fixtures. (Visual renders are tied to
      LibreOffice 7.3.7; re-run `pnpm fixtures:office` inside the pinned worker image and commit,
      so CI compares against the production engine.)
- [x] Per-job cost, time limits and concurrency are known; a rollback switch exists. (Measured
      locally; confirm per-job cost with the k6 load test on staging.)

---

## Phase 7: Archives & extra image formats

**Goal:** ZIP/TAR/GZ tools and wider image input support.

### Tasks

- Dedicated archive sandbox: create and extract ZIP/TAR/GZ with path traversal, symlink, entry-count, expanded-size and compression-ratio limits.
- Image inputs: GIF (first frame or explicit animation handling), BMP, SVG (sanitized, no scripts or external references), HEIC only after decoder licensing is confirmed.

### Done when

- [ ] Zip-slip, zip-bomb and symlink fixtures are rejected.
- [ ] Each new image format has fixtures and an honest caveats section.

---

## Phase 8: Ongoing

- New tools only through this file plus a registry entry, following the Definition of Done.
- Localization once real translations exist (hreflang only then).
- Guides and blog posts with technical review; no mass-produced thin pages.
- Monthly dependency and engine updates, with fixture re-runs before every engine upgrade.
- Review Search Console, Core Web Vitals, error rates and cost per job every month.

---

## 3. Testing strategy (summary)

| Layer          | What                                                                                 | Tool                 |
| -------------- | ------------------------------------------------------------------------------------ | -------------------- |
| Unit           | Processors, schemas, registry rules, filename sanitizing, signature sniffing, limits | Vitest               |
| Fixtures       | Valid, corrupt, mislabelled, empty, huge, encrypted, bomb files per format           | `tests/fixtures/`    |
| E2E            | Upload → process → download → reopen; rejection paths; mobile viewport               | Playwright           |
| Accessibility  | axe on every page, plus manual keyboard and screen-reader passes                     | @axe-core/playwright |
| SEO            | Sitemap crawl with JavaScript off: status, h1, canonical, metadata, JSON-LD          | Playwright           |
| Security (P4+) | Authorization matrix, IDOR, rate limits, egress, archive attacks                     | Integration tests    |
| Performance    | Lighthouse CI on key pages; worker CPU/RAM per tool (P4+)                            | Lighthouse CI        |

---

## 4. Phase status

| Phase | Name                                  | Status                                           |
| ----- | ------------------------------------- | ------------------------------------------------ |
| 0     | Repo reset & foundation               | In progress (owners for decisions, first CI run) |
| 1     | Site shell, tool registry & SEO pages | Done                                             |
| 2     | Browser tools (MVP)                   | Done                                             |
| 3     | Hardening & public launch             | Done (CI run and dashboards pending)             |
| 4     | Backend: upload, jobs, workers        | Built (needs real services)                      |
| 5     | Accounts, history & paid tier         | Built (needs email, Stripe, MongoDB)             |
| 6     | Document & spreadsheet conversion     | Built (needs office worker deployed)             |
| 7     | Archives & extra image formats        | Not started                                      |
| 8     | Ongoing                               | —                                                |

Update this table in the same PR that completes a phase checklist.
