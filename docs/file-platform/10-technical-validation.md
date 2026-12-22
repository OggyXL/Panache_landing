# Technical Validation and Source Register

Research checked on 2026-12-19. FFmpeg is listed for reference only: audio and video are out of scope. Capabilities must be revalidated against pinned versions, build flags, deployment OS, and representative fixtures before implementation. This is architecture guidance, not legal advice.

| Engine                           | Proposed role / limits                                                                                                                                                                                                                                       | Runtime and license considerations                                                                                                                                                                              | Official references                                                                                                                                                                                    |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sharp + libvips                  | Fast raster resize, crop, rotate, composite and JPEG/PNG/WebP/AVIF/TIFF output. Reads JPEG, PNG, WebP, AVIF, TIFF, GIF and SVG; SVG input and animation need strict policy. HEIC is not assumed without a verified decoder build. Not an office/PDF engine.  | Node native module with platform-specific binaries; benchmark memory/concurrency and deployment architecture. Review Sharp/libvips licenses and optional codecs in shipped SBOM.                                | [Sharp formats and overview](https://sharp.pixelplumbing.com/), [installation and runtime support](https://sharp.pixelplumbing.com/install/)                                                           |
| LibreOffice                      | Headless office conversion among Writer/Calc/Impress formats and PDF; opens/saves common DOC/DOCX, XLS/XLSX, PPT/PPTX and ODF. Fidelity depends on fonts/features; macros must never run. Not a universal converter.                                         | Large native runtime; use isolated workers, install needed fonts, pin image, cap time/memory and process one isolated profile per job. Verify MPL/LGPL/third-party component obligations in distribution model. | [Office format compatibility](https://help.libreoffice.org/latest/en-US/text/shared/guide/ms_user.html), [supported ODF types](https://help.libreoffice.org/latest/en-US/text/shared/00/00000021.html) |
| FFmpeg                           | Audio/video demux, decode, encode, stream copy and filters; container support differs from codec support. Exact input/output edges depend on build and optional libraries. Probe streams; don't equate extension with supported codec.                       | CPU/memory-intensive; native worker and codec-specific constraints. FFmpeg says base is LGPL 2.1+ with optional GPL components; compile flags change obligations. Codec patents are separate legal questions.   | [formats/codecs](https://ffmpeg.org/general.html), [license guidance](https://www.ffmpeg.org/legal.html)                                                                                               |
| pdf-lib                          | Browser/Node PDF creation and object-level modification: merge/copy/remove pages, draw text/images/paths, metadata/forms. Useful for structural tools; not PDF → DOCX, robust rendering, OCR or guaranteed compression. Encryption handling has limitations. | JavaScript; can run in browser or Node. MIT license in repository. Test encrypted, malformed, forms, fonts and unusual PDFs.                                                                                    | [features and limitations](https://github.com/Hopding/pdf-lib), [MIT license](https://github.com/Hopding/pdf-lib/blob/master/LICENSE.md)                                                               |
| PDF.js                           | Browser PDF parsing/rendering and preview; not a general document conversion or editing engine.                                                                                                                                                              | Browser worker/canvas memory can be high for large/high-resolution documents. Apache-2.0 project; follow license notices.                                                                                       | [Mozilla PDF.js](https://github.com/mozilla/pdf.js)                                                                                                                                                    |
| Pandoc                           | Markup/document transformations using readers/writers: Markdown, HTML, DOCX and EPUB paths among others. Intermediate representation is less expressive; expect lossy styling and unsupported feature gaps. PDF output needs a separate PDF engine.          | Native Haskell executable; sandbox filters and disable arbitrary network/file access. Confirm current license and bundled dependencies in chosen release.                                                       | [User’s Guide and lossiness warning](https://www.pandoc.org/MANUAL.pdf)                                                                                                                                |
| Ghostscript                      | PDF/PostScript rendering, rasterization and some PDF operations; useful for image/PDF raster tasks but not the default MVP PDF manipulator.                                                                                                                  | Material licensing issue: Ghostscript vendor states SaaS deployment of AGPL version requires full AGPL compliance or commercial license. Obtain legal review/license before service use.                        | [Ghostscript FAQ and SaaS licensing](https://www.ghostscript.com/faq/index.html), [licensing](https://ghostscript.com/licensing/)                                                                      |
| ImageMagick                      | Broad image conversion/manipulation as fallback or specialized processor; delegate/codec configuration can increase attack surface and support surface. Avoid if Sharp covers the MVP.                                                                       | Native dependency with delegates and policy configuration; sandbox, disable risky coders/delegates, cap resources. Review current ImageMagick license and bundled delegates per release.                        | [ImageMagick formats](https://imagemagick.org/formats/)                                                                                                                                                |
| Archive libraries / system tools | ZIP/TAR/GZIP are appropriate later for bounded extraction/creation. RAR/7z/ISO need separate format, license, password and threat validation.                                                                                                                | Archive parsing has high abuse risk (path traversal, symlinks, bombs). Each format needs limits and sandbox; avoid shelling out with user-derived arguments.                                                    | Choose per format after threat model and dependency/license audit.                                                                                                                                     |

## Browser libraries (Phase 0)

Added in Phase 0 for the browser-first MVP. Licenses were read from each package's `package.json`; recheck them when upgrading a major version.

| Package      | Version | License    | Use                                                       |
| ------------ | ------- | ---------- | --------------------------------------------------------- |
| `zod`        | 4.6.7   | MIT        | Tool option schemas and validation                        |
| `pdf-lib`    | 1.17.1  | MIT        | Merge, split, organize, rotate, number and watermark PDFs |
| `pdfjs-dist` | 6.5.438 | Apache-2.0 | PDF rendering for previews and PDF → images               |
| `yaml`       | 2.9.1   | ISC        | JSON ↔ YAML                                               |
| `papaparse`  | 5.7.2   | MIT        | CSV and TSV parsing and writing                           |
| `fflate`     | 0.8.4   | MIT        | ZIP for batch downloads                                   |

## Office conversion (Phase 6)

### Engine and how it runs

LibreOffice in headless mode (`soffice --convert-to`): no Java and no desktop UI (the `-nogui`
packages in `Dockerfile.office`). Each file gets its own process, profile, time limit and
address-space limit. The code is in `workers/office/src/process.ts`.

Hostile-document behaviour was **tested here, not assumed**. These are LibreOffice 7.3 results
from `tests/server/office.test.ts`:

| Attack                                                       | Default LibreOffice profile                                   | Our job profile                                                                                                                                                                                                          |
| ------------------------------------------------------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Linked image pointing at a local file (ODT and DOCX)         | **Loaded into the PDF** (local file read)                     | Blocked (`BlockUntrustedRefererLinks`). Tested: no image in the output.                                                                                                                                                  |
| Linked section pointing at a local document                  | Not updated (cached text used)                                | Not updated (`Writer/Content/Update/Link=0`). Tested: secret text absent.                                                                                                                                                |
| Basic macro bound to opening the document                    | Didn't run in headless conversion, even at low macro security | Macros disabled (`DisableMacrosExecution`, security level 3). Tested as a regression guard; the settings are checked in every job's profile.                                                                             |
| `WEBSERVICE()` formula fetching a URL                        | No request seen (even with forced recalculation)              | Recalculation off (`OOXMLRecalcMode`/`ODFRecalcMode=1`) and links never updated. Workers also have no network.                                                                                                           |
| ZIP bomb, wrong container, encrypted package, truncated file | Would be parsed by LibreOffice                                | Refused **before** LibreOffice by reading the ZIP central directory (`workers/office/src/package.ts`): over 10,000 entries, over 1 GiB expanded, ratio above 250, encryption flags, missing parts, wrong ODF `mimetype`. |
| Relative paths / hang                                        | LibreOffice waits instead of exiting                          | Absolute paths only. The timeout kills the whole process group, and LibreOffice is stopped when the worker exits. Tested: no process left behind.                                                                        |

LibreOffice gets a minimal environment (`PATH`, `HOME`, `TMPDIR`, `LANG`), so the worker's
database and storage secrets aren't in its environment.

### Published conversions and fidelity

Every conversion is covered by a golden fixture (`tests/fixtures/office`). The sources are
readable flat ODF, built into real DOCX/ODT/XLSX/ODS/PPTX/ODP files by `pnpm fixtures:office`.
The tests check:

- page count;
- the expected text (pdftotext), including accents and symbols;
- every page against a golden render (pdftoppm, at most 1% of pixels differing), when
  LibreOffice is the version the renders were made with;
- exact CSV output.

| Tool                      | Input → output         | Expected fidelity                                               | Known gaps (shown on the tool page)                                                                       |
| ------------------------- | ---------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Word to PDF               | DOCX → PDF             | High for text, headings, lists, tables, images, headers/footers | Missing fonts substituted with metric-compatible ones. SmartArt, some charts, equations, unusual anchors. |
| ODT to PDF                | ODT → PDF              | Very high (native format)                                       | Missing fonts                                                                                             |
| PowerPoint to PDF         | PPTX → PDF             | Good: one page per slide                                        | No animations, transitions, media or speaker notes. Some effects simplified.                              |
| ODP to PDF                | ODP → PDF              | Very high                                                       | As above                                                                                                  |
| Excel to PDF / ODS to PDF | XLSX/ODS → PDF         | Good; uses the file's print settings                            | Wide sheets split across pages. Cached values only. Charts drawn by LibreOffice.                          |
| Excel to CSV / ODS to CSV | XLSX/ODS → CSV (UTF-8) | Exact values as shown, one file per sheet                       | No formatting. Formula-like text passes through as text (CSV-injection note on page).                     |
| CSV to Excel (browser)    | CSV → XLSX             | Exact: text as inline strings, only plain numbers as numbers    | One sheet. Dates stay text.                                                                               |

Legacy binary formats (DOC, XLS, PPT) and macro-enabled files (DOCM, XLSM) aren't offered:
they carry more parser risk and macros.

### Cost, time and concurrency (measured)

Measured on this development machine (12 cores, LibreOffice 7.3.7, cold profile for every
job, as in production):

| File                                 | Wall time | Peak memory |
| ------------------------------------ | --------- | ----------- |
| Fixtures (1–2 pages, any format)     | 1.3–1.5 s | ~216 MB     |
| 577-page DOCX → PDF                  | 5.4 s     | ~300 MB     |
| 100,000-row XLSX → PDF (1,887 pages) | 12 s      | ~216 MB     |
| 100,000-row XLSX → CSV               | 2.2 s     | ~216 MB     |

Starting LibreOffice costs about 1.2 s of each job.

**Settings:**

- `JOB_MEMORY_MB=1536` (address-space cap) and `JOB_TIMEOUT_MS=300000`.
- Output is limited to 2,000 PDF pages per file, and 5 files of 50 MB per job.
- `WORKER_CONCURRENCY=2` per 4 GB container (`docker-compose.yml`).

**Cost per job:** about 1.5 CPU-seconds for a typical document. A 2 vCPU / 4 GB worker handles
roughly 2 conversions at a time, about 4,000 typical jobs an hour. Set the real per-job
cost from the k6 load test on staging (`infra/load/jobs.k6.js`), and scale the office worker
on the `office` queue's age (`/api/v1/admin/metrics`).

### Rollback switch

- **One tool:** `PATCH /api/v1/admin/tools/{toolId}` with `{"enabled": false}`, with no deploy
  needed. The admin call can also lower that tool's limits.
- **All office tools on the API:** `OFFICE_TOOLS_ENABLED=false`.
- **The website:** `NEXT_PUBLIC_OFFICE_TOOLS=false` puts the pages back to "Coming soon" and
  `noindex`.

### Licenses (office worker image)

| Component                           | License                               | Obligations in our use                                                                                                                                                                                                                             |
| ----------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LibreOffice (Debian packages)       | MPL-2.0 (some parts LGPL-3.0+)        | Run unmodified as a separate program, so there's nothing to publish for a hosted service. If the image is ever distributed, ship the license texts (`/usr/share/doc/*/copyright`, already in the image) and offer the source of the exact version. |
| Liberation fonts 2                  | OFL-1.1                               | None for use; keep the license if redistributed                                                                                                                                                                                                    |
| Carlito, Caladea                    | OFL-1.1, Apache-2.0                   | As above                                                                                                                                                                                                                                           |
| Noto, DejaVu                        | OFL-1.1, Bitstream Vera/Public Domain | As above                                                                                                                                                                                                                                           |
| `@img/sharp-libvips` (image worker) | LGPL-3.0-or-later                     | Dynamically linked prebuilt library: keep its license notice, and allow it to be replaced (it is a separate shared object).                                                                                                                        |
| `caniuse-lite` (build time only)    | CC-BY-4.0                             | Attribution; not shipped to users                                                                                                                                                                                                                  |
| `nodemailer`                        | MIT-0                                 | None                                                                                                                                                                                                                                               |

**Software bill of materials:** CI produces a CycloneDX SBOM of production npm dependencies
(`pnpm -r sbom --sbom-format cyclonedx --sbom-type application --prod`, artifact `sbom`). For
the system packages in an image:
`docker run --rm filemora-worker-office dpkg-query -W -f '${Package} ${Version}\n'`.
Have counsel confirm the distribution model before shipping images to customers.

### Pandoc (evaluated, not shipped)

**Covers:** Markdown, HTML, plain text and EPUB to and from DOCX.

**Strengths:**

- Markdown → DOCX and DOCX → Markdown are useful and well supported.
- It's a single static binary with no network access needed.
- `--sandbox` (Pandoc 2.15+) blocks reading other files and network access.

**Risks:**

- Conversions are lossy by design: its intermediate document model drops styling. The manual
  says so.
- PDF output needs a TeX engine: a large image with more attack surface. Use LibreOffice for
  PDF instead.
- Lua filters and custom readers/writers can run code, so never accept them from users. Raw
  HTML/LaTeX passthrough needs sanitising.
- License is GPL-2.0-or-later. Running it as a separate program in a hosted service creates no
  source obligations; distributing an image that contains it does.

**Decision:** don't ship it in Phase 6. If Markdown ↔ DOCX is wanted, add it later as its own
worker, configured as follows:

- `pandoc --sandbox`, with no `--filter`, `--lua-filter`, `--template` or `--resource-path`
  from users.
- Only these formats: `-f markdown -t docx`, `-f docx -t markdown` and `-f html -t docx`.
- Sanitise HTML input first.
- Cover it with the same golden-fixture approach, and refuse EPUB until it has its own ZIP
  checks.

## Architecture trade-offs

- Self-hosted engines offer control and predictable per-operation cost at scale, but require patching, sandboxing, capacity management, and license compliance.
- Third-party APIs reduce operations work and can improve format fidelity, but add per-file cost, vendor retention/subprocessor terms, data-region concerns, rate limits, and lock-in. Do not send files to a third party without explicit product/privacy review.
- Browser processing improves privacy and avoids server CPU for small tasks, but is limited by device memory, browser APIs, and mobile reliability.
- Node/Express REST service is suitable for metadata/job APIs; native tools remain isolated worker processes. Avoid coupling processor lifecycle to Next.js serverless execution.

## Release validation checklist

1. Pin engine/runtime version, build flags, codecs, OS image, fonts and delegates.
2. Record SPDX license identifiers for direct/transitive dependencies and native binaries; review patent-sensitive codecs and SaaS obligations with counsel.
3. Run positive and adversarial fixtures for every published format edge and operation.
4. Measure peak memory, CPU, scratch disk and latency at expected concurrency; set caps from data.
5. Confirm output reopens in an independent reader, and compare quality/fidelity against agreed fixture expectations.
6. Recheck official release notes and vendor docs before upgrades; conversion support is build-specific and changes over time.
