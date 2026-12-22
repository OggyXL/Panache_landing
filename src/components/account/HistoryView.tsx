"use client"

import { useCallback, useEffect, useState } from "react"
import type { HistoryItem } from "@filemora/shared"
import { clearHistory, getHistory } from "@/lib/api/account"
import { formatBytes } from "@/lib/files/format-bytes"
import { getToolById } from "@/tools/registry"
import { AccountGate, AccountNav } from "./AccountGate"
import { FormMessage, messageOf } from "./forms"

const STATUS: Record<HistoryItem["status"], string> = {
  succeeded: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
}

function HistoryList({ keepHistory }: { keepHistory: boolean }) {
  const [items, setItems] = useState<HistoryItem[]>([])
  const [cursor, setCursor] = useState<string | undefined>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)

  const load = useCallback(async (after?: string) => {
    setLoading(true)
    try {
      const page = await getHistory(after)
      setItems((current) => (after ? [...current, ...page.items] : page.items))
      setCursor(page.nextCursor)
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  async function clear() {
    setError(null)
    try {
      const result = await clearHistory()
      setItems([])
      setCursor(undefined)
      setConfirming(false)
      setNotice(
        `History cleared${result.filesDeleted ? `, and ${result.filesDeleted} stored file${result.filesDeleted === 1 ? "" : "s"} deleted` : ""}.`,
      )
    } catch (e) {
      setError(messageOf(e))
    }
  }

  return (
    <section className="account-card" aria-labelledby="history-heading">
      <h2 id="history-heading">Processing history</h2>
      <p className="account-muted">
        Large files processed on our servers while you were signed in. We keep only the tool, the
        outcome, sizes and time: never file names or contents.
        {!keepHistory && " History is turned off in Settings, so new jobs aren't recorded."}
      </p>
      <FormMessage error={error} success={notice} />
      {items.length > 0 ? (
        <div className="history-table-wrap">
          <table className="history-table">
            <caption className="sr-only">Your processing history, newest first</caption>
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Tool</th>
                <th scope="col">Result</th>
                <th scope="col">Files</th>
                <th scope="col">In → out</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    {new Date(item.createdAt).toLocaleString([], {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </td>
                  <td>{getToolById(item.toolId)?.name ?? item.toolId}</td>
                  <td>
                    <span className={`history-status history-${item.status}`}>
                      {STATUS[item.status]}
                    </span>
                  </td>
                  <td>{item.fileCount}</td>
                  <td>
                    {formatBytes(item.inputBytes)}
                    {item.outputBytes > 0 && ` → ${formatBytes(item.outputBytes)}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        !loading && <p>Nothing here yet.</p>
      )}
      {loading && <p role="status">Loading…</p>}
      <div className="account-actions">
        {cursor && !loading && (
          <button type="button" className="button-secondary" onClick={() => void load(cursor)}>
            Show more
          </button>
        )}
        {confirming ? (
          <>
            <p>
              Clear all history and delete every file still stored for your account? This can’t be
              undone.
            </p>
            <button type="button" className="button-danger" onClick={() => void clear()}>
              Yes, clear history
            </button>
            <button type="button" className="button-secondary" onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </>
        ) : (
          <button type="button" className="button-secondary" onClick={() => setConfirming(true)}>
            Clear history
          </button>
        )}
      </div>
    </section>
  )
}

export function HistoryView() {
  return (
    <AccountGate path="/history">
      {(me) => (
        <div className="account-page">
          <AccountNav current="history" />
          <HistoryList keepHistory={me.user.preferences.keepHistory} />
        </div>
      )}
    </AccountGate>
  )
}
