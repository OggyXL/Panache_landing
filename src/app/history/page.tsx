import type { Metadata } from "next"
import { AccountPageLayout } from "@/components/account/AccountPageLayout"
import { HistoryView } from "@/components/account/HistoryView"
import { buildMetadata } from "@/lib/seo/metadata"

export const metadata: Metadata = buildMetadata({
  title: "History",
  description: "Your Filemora processing history.",
  path: "/history",
  index: false,
})

export default function Page() {
  return (
    <AccountPageLayout
      title="History"
      path="/history"
      intro="What you’ve processed on our servers, without file names or contents."
    >
      <HistoryView />
    </AccountPageLayout>
  )
}
