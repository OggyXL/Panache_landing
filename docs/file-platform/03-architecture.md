# System Architecture

## Recommendation

Use Next.js App Router for the SEO site and interactive upload UI; introduce a separate Node.js REST API and isolated worker service when processing begins. Do not run CPU-intensive conversions in Next.js request handlers. MongoDB stores user/job metadata only; object storage holds temporary bytes. A queue decouples request latency from processing.

```mermaid
flowchart LR
  U[Browser] --> W[Next.js web / SEO pages]
  U -->|signed upload| O[(Private object storage)]
  W --> A[REST API]
  A --> M[(MongoDB metadata)]
  A --> Q[Job queue]
  Q --> R[Worker pool]
  R --> O
  R --> M
  U -->|status poll / SSE| A
  U -->|short-lived signed download| O
  A --> T[Telemetry / audit events]
```

## Upload and processing lifecycle

1. UI requests an upload intent with tool ID, declared name, size, and expected operation. API authenticates or creates a bounded anonymous session and checks quotas.
2. API returns a random object key and short-lived signed upload URL. Storage bucket is private, encrypted, and scoped to a per-job prefix. Multipart/chunked upload is enabled only above a configured threshold.
3. Completion callback or client confirmation marks object pending validation. A validator checks byte size, file signature, parser/probe result, extension consistency, and malware scan status. Client MIME type is informational only.
4. API creates an idempotent job and queue message. Worker claims it with a lease, downloads/streams input into isolated scratch space, applies CPU/memory/time limits and tool-specific policies, then validates the output by reopening/probing it.
5. Worker writes output to a distinct private object key, updates status/progress and minimal metadata, and removes scratch files. Retries are limited to transient failures and use a new isolated attempt directory.
6. Client polls initially; SSE can be added when connection scale and deployment behavior are proven. Terminal result endpoint mints a very short-lived download URL. API never proxies large file bytes.
7. Delete/expiry workflow removes input, output, multipart fragments, thumbnails, and derivative objects, then marks metadata expired/deleted. A periodic reconciler handles interrupted jobs and orphan objects.

## Processing states

`created → uploading → validating → queued → processing → succeeded | failed | cancelled → expired/deleted`. State updates are compare-and-set transitions. Progress is advisory; completed output validation determines success. A stuck lease is requeued once after cleanup; repeated failures are terminal and recorded with a stable public error code.

## Service boundaries

- Web: server-rendered product/tool content; client-side dropzone, options, progress and download interaction.
- API: auth/session, limits, upload intents, job lifecycle, metadata, user history, signed URLs and admin tool controls.
- Queue: durable, visibility-timeout/lease behavior, retry delay, dead-letter queue, per-tool concurrency.
- Workers: one runtime image per engine family, unprivileged user, read-only base filesystem, no arbitrary network access, scratch volume quotas.
- Storage: private S3-compatible object storage; lifecycle policies are a backstop, not the deletion mechanism.
- Database: MongoDB stores references and statuses, never file contents or extracted text by default.

## Failure handling and observability

Use stable error classes (`UNSUPPORTED_FORMAT`, `INVALID_FILE`, `LIMIT_EXCEEDED`, `PROCESSOR_TIMEOUT`, `PROCESSOR_FAILED`, `OUTPUT_INVALID`, `QUOTA_EXCEEDED`). Return actionable but non-sensitive messages. Log job ID, tool/version, duration, resource use, and error class; exclude filenames, file bytes, document text, signed URLs and secrets. Alert on queue age, failure rate, worker saturation, storage growth, deletion lag, and malware scanner failure.

## Deployment shape

Begin with one web/API deployment, managed MongoDB, private object storage, managed queue, and separate container workers in one region. Keep web/API stateless. Scale workers by queue depth and resource class. Maintain distinct queues and concurrency for image, PDF, office and archive jobs; never let a slow office job starve quick image jobs.

## Implementation (Phase 4)

Built as described, with two choices worth noting: the queue runs on MongoDB (leases via atomic `findOneAndUpdate`, retries, a dead-letter collection) so there is no extra service to operate, behind an interface that a managed queue can replace; and the job state machine omits `uploading`/`validating` for jobs, because a job is only created from files that are already uploaded and validated (files carry those states instead). See [infra/README.md](../../infra/README.md).
