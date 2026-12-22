"use client"

import { useCallback, useEffect, useState } from "react"
import type { MeResponse } from "@filemora/shared"
import { ACCOUNTS_ENABLED, getMe, isSignedIn } from "@/lib/api/account"
import { ApiError } from "@/lib/api/client-core"

export type AccountState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "error"; message: string }
  | { status: "ready"; me: MeResponse }

/** The signed-in account and today's usage, loaded from the API. */
export function useAccount() {
  const [state, setState] = useState<AccountState>({ status: "loading" })
  const load = useCallback(async () => {
    if (!ACCOUNTS_ENABLED || !isSignedIn()) return setState({ status: "signed-out" })
    try {
      setState({ status: "ready", me: await getMe() })
    } catch (error) {
      if (error instanceof ApiError && error.code === "UNAUTHORIZED")
        setState({ status: "signed-out" })
      else
        setState({
          status: "error",
          message: error instanceof ApiError ? error.message : "Couldn't load your account.",
        })
    }
  }, [])
  useEffect(() => {
    // Loading from an external system (the API) on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])
  return { state, reload: load }
}
