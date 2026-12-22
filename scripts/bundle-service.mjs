// Bundle a backend service (API or worker) into plain ESM for production containers.
// Usage (from the service folder): node ../../scripts/bundle-service.mjs src/main.ts dist/main.mjs
// Workspace code (@filemora/*, the web app's src/) is bundled; npm packages stay external and
// are installed in the image (`pnpm deploy`). A sibling src/thread.ts becomes dist/thread.mjs.
import { existsSync } from "node:fs"
import path from "node:path"
import { build } from "esbuild"

const [entry, outfile] = process.argv.slice(2)
if (!entry || !outfile) throw new Error("Usage: bundle-service.mjs <entry> <outfile>")

const keepExternal = {
  name: "external-packages",
  setup(b) {
    // Bare imports are external, except our workspace packages and the web "@/" alias.
    b.onResolve({ filter: /^[^./]/ }, (args) => {
      if (
        args.path.startsWith("@filemora/") ||
        args.path.startsWith("@/") ||
        args.path.startsWith("node:")
      )
        return
      return { path: args.path, external: true }
    })
  },
}

const entries = [[entry, outfile]]
const thread = path.join(path.dirname(entry), "thread.ts")
if (existsSync(thread)) entries.push([thread, path.join(path.dirname(outfile), "thread.mjs")])

for (const [input, output] of entries) {
  await build({
    entryPoints: [input],
    outfile: output,
    bundle: true,
    platform: "node",
    target: "node22",
    format: "esm",
    sourcemap: true,
    tsconfig: path.resolve(import.meta.dirname, "../tsconfig.json"),
    plugins: [keepExternal],
    banner: {
      js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
    },
    logLevel: "warning",
  })
  console.log(`Bundled ${input} → ${output}`)
}
