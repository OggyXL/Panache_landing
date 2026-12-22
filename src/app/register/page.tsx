import type { Metadata } from "next"
import { AccountPageLayout } from "@/components/account/AccountPageLayout"
import { RegisterForm } from "@/components/account/AuthForms"
import { buildMetadata } from "@/lib/seo/metadata"

export const metadata: Metadata = buildMetadata({
  title: "Create an account",
  description: "Create a free Filemora account for processing history and higher daily limits.",
  path: "/register",
  index: false,
})

export default function Page() {
  return (
    <AccountPageLayout
      title="Create an account"
      path="/register"
      intro="Optional and free. Every tool also works without one."
    >
      <RegisterForm />
    </AccountPageLayout>
  )
}
