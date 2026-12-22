# Backend infrastructure (Phase 4)

How the API, workers and storage fit together, and what to configure before going live.
Architecture and rules: [docs/file-platform/03-architecture.md](../docs/file-platform/03-architecture.md),
[05-api.md](../docs/file-platform/05-api.md), [08-security-performance.md](../docs/file-platform/08-security-performance.md).

## Packages

| Path              | What it is                                                                                   |
| ----------------- | -------------------------------------------------------------------------------------------- |
| `packages/shared` | Job/file states, stable error codes, API request/response schemas (also used by the web app) |
| `packages/server` | Config, MongoDB/in-memory store, S3/local storage, MongoDB/in-memory queue, ClamAV, services |
| `apps/api`        | REST API `/api/v1` (Fastify), janitor runner, `dev:all` development process                  |
| `workers/image`   | Sharp worker: large images, AVIF/TIFF output; also validates uploads                         |
| `workers/pdf`     | pdf-lib worker: the browser PDF tools for large documents; also validates uploads            |

The tools themselves are not duplicated: workers reuse the tested processors and planners in
`src/tools/`, and server limits live in the tool registry (`server` on each tool).

## Running it

**Development, no external services** (in-memory database and queue, files on disk):

```bash
pnpm --filter @filemora/api dev:all     # API on :8080 with both workers and the janitor
NEXT_PUBLIC_API_URL=http://localhost:8080 pnpm dev
```

**Full stack** (MongoDB, MinIO, ClamAV, separate containers):

```bash
cp .env.server.example .env.server       # fill in SIGNING_SECRET, ADMIN_TOKEN, S3_SECRET_ACCESS_KEY
docker compose up --build
```

Separately, each service runs with `pnpm --filter <package> dev` (API, workers) or
`pnpm --filter @filemora/api janitor`, given a real database and queue.

## Environments and secrets

`APP_ENV` is `development`, `staging` or `production`. Outside development the services refuse to
start with in-memory drivers, local storage, the default signing secret, or no malware scanner
(unless `ALLOW_UNSCANNED_UPLOADS=true` is set knowingly). Keep secrets in the platform's secret
manager (Vercel/Render/Fly/AWS Secrets Manager); never commit `.env.server`. Use separate
databases, buckets and tokens per environment.

## Connecting the real services

1. **MongoDB** (for example MongoDB Atlas): set `DATABASE_DRIVER=mongodb`, `DATABASE_URL`,
   `DATABASE_NAME`. Collections and indexes are created on start-up. `QUEUE_DRIVER=mongodb`
   uses the same database for the job queue (leases, retries, dead letters in `queueDeadLetters`).
2. **Object storage** (S3, R2, MinIO, B2): set `STORAGE_DRIVER=s3` and the `S3_*` values. The bucket must:
   - block all public access, with encryption at rest;
   - allow `PUT` and `GET` from the web origin (CORS), with `Content-Type` and `Content-Length` headers;
   - have a lifecycle rule deleting `input/` and `output/` objects after 2 days and aborting
     incomplete multipart uploads after 1 day. This is only a backstop: the janitor deletes
     files 24 h after success and 1 h after failure.

   ```json
   [
     {
       "AllowedOrigins": ["https://filemora.vercel.app"],
       "AllowedMethods": ["PUT", "GET"],
       "AllowedHeaders": ["Content-Type", "Content-Length"],
       "MaxAgeSeconds": 600
     }
   ]
   ```

3. **ClamAV**: run `clamav/clamav` (clamd on port 3310, signatures kept fresh by freshclam) and set
   `MALWARE_SCANNER=clamav`, `CLAMAV_HOST`, `CLAMAV_PORT`. If the scanner is down, uploads stay
   in validation and retry; they are never accepted unscanned.
4. **Web app**: set `NEXT_PUBLIC_API_URL` (and `NEXT_PUBLIC_STORAGE_ORIGIN` if uploads go straight
   to a different host) so the CSP allows them and large files are offered server processing.

## Accounts, history and billing (Phase 5)

Accounts are optional: anonymous use never needs one. They're off in staging and production
until you turn them on.

1. **Same site:** serve the API on a subdomain of the website (for example `api.filemora.com`
   for `filemora.com`). Account sessions are `HttpOnly`, `SameSite=Lax` cookies scoped to
   `/api/v1`. Browsers block cookies from a different site, so a separate domain won't work.
   `WEB_ORIGIN` must list the website's origin: changes made with the cookie must come from it
   (an extra protection against cross-site request forgery).
2. **Email:** set `EMAIL_DRIVER=smtp`, `SMTP_URL` (any provider: Postmark, SES, Resend,
   Mailgun…) and `EMAIL_FROM`, plus `WEB_PUBLIC_URL` for the links. Set up SPF, DKIM and DMARC for
   the sending domain. Emails are plain text, with no tracking.
3. **Turn on:** set `ACCOUNTS_ENABLED=true` on the API and `NEXT_PUBLIC_ACCOUNTS_ENABLED=true` on
   the website.
4. **Stripe (optional):**
   - Create a Pro product with a monthly (and optionally yearly) price, and set
     `STRIPE_PRICE_PRO_MONTH` / `STRIPE_PRICE_PRO_YEAR`, and `STRIPE_SECRET_KEY`.
   - Add a webhook endpoint `https://<api>/api/v1/webhooks/payments/stripe` for
     `checkout.session.completed`, `customer.subscription.created`, `.updated`, `.deleted`,
     `invoice.paid` and `invoice.payment_failed`, and set `STRIPE_WEBHOOK_SECRET`.
   - Turn on the customer portal (Settings → Billing → Customer portal) with cancellation and
     payment-method updates.
   - Set `BILLING_PROVIDER=stripe` on the API, and on the website `NEXT_PUBLIC_BILLING_ENABLED=true`
     plus `NEXT_PUBLIC_PRO_PRICE_MONTH_LABEL` (for example `$9 / month`).
   - Test with Stripe test keys and the Stripe CLI (`stripe listen --forward-to …`) before
     using live keys.

How it stays correct:

- **Passwords:** hashed with scrypt (OWASP parameters). Common passwords are refused.
- **Sign-in:** one generic error for a wrong email or password. Rate limits apply per IP and
  per account (10 failures in 15 minutes).
- **Email links:** single-use and expiring (24 h to verify, 1 h to reset). The token travels in
  the URL fragment, so it never reaches server logs. A reset signs out every device.
- **Quota:** counted atomically. A conditional increment adds only if the total stays within
  the limit, and each input file is claimed by exactly one job. Run
  `TEST_DATABASE_URL=mongodb://… pnpm test` against a disposable MongoDB to check this on
  MongoDB itself.
- **Plan changes:** only from verified webhooks and reconciliation, never from the browser
  returning from checkout:
  - Webhooks are checked for signature and a 5-minute timestamp window.
  - Each event ID is processed once.
  - The plan is always re-read from Stripe, so a duplicate, late or out-of-order event can't
    set a wrong plan.
  - Each run, the janitor re-checks every Stripe customer not checked in the last 6 hours, so
    a missed webhook corrects itself.
- **History:** stores the tool, outcome, sizes and timing only, never names or contents. It's
  kept 30 days (free) or 365 days (Pro). "Clear history" also deletes every stored file of the
  account.
- **Account deletion:**
  1. Cancels Stripe subscriptions and deletes the Stripe customer first. If that fails,
     nothing is deleted, so the user can retry.
  2. Then deletes files (bytes first), jobs, history, sessions, tokens and the account.
  3. Payment records stay for accounting. They hold no email, only the deleted account's ID.

## Office conversion (Phase 6)

**Tools:**

- To PDF: DOCX, ODT, PPTX, ODP, XLSX and ODS.
- To CSV: XLSX and ODS.
- CSV → XLSX runs in the browser and needs nothing here.

**Turn it on:**

1. Build and run the office worker: `docker build -f Dockerfile.office -t filemora-worker-office .`
   (or the `worker-office` service in `docker-compose.yml`). The image has LibreOffice without
   Java or a desktop UI, plus metric-compatible fonts.
2. Set `OFFICE_TOOLS_ENABLED=true` on the API (and the worker image already has it).
3. Set `NEXT_PUBLIC_OFFICE_TOOLS=true` on the website and redeploy it. The pages go live and
   are added to the sitemap.

**Each conversion runs:**

- in its own LibreOffice process, with a fresh, hardened profile: macros disabled, linked
  files and images blocked, links never updated, formulas never recalculated;
- in its own process group, killed on timeout, with an address-space cap (`JOB_MEMORY_MB`) and
  a minimal environment;
- on the `backend` network, with no internet;
- after the file passes a check of its ZIP structure.

Tests and measurements are in `docs/file-platform/10-technical-validation.md`.

**Scaling:** about 1.5 CPU-seconds and about 220 MB for a typical document. Run
`WORKER_CONCURRENCY=2` per 4 GB container, and add containers when the `office` queue's
`oldestAgeMs` in `/api/v1/admin/metrics` stays above a minute.

**Rollback:**

- One tool: `PATCH /api/v1/admin/tools/docx-to-pdf {"enabled": false}`, with no deploy.
- All office tools: `OFFICE_TOOLS_ENABLED=false`.
- Pages: `NEXT_PUBLIC_OFFICE_TOOLS=false`.

**Upgrading LibreOffice or fonts:**

1. Run `pnpm fixtures:office` with the new version.
2. Review the renders in `tests/fixtures/office/golden`, then commit them.
3. The visual comparison only runs against renders made with the same LibreOffice version.

## Job lifecycle and deletion

`created → queued → processing → succeeded | failed | cancelled → expired/deleted`, every change
a compare-and-set. Workers lease a message, run the processor in a worker thread with
`JOB_MEMORY_MB` heap and `JOB_TIMEOUT_MS`, reopen outputs before success, and always remove their
scratch directory. Transient failures retry with backoff up to `JOB_MAX_ATTEMPTS`, then dead-letter.

The janitor (`dist/janitor.mjs`, every `JANITOR_INTERVAL_MS`) expires finished jobs and deletes
their files, deletes abandoned and rejected uploads, requeues jobs from crashed workers, and
removes stored objects with no record (older than 48 h).

## Worker isolation

Containers run as an unprivileged user with a read-only filesystem, all capabilities dropped,
no new privileges, CPU and memory limits, and scratch space on a size-limited tmpfs. Workers are
only on the internal `backend` network: they reach MongoDB, storage and ClamAV, but not the
internet. In Kubernetes, use a NetworkPolicy with the same effect and a seccomp profile.

## Monitoring and alerts

`GET /api/v1/admin/metrics` (with `ADMIN_TOKEN`) returns queue depth, oldest message age and
dead-letter count per queue, jobs by status, files pending deletion and deletion lag.
`GET /readyz` checks the database, storage and scanner. Logs are JSON, without file names.
Suggested alerts:

| Signal                       | Alert when                                  |
| ---------------------------- | ------------------------------------------- |
| Queue oldest age (image/pdf) | > 2 minutes for 5 minutes                   |
| Dead letters                 | any increase                                |
| Failure rate                 | `failed` > 10% of finished jobs over 15 min |
| Deletion lag                 | > 30 minutes                                |
| Storage growth               | bucket size up > 50% day over day           |
| `/readyz`                    | non-200 for 2 minutes (scanner included)    |

## Admin kill switch

```bash
curl -X PATCH "$API/api/v1/admin/tools/merge-pdf" -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" -d '{"enabled": false}'
```

Limits can be lowered the same way (`{"limits": {"maxBytes": 104857600}}`), never raised above
the registry's server limits. Every change is written to `auditEvents`.

## Load testing

`infra/load/jobs.k6.js` runs the full upload → job → download flow. Run it against staging
before publishing limits:

```bash
k6 run -e API=https://api-staging.example.com -e VUS=20 infra/load/jobs.k6.js
```

Raise `SERVER_LIMITS` in `src/tools/registry.ts` only to what staging handles with queue age
and memory inside the alert thresholds.
