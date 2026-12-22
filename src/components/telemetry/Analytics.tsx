import Script from "next/script"

const provider = process.env.NEXT_PUBLIC_ANALYTICS_PROVIDER
const src = process.env.NEXT_PUBLIC_ANALYTICS_SRC
const id = process.env.NEXT_PUBLIC_ANALYTICS_ID

/**
 * Loads a cookie-free analytics script (Plausible or Umami) when configured. With nothing
 * configured, nothing is loaded and no data is sent anywhere.
 */
export function Analytics() {
  if (!src || !id) return null
  if (provider === "plausible")
    return <Script src={src} data-domain={id} strategy="afterInteractive" />
  if (provider === "umami")
    return <Script src={src} data-website-id={id} strategy="afterInteractive" />
  return null
}
