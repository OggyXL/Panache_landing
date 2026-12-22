import type { Metadata } from "next"
import { AccountPageLayout } from "@/components/account/AccountPageLayout"
import { VerifyEmail } from "@/components/account/AuthForms"
import { buildMetadata } from "@/lib/seo/metadata"

export const metadata: Metadata = buildMetadata({
  title: "Confirm your email",
  description: "Confirm the email address of your Filemora account.",
  path: "/verify-email",
  index: false,
})

export default function Page() {
  return (
    <AccountPageLayout
      title="Confirm your email"
      path="/verify-email"
      intro="Confirming your address lets you reset your password and buy a plan."
    >
      <VerifyEmail />
    </AccountPageLayout>
  )
}
