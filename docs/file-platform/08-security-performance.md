# Security, Privacy, Performance and Operations

## Threat model and controls

Uploads are hostile input. Attackers may send mislabeled, malformed, oversized, polyglot, encrypted, decompression-bomb, parser-exploit, or resource-exhaustion files; abuse anonymous quotas; guess job IDs; or exploit processor/network access.

| Risk                        | Required control                                                                                                                             |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Type spoofing               | Extension allowlist + MIME hint + magic/signature + parser/probe; reject disagreement or route to safe validation                            |
| Malware/parser exploit      | AV scanning, patched pinned engines, unprivileged containers, seccomp/AppArmor where available, read-only root, no network egress            |
| Path traversal/archive bomb | Normalize and reject absolute/parent paths, symlinks and special files; cap entry count, nesting, expanded bytes, compression ratio and time |
| Resource denial             | Per-file and per-user size/page/duration limits; CPU, memory, wall-clock and scratch quotas; queue concurrency and IP/session rate limits    |
| Cross-user access           | Random job IDs are not authorization; ownership check every operation; short-lived signed URL scoped to exact object/method                  |
| Data exposure               | Private encrypted object storage; TLS; redact logs; minimal metadata; retention/deletion; no content analytics or training                   |
| Dangerous document features | Never execute macros/scripts; disable external links, embedded objects and active SVG; restrict office/Pandoc filters                        |
| ZIP/path output poisoning   | Server-generated filenames; safe `Content-Disposition`; output validation and sanitized archive entries                                      |
| Abuse/password bypass       | No cracking, DRM circumvention, or unauthenticated bulk endpoints; supplied-password operation only after policy review                      |

## Privacy and deletion

Proposed default: delete input, output, previews, multipart parts and temporary work files within 24 hours of job completion, or sooner when user requests deletion. Delete failed/cancelled data on a shorter schedule (target one hour). Keep only minimal job metadata for a documented period. The exact SLA and policy must be matched to bucket lifecycle, queue retries, backups, logs, replicas and legal obligations.

Deletion is an explicit state machine with retries and an auditable deletion event. MongoDB TTL is only metadata cleanup; it is asynchronous and cannot remove external object bytes. Run an object reconciler against expired records and orphan keys. Explain retention before upload and provide delete controls. Define legal hold/accounting exceptions for billing records separately.

## Browser vs server processing

Browser: small image resizing/conversion, JSON/YAML/CSV transformations, and PDF preview/page operations only when memory-safe; local processing offers privacy but has browser/device limits. Server workers: office conversion, large images, archive extraction, and costly PDF rendering. Always set browser size thresholds and provide a clear fallback, not a hang.

## Large files and scaling

- Direct-to-object-storage multipart uploads avoid API memory buffering; verify checksums and abort incomplete multipart uploads.
- Separate queues by processor/resource class. Autoscale workers from oldest queue age and resource saturation, with per-tool concurrency caps.
- Stream or use bounded scratch files; avoid loading large files entirely into memory. Reserve disk and enforce hard quotas.
- Retry only transient errors with exponential backoff and jitter; malformed input and unsupported formats are not retryable. Dead-letter after a small bounded attempt count.
- Cache only public metadata/static pages. Do not cache user file content in shared CDN caches. Signed URLs must bypass public caching.
- Track queue age, success/failure, duration, CPU/RAM, disk, storage growth, upload abandonment, deletion lag and cost per successful job. Alert on malware scanner unavailability and stop accepting uploads when validation is unhealthy.

## Limits to decide before launch

Set per-tool maximum upload bytes, output bytes, page count, pixels, archive entries/expanded bytes, duration, concurrent jobs, anonymous daily volume, and job retention based on benchmarked infrastructure. These are product and budget decisions; do not claim arbitrary “large files” until tested.
