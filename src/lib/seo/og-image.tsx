import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"
import { SITE_NAME, SITE_URL } from "@/config/site"
import type { Category } from "@/tools/types"

/**
 * Link-preview cards (Open Graph / Twitter) for WhatsApp, Slack, Discord, LinkedIn, X,
 * iMessage, Telegram and Facebook. 1200×630 PNG, kept well under WhatsApp's ~300 KB limit.
 */
export const OG_SIZE = { width: 1200, height: 630 }
export const OG_CONTENT_TYPE = "image/png"

// The app icon (src/app/icon.svg), inlined so image generation needs no network access.
const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><defs><linearGradient id="t" x1="7" y1="5" x2="58" y2="62" gradientUnits="userSpaceOnUse"><stop stop-color="#6366F1"/><stop offset="1" stop-color="#2563EB"/></linearGradient><linearGradient id="p" x1="17" y1="10" x2="47" y2="53" gradientUnits="userSpaceOnUse"><stop stop-color="#fff"/><stop offset="1" stop-color="#E0F2FE"/></linearGradient></defs><rect x="2" y="2" width="60" height="60" rx="19" fill="url(#t)"/><path d="M21 10h14l11 11v28a5 5 0 0 1-5 5H21a5 5 0 0 1-5-5V15a5 5 0 0 1 5-5Z" fill="url(#p)"/><path d="M35 10v9a2 2 0 0 0 2 2h9" fill="#BFDBFE"/><path d="M22 31h19l-5-5m5 5-5 5M42 41H23l5-5m-5 5 5 5" stroke="#4F46E5" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="m49 9 1.2 3.1L53 13l-2.8 1-1.2 3-1-3-3-1 3-1 1-3Z" fill="#FDE68A"/></svg>`
const ICON_DATA_URI = `data:image/svg+xml;base64,${Buffer.from(ICON_SVG).toString("base64")}`

/** Background wash and accent per category tint, matching the site's category cards. */
const TINTS: Record<Category["tint"] | "brand", { from: string; to: string; accent: string }> = {
  brand: { from: "#f5f3ff", to: "#e0f2fe", accent: "#5b52df" },
  lavender: { from: "#f5f3ff", to: "#ede9fe", accent: "#6d28d9" },
  peach: { from: "#fff7ed", to: "#ffedd5", accent: "#c2410c" },
  mint: { from: "#ecfdf5", to: "#d1fae5", accent: "#047857" },
  lime: { from: "#f7fee7", to: "#ecfccb", accent: "#4d7c0f" },
  blue: { from: "#eff6ff", to: "#dbeafe", accent: "#1d4ed8" },
  pink: { from: "#fdf2f8", to: "#fce7f3", accent: "#be185d" },
}

// Geist (SIL Open Font License, see src/assets/fonts/OFL-Geist.txt). Loaded once per process.
let fontsPromise: Promise<{ name: string; data: Buffer; weight: 400 | 600 | 700 }[]> | undefined
function loadFonts() {
  fontsPromise ??= Promise.all(
    (
      [
        ["Geist-Regular.ttf", 400],
        ["Geist-SemiBold.ttf", 600],
        ["Geist-Bold.ttf", 700],
      ] as const
    ).map(async ([file, weight]) => ({
      name: "Geist",
      data: await readFile(join(process.cwd(), "src/assets/fonts", file)),
      weight,
    })),
  )
  return fontsPromise
}

type OgCard = {
  /** Small label above the title, e.g. "PDF tools". */
  eyebrow?: string
  title: string
  subtitle?: string
  /** Short chips along the bottom, e.g. ["Free", "No upload"]. */
  badges?: string[]
  /** File formats in and out, drawn as "JSON ↓ YAML" on the right. */
  flow?: { from: string[]; to: string[] }
  tint?: Category["tint"]
}

function FormatChip({ label, accent, solid }: { label: string; accent: string; solid?: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minWidth: 170,
        padding: "18px 28px",
        borderRadius: 22,
        fontSize: 36,
        fontWeight: 700,
        letterSpacing: -0.5,
        color: solid ? "#ffffff" : accent,
        background: solid ? accent : "#ffffff",
        border: `3px solid ${accent}`,
        boxShadow: "0 10px 30px rgba(30, 27, 75, 0.12)",
      }}
    >
      {label}
    </div>
  )
}

/** A branded 1200×630 share card. */
export async function renderOgImage({ eyebrow, title, subtitle, badges = [], flow, tint }: OgCard) {
  const host = new URL(SITE_URL).host
  const colors = TINTS[tint ?? "brand"]

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "60px 72px",
        background: `linear-gradient(135deg, ${colors.from} 0%, #ffffff 55%, ${colors.to} 100%)`,
        color: "#172554",
        fontFamily: "Geist",
        position: "relative",
      }}
    >
      {/* Accent bar along the top edge. */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: 1200,
          height: 12,
          background: `linear-gradient(90deg, #6366f1, ${colors.accent}, #2563eb)`,
        }}
      />

      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders plain img */}
        <img src={ICON_DATA_URI} width={68} height={68} alt="" />
        <div style={{ fontSize: 38, fontWeight: 700, letterSpacing: -1 }}>{SITE_NAME}</div>
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div
          style={{ display: "flex", flexDirection: "column", gap: 16, width: flow ? 720 : 1050 }}
        >
          {eyebrow && (
            <div
              style={{
                fontSize: 26,
                fontWeight: 600,
                color: colors.accent,
                textTransform: "uppercase",
                letterSpacing: 2,
              }}
            >
              {eyebrow}
            </div>
          )}
          <div
            style={{
              fontSize: title.length > 34 ? 62 : 80,
              fontWeight: 700,
              lineHeight: 1.04,
              letterSpacing: -2.5,
            }}
          >
            {title}
          </div>
          {subtitle && (
            <div style={{ fontSize: 28, color: "#475569", lineHeight: 1.4 }}>{subtitle}</div>
          )}
        </div>

        {flow && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
            {flow.from.slice(0, 2).map((label) => (
              <FormatChip key={`in-${label}`} label={label} accent={colors.accent} />
            ))}
            <div style={{ fontSize: 46, fontWeight: 700, color: colors.accent, lineHeight: 1 }}>
              ↓
            </div>
            {flow.to.slice(0, 2).map((label) => (
              <FormatChip key={`out-${label}`} label={label} accent={colors.accent} solid />
            ))}
          </div>
        )}
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: 12 }}>
          {badges.map((badge) => (
            <div
              key={badge}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "10px 22px",
                borderRadius: 999,
                background: "#ffffff",
                border: "2px solid #e2e8f0",
                fontSize: 23,
                fontWeight: 600,
                color: "#334155",
              }}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                  d="M5 12.5l4.5 4.5L19 7.5"
                  stroke={colors.accent}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {badge}
            </div>
          ))}
        </div>
        <div style={{ fontSize: 25, fontWeight: 600, color: colors.accent }}>{host}</div>
      </div>
    </div>,
    { ...OG_SIZE, fonts: await loadFonts() },
  )
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  const lastSpace = cut.lastIndexOf(" ")
  return `${(lastSpace > max / 2 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:]+$/, "")}…`
}
