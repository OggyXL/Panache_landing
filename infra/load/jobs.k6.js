// k6 load test: session → upload intent → PUT to signed URL → complete → job → poll → download.
// k6 run -e API=http://localhost:8080 -e VUS=10 -e DURATION=2m infra/load/jobs.k6.js
import http from "k6/http"
import { check, sleep } from "k6"
import { Trend } from "k6/metrics"

const API = `${__ENV.API || "http://localhost:8080"}/api/v1`
const jobSeconds = new Trend("job_seconds")

export const options = {
  vus: Number(__ENV.VUS || 5),
  duration: __ENV.DURATION || "1m",
  thresholds: { http_req_failed: ["rate<0.02"], job_seconds: ["p(95)<30"] },
}

// A small valid PDF (one blank page).
const PDF =
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
  "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 300]>>endobj\n" +
  "xref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000052 00000 n \n0000000101 00000 n \n" +
  "trailer<</Size 4/Root 1 0 R>>\nstartxref\n167\n%%EOF"

const json = (token) => ({
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
})
const key = () => `k6-${__VU}-${__ITER}-${Date.now()}`

export default function loadTest() {
  const { token } = http.post(`${API}/sessions`).json()
  const intent = http.post(
    `${API}/uploads`,
    JSON.stringify({
      toolId: "rotate-pdf",
      name: "load.pdf",
      size: PDF.length,
      idempotencyKey: key(),
    }),
    json(token),
  )
  check(intent, { "upload intent 201": (r) => r.status === 201 })
  const { fileId, uploadUrl, headers } = intent.json()
  check(http.put(uploadUrl, PDF, { headers }), { "upload 200": (r) => r.status === 200 })
  http.post(`${API}/uploads/${fileId}/complete`, null, json(token))

  for (
    let i = 0;
    i < 60 && http.get(`${API}/files/${fileId}`, json(token)).json("state") === "validating";
    i++
  )
    sleep(0.5)

  const started = Date.now()
  const job = http.post(
    `${API}/jobs`,
    JSON.stringify({
      toolId: "rotate-pdf",
      inputFileIds: [fileId],
      options: {},
      idempotencyKey: key(),
    }),
    json(token),
  )
  check(job, { "job 202": (r) => r.status === 202 })
  let status = job.json("status")
  for (let i = 0; i < 120 && (status === "queued" || status === "processing"); i++) {
    sleep(0.5)
    status = http.get(`${API}/jobs/${job.json("jobId")}`, json(token)).json("status")
  }
  jobSeconds.add((Date.now() - started) / 1000)
  check(status, { "job succeeded": (s) => s === "succeeded" })
}
