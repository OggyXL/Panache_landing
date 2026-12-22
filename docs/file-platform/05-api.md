# REST API Outline

Base path `/api/v1`. JSON errors use `{ "error": { "code": "...", "message": "...", "requestId": "..." } }`. All endpoints enforce request size, schema validation, rate limits, and authorization. Signed storage URLs are single-purpose and short-lived.

| Method / endpoint                                  | Purpose and request                                             | Success                                                   | Auth / main errors                                       |
| -------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------- |
| `POST /auth/register`                              | email, password; validate policy and abuse controls             | `201 {user}`                                              | Public; `409`, `422`, `429`                              |
| `POST /auth/login`                                 | credentials                                                     | `200 {user, session}`                                     | Public; generic `401`, `429`                             |
| `POST /auth/logout`                                | revoke current session                                          | `204`                                                     | Session; `401`                                           |
| `GET /me`                                          | current user, plan and usage summary                            | `200 {user, usage}`                                       | Session; `401`                                           |
| `POST /uploads`                                    | `{toolId, name, size, declaredMime, idempotencyKey}`            | `201 {fileId, uploadUrl, headers, expiresAt, multipart?}` | Session or anonymous token; `413`, `415`, `429`, `422`   |
| `POST /uploads/{fileId}/complete`                  | multipart completion data or upload confirmation                | `202 {fileId, state:"validating"}`                        | Own file; `404`, `409`, `413`                            |
| `GET /tools`                                       | optional category filter                                        | `200 {tools:[enabled public metadata]}`                   | Public                                                   |
| `POST /jobs`                                       | `{toolId, inputFileIds, outputFormat, options, idempotencyKey}` | `202 {jobId,status, statusUrl}`                           | Session; `400`, `403`, `409`, `413`, `415`, `422`, `429` |
| `GET /jobs/{jobId}`                                | status and sanitized progress                                   | `200 {jobId,status,progress?,error?,result?}`             | Owner/session; `404`, `410`                              |
| `POST /jobs/{jobId}/cancel`                        | request cancellation                                            | `202 {jobId,status:"cancelling"}`                         | Owner; `404`, `409`                                      |
| `POST /jobs/{jobId}/download`                      | mint output download URL                                        | `200 {url, expiresAt, fileName}`                          | Owner; `404`, `409`, `410`                               |
| `DELETE /files/{fileId}`                           | remove input/output and revoke access                           | `202 {deleted:true}`                                      | Owner; `404`, `410`                                      |
| `GET /history?cursor=&limit=`                      | paginated metadata history                                      | `200 {items,nextCursor}`                                  | Session; `401`, `422`                                    |
| `DELETE /history`                                  | clear history and linked temporary files                        | `202 {deletionRequestId}`                                 | Session; `401`                                           |
| `GET /usage`                                       | current quota and reset                                         | `200 {limits,used,resetAt}`                               | Session/anonymous token                                  |
| `GET /plans`                                       | public plan catalog                                             | `200 {plans}`                                             | Public                                                   |
| `POST /subscriptions/checkout`                     | `{planCode,returnUrl}`                                          | `201 {checkoutUrl}`                                       | Session; `403`, `422`, provider errors                   |
| `POST /webhooks/payments/{provider}`               | provider-signed event                                           | `204`                                                     | Signature verified; replay-safe                          |
| `GET /admin/tools` / `PATCH /admin/tools/{toolId}` | inspect/update enablement, caps, processor version              | `200`                                                     | Admin role; audit logged                                 |

## Contract requirements

- Upload intent rejects oversized or disabled tools before bytes are sent. Object keys are generated by the server.
- `POST /jobs` requires completed validation; accepted formats are derived from server-side tool metadata, not client-supplied MIME alone.
- Idempotency keys have bounded length and scope, and return the original job for retries.
- Use cursor pagination and hard maximum limits; avoid arbitrary sort fields.
- Download endpoint checks owner, job success, expiry, and file state before minting a URL. `Content-Disposition` uses sanitized filename.
- Public error messages never include filesystem paths, stack traces, parser internals or secret-bearing URLs.
- Payment webhooks validate signatures, timestamps and idempotency before mutation. Never treat a browser redirect as payment confirmation.
