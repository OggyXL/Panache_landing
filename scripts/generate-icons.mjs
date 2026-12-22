// Renders src/app/icon.svg into the PNG icons used by the manifest, iOS and structured data.
// Run after changing the icon: node scripts/generate-icons.mjs
import { readFile, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const sharp = require(require.resolve("sharp", { paths: [require.resolve("next")] }))

const svg = await readFile(new URL("../src/app/icon.svg", import.meta.url))
const out = (path) => new URL(`../${path}`, import.meta.url)

async function square(size, path) {
  await writeFile(out(path), await sharp(svg, { density: 600 }).resize(size, size).png().toBuffer())
}

await square(192, "public/icon-192.png")
await square(512, "public/icon-512.png")
await square(512, "public/logo-512.png")
await square(180, "src/app/apple-icon.png")

// Maskable: the icon inside the 80% safe zone, on the brand color.
const inner = await sharp(svg, { density: 600 }).resize(400, 400).png().toBuffer()
await writeFile(
  out("public/icon-maskable-512.png"),
  await sharp({ create: { width: 512, height: 512, channels: 4, background: "#5b52df" } })
    .composite([{ input: inner, gravity: "center" }])
    .png()
    .toBuffer(),
)
console.log("Icons written.")
