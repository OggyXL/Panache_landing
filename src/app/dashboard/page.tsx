import type { Metadata } from "next"
import { AccountPageLayout } from "@/components/account/AccountPageLayout"
import { Dashboard } from "@/components/account/Dashboard"
import { buildMetadata } from "@/lib/seo/metadata"

export const metadata: Metadata = buildMetadata({
  title: "Your account",
  description: "Your Filemora account overview.",
  path: "/dashboard",
  index: false,
})

export default function Page() {
  return (
    <AccountPageLayout
      title="Your account"
      path="/dashboard"
      intro="Your plan and today’s large-file usage."
    >
      <Dashboard />
    </AccountPageLayout>
  )
}
