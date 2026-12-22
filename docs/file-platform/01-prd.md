# Product Requirements Document

## Product summary

An online toolbox for common file tasks: upload or select a file, choose a clearly supported operation, configure a small set of options, process it, then download or delete the result. The service competes through reliable task completion, transparent format support, privacy defaults, and useful search landing pages—not by claiming universal conversion.

## Problem and objectives

People often install desktop software or visit several unrelated sites to resize images, join PDFs, or convert documents. This product should reduce that friction while protecting user files and making limitations clear.

Business objectives: earn qualified organic visits; deliver repeatable utility; build trust and return use; establish free usage with a path to paid higher limits; add processing families without coupling the web app to individual engines.

## Audiences and personas

| Persona                | Job to be done                               | Key concern                                |
| ---------------------- | -------------------------------------------- | ------------------------------------------ |
| Student / teacher      | Join, compress, or convert course files      | Free limits, privacy, ease on mobile       |
| Office worker          | Convert Office documents and spreadsheets    | Layout fidelity and deadline reliability   |
| Creator / photographer | Resize, compress, or convert images          | Quality controls and batch workflow        |
| Developer              | Transform JSON, XML, YAML, CSV, and archives | Predictable output and no silent data loss |
| Small business user    | Process business documents repeatedly        | Retention, security, and account controls  |

## Functional requirements

1. Tool pages state accepted inputs, outputs, limits, and known fidelity constraints.
2. Upload supports drag/drop and file picker, validates size and detected type, and displays a removable queue.
3. Each job has a stable ID, progress/status, structured errors, cancel/delete action, and short-lived download.
4. Results can be downloaded individually; batch operations return a ZIP only when technically appropriate.
5. Anonymous use works without account creation within abuse and resource limits.
6. Users can optionally create accounts to view history and preferences; file persistence is not implied by history.
7. Admins can disable a tool, set limits, and inspect aggregate health without exposing file content.
8. Billing, quota enforcement, email verification, and customer support are later increments.

## Non-functional requirements

- Security: isolate every job, constrain resource use, validate signatures, expire data automatically, protect downloads.
- Reliability: idempotent job creation, bounded retries, clear terminal failure states, no result link before output verification.
- Performance: stream uploads to object storage; do not buffer large files in web/API processes; queue CPU-heavy work.
- Accessibility: keyboard-complete controls, labels and error announcements, WCAG 2.2 AA target.
- SEO: index only useful, unique, server-rendered tool information; no indexable query/result/user pages.
- Maintainability: adapters isolate processors; feature availability is metadata-driven; strict TypeScript at web/API boundaries.

## MVP boundary

Recommended first public release: image resize/compress/convert for JPEG, PNG, WebP, AVIF and TIFF using Sharp; PDF merge, split/extract/reorder/rotate/watermark/page numbers using pdf-lib where suitable; PDF preview via PDF.js; JSON ↔ YAML and CSV ↔ TSV as bounded text transformations. Add privacy copy, upload expiry, limits, telemetry without file contents, static tool pages, and robust failure handling.

Audio and video are out of scope (see [PROJECT_FLOW.md](../../PROJECT_FLOW.md)). Defer office document conversion, OCR, archive extraction, password removal, account/payment, cloud import, and broad batch processing. Validate fidelity, operational costs, licenses, and abuse controls first. Do not launch PDF compression claims until quality and size reductions are benchmarked across real fixtures.

## Business model

Start with free, rate-limited anonymous use; monetize later through higher daily limits, larger files, batch jobs, faster queue, and account history. Ads may fund free use but must not obscure controls or compromise privacy. Avoid selling user content or using uploaded files for model training. Any paid plan requires clear quotas, cancellation, invoice/tax handling, and refund terms.

## Success measures

Measure successful job completion rate, median/p95 queue-to-result time by tool, upload-to-download conversion, repeat use, processing cost per completed job, deletion SLA, and support/error rate. Do not use raw filename or document contents in analytics. Define numeric targets after budget, hosting and launch traffic are agreed.

## Open decisions

### Phase 0 decisions

Each needs an owner and a date before Phase 0 is done. The values below are proposals.

| Decision                   | Proposal                                                                                                   | Owner | Decide by | Status  |
| -------------------------- | ---------------------------------------------------------------------------------------------------------- | ----- | --------- | ------- |
| Final name and domain      | Filemora, at https://filemora.vercel.app                                                                   | —     | 2026-12   | Decided |
| Canonical host and slashes | Apex or `www` (pick one, redirect the other); no trailing slash (already set in `next.config.ts`)          | TBD   | TBD       | Open    |
| Hosting                    | Vercel for the web app; backend and storage region decided in Phase 4                                      | TBD   | TBD       | Open    |
| Browser file-size caps     | Data 10 MB; images 25 MB / 50 MP; PDF 100 MB / 500 pages. Benchmark on a mid-range phone before publishing | TBD   | TBD       | Open    |
| Analytics provider         | Privacy-friendly, cookie-free (for example Plausible or Umami); never sends file names or contents         | TBD   | TBD       | Open    |

### Later decisions

Domain/name; launch jurisdiction and privacy obligations; hosting/data region; initial upload and output caps; retention duration; anonymous quota; commercial processor licenses; auth provider; billing vendor; target languages; whether paid/third-party APIs are acceptable.
