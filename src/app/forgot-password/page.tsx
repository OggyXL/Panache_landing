import type { Metadata } from "next"
import { AccountPageLayout } from "@/components/account/AccountPageLayout"
import { ForgotPasswordForm } from "@/components/account/AuthForms"
import { buildMetadata } from "@/lib/seo/metadata"

export const metadata: Metadata = buildMetadata({
  title: "Reset your password",
  description: "Reset the password of your Filemora account.",
  path: "/forgot-password",
  index: false,
})

export default function Page() {
  return (
    <AccountPageLayout
      title="Reset your password"
      path="/forgot-password"
      intro="Enter your account’s email and we’ll send you a link to choose a new password."
    >
      <ForgotPasswordForm />
    </AccountPageLayout>
  )
}
