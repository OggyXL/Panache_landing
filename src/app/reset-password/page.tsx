import type { Metadata } from "next"
import { AccountPageLayout } from "@/components/account/AccountPageLayout"
import { ResetPasswordForm } from "@/components/account/AuthForms"
import { buildMetadata } from "@/lib/seo/metadata"

export const metadata: Metadata = buildMetadata({
  title: "Choose a new password",
  description: "Choose a new password for your Filemora account.",
  path: "/reset-password",
  index: false,
})

export default function Page() {
  return (
    <AccountPageLayout
      title="Choose a new password"
      path="/reset-password"
      intro="Setting a new password signs you out on every device."
    >
      <ResetPasswordForm />
    </AccountPageLayout>
  )
}
