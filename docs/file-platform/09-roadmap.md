# Roadmap, Test Strategy and Risks

## Phases

The phase-by-phase developer plan (tasks, deliverables, "done when" checklists, Definition of Done, and scope) lives in [PROJECT_FLOW.md](../../PROJECT_FLOW.md). It is the single source of truth for phase order. Audio and video are out of scope.

## Testing strategy

- Unit: schemas, quota arithmetic, transitions, format registry, filename/path sanitization, output naming.
- Integration: storage signed URLs, queue lease/retry, MongoDB indexes/validation, deletion and webhook idempotency.
- Processor corpus: valid, corrupt, mislabeled, encrypted, huge-dimension, decompression bomb, macro-bearing and malformed fixtures; output reopens and matches expected constraints.
- E2E: upload, validate, process, download, cancel, delete, expire, quota exceeded, mobile and anonymous/account paths.
- Security: authorization matrix, IDOR, rate limits, SSRF/egress checks, archive traversal/bomb, ZIP slip, malware scanner failure, fuzz parsers where feasible.
- Accessibility: automated checks plus keyboard and screen-reader review; automation alone is insufficient.
- Performance: upload throughput, queue latency, worker CPU/RAM/disk per tool, concurrency, failure recovery, deletion lag.
- SEO: canonical/sitemap/robots, server content, metadata uniqueness, structured data validity, mobile Core Web Vitals.

## Technical risks and mitigations

| Risk                          | Mitigation                                                                               |
| ----------------------------- | ---------------------------------------------------------------------------------------- |
| Lossy/incorrect conversions   | narrow tested edges, fixture corpus, disclose caveats, output validation                 |
| Processor vulnerabilities     | pinned versions, rapid patch process, sandbox, no egress, SBOM and scanning              |
| License or codec restrictions | build-specific license inventory and counsel review before commercial launch             |
| High office conversion cost   | defer, strict caps, dedicated workers, queue limits and paid quotas                      |
| Privacy failure/deletion lag  | explicit lifecycle, storage lifecycle backstop, reconciler, deletion alerts and runbooks |
| SEO thin pages                | editorial review, publish only useful supported tools, consolidate overlapping intent    |
| Storage/queue orphaning       | idempotent lifecycle transitions, reconciliation jobs, bounded retention                 |

## Future options

OCR, cloud import/export, batch processing, document templates, browser-only offline tools, multilingual UI, team workspaces, API access, enterprise retention controls, and integrations. Each requires separate privacy/security/cost review.
