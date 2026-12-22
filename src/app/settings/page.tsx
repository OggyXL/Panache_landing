import type { Metadata } from "next"
import { AccountPageLayout } from "@/components/account/AccountPageLayout"
import { SettingsView } from "@/components/account/SettingsView"
import { buildMetadata } from "@/lib/seo/metadata"

export const metadata: Metadata = buildMetadata({
  title: "Settings",
  description: "Settings for your Filemora account.",
  path: "/settings",
  index: false,
})

export default function Page() {
  return (
    <AccountPageLayout
      title="Settings"
      path="/settings"
      intro="Privacy, password, billing and account deletion."
    >
      <SettingsView />
    </AccountPageLayout>
  )
}
