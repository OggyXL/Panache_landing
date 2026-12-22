import type { Metadata } from "next"
import { AccountPageLayout } from "@/components/account/AccountPageLayout"
import { LoginForm } from "@/components/account/AuthForms"
import { buildMetadata } from "@/lib/seo/metadata"

export const metadata: Metadata = buildMetadata({
  title: "Sign in",
  description: "Sign in to your Filemora account.",
  path: "/login",
  index: false,
})

export default function Page() {
  return (
    <AccountPageLayout
      title="Sign in"
      path="/login"
      intro="Sign in to see your history and usage on every device."
    >
      <LoginForm />
    </AccountPageLayout>
  )
}
