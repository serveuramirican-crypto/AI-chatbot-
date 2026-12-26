"use client"

import { useState } from "react"
import { Activity, Wrench, MessageSquare, ShoppingBag, CheckCircle2, XCircle, ArrowLeft } from "lucide-react"
import { AnalyticsShell } from "@/components/analytics/AnalyticsShell"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

export default function AnalyticsActivityPage() {
  const [selectedSession, setSelectedSession] = useState<string | null>(null)
  const [detail, setDetail] = useState<any>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  const openSession = async (sessionId: string, shop: string, range: string) => {
    setSelectedSession(sessionId)
    setLoadingDetail(true)
    try {
      const qs = new URLSearchParams({
        section: "5",
        shop,
        range,
        sessionId,
      })
      const res = await fetch(`/api/analytics/dashboard?${qs.toString()}`)
      const json = await res.json()
      setDetail(json.data?.detail || null)
    } finally {
      setLoadingDetail(false)
    }
  }

  return (
    <AnalyticsShell
      section={5}
      title="Agent Activity"
      arabicTitle="نشاط الوكيل"
      question="What exactly did the agent do with each customer? — شنو دار الوكيل بالضبط مع كل زبون؟"
    >
      {({ data, loading, shop, range }) => {
        const sessions = data?.sessions || []

        if (selectedSession) {
          return (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelectedSession(null)
                    setDetail(null)
                  }}
                  className="gap-1.5"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Sessions
                </Button>
                <span className="text-xs font-mono text-gray-500">
                  Session: {selectedSession}
                </span>
              </div>

              {loadingDetail || !detail ? (
                <div className="py-12 text-center text-sm text-gray-400">
                  Loading session timeline & logs...
                </div>
              ) : (
                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Transcript */}
                  <Card className="border-gray-200/80 shadow-xs">
                    <CardHeader>
                      <CardTitle className="text-base font-semibold flex items-center gap-2">
                        <MessageSquare className="h-4 w-4 text-blue-600" />
                        Conversation Transcript
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 max-h-[480px] overflow-y-auto">
                      {detail.messages.length === 0 ? (
                        <p className="text-sm text-gray-400">No messages recorded.</p>
                      ) : (
                        detail.messages.map((m: any) => (
                          <div
                            key={m.message_id}
                            className={`rounded-lg p-3 text-sm ${
                              m.role === "user"
                                ? "bg-blue-50 text-blue-950 ml-8"
                                : "bg-gray-50 text-gray-900 mr-8"
                            }`}
                          >
                            <div className="flex items-center justify-between text-[11px] text-gray-400 mb-1">
                              <span className="font-semibold uppercase">{m.role}</span>
                              <span>{new Date(m.created_at).toLocaleTimeString()}</span>
                            </div>
                            <p className="whitespace-pre-wrap">{m.content}</p>
                          </div>
                        ))
                      )}
                    </CardContent>
                  </Card>

                  {/* Timeline & Tool Calls */}
                  <div className="space-y-6">
                    {detail.attributions?.length > 0 && (
                      <Card className="border-emerald-200 bg-emerald-50/40 shadow-xs">
                        <CardContent className="p-4 flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <ShoppingBag className="h-5 w-5 text-emerald-600" />
                            <div>
                              <p className="text-sm font-semibold text-emerald-950">
                                Verified Order: {detail.attributions[0].order_name || detail.attributions[0].order_id}
                              </p>
                              <p className="text-xs text-emerald-700">
                                {detail.attributions[0].attribution_category}
                              </p>
                            </div>
                          </div>
                          <span className="text-base font-bold text-emerald-700">
                            {detail.attributions[0].attributed_amount} {detail.attributions[0].currency_code}
                          </span>
                        </CardContent>
                      </Card>
                    )}

                    <Card className="border-gray-200/80 shadow-xs">
                      <CardHeader>
                        <CardTitle className="text-base font-semibold flex items-center gap-2">
                          <Wrench className="h-4 w-4 text-violet-600" />
                          Tool Calls ({detail.toolCalls.length})
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2 max-h-60 overflow-y-auto">
                        {detail.toolCalls.length === 0 ? (
                          <p className="text-sm text-gray-400">No tool calls in this session.</p>
                        ) : (
                          detail.toolCalls.map((tc: any) => (
                            <div key={tc.tool_call_id} className="rounded-md border border-gray-100 p-2.5 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-gray-900 flex items-center gap-1.5">
                                  {tc.success ? (
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                  ) : (
                                    <XCircle className="h-3.5 w-3.5 text-red-600" />
                                  )}
                                  {tc.tool_name}
                                </span>
                                <span className="text-gray-400">{tc.latency_ms ?? 0} ms</span>
                              </div>
                              {tc.error_message && (
                                <p className="mt-1 text-red-600">{tc.error_message}</p>
                              )}
                            </div>
                          ))
                        )}
                      </CardContent>
                    </Card>

                    <Card className="border-gray-200/80 shadow-xs">
                      <CardHeader>
                        <CardTitle className="text-base font-semibold flex items-center gap-2">
                          <Activity className="h-4 w-4 text-amber-600" />
                          Step-by-Step Execution Timeline ({detail.events.length})
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2 max-h-64 overflow-y-auto">
                        {detail.events.length === 0 ? (
                          <p className="text-sm text-gray-400">No execution events recorded.</p>
                        ) : (
                          detail.events.map((ev: any) => (
                            <div key={ev.event_id} className="flex items-start justify-between border-l-2 border-blue-200 pl-3 py-1 text-xs">
                              <div>
                                <p className="font-medium text-gray-900">{ev.event_name}</p>
                                {ev.event_payload?.summary && (
                                  <p className="text-gray-500">{String(ev.event_payload.summary)}</p>
                                )}
                              </div>
                              <span className="text-gray-400 shrink-0 ml-2">
                                {new Date(ev.event_timestamp).toLocaleTimeString()}
                              </span>
                            </div>
                          ))
                        )}
                      </CardContent>
                    </Card>
                  </div>
                </div>
              )}
            </div>
          )
        }

        if (loading && !data) {
          return <div className="py-12 text-center text-sm text-gray-400">Loading agent sessions...</div>
        }

        return (
          <Card className="border-gray-200/80 shadow-xs">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Recent Customer Sessions</CardTitle>
              <CardDescription>Click any session to inspect its step-by-step timeline, tool calls, and transcript</CardDescription>
            </CardHeader>
            <CardContent>
              {sessions.length === 0 ? (
                <p className="py-8 text-center text-sm text-gray-400">
                  No widget sessions recorded yet. Interact with the widget to see live execution logs.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 text-xs text-gray-500">
                        <th className="py-2.5 pr-4 font-medium">Session</th>
                        <th className="py-2.5 px-4 font-medium">Store</th>
                        <th className="py-2.5 px-4 font-medium">Status</th>
                        <th className="py-2.5 px-4 font-medium">Tool Calls</th>
                        <th className="py-2.5 px-4 font-medium">Attributed Order</th>
                        <th className="py-2.5 pl-4 font-medium">Started</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {sessions.map((s: any) => (
                        <tr
                          key={s.session_id}
                          onClick={() => openSession(s.session_id, shop, range)}
                          className="cursor-pointer hover:bg-gray-50 transition"
                        >
                          <td className="py-3 pr-4 font-mono text-xs text-blue-600">
                            {s.session_id.slice(0, 14)}...
                          </td>
                          <td className="py-3 px-4 text-xs text-gray-600">{s.shop_domain}</td>
                          <td className="py-3 px-4">
                            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                              {s.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs text-gray-600">
                            {s.toolCallsTotal} ({s.toolCallsFailed} failed)
                          </td>
                          <td className="py-3 px-4 text-xs">
                            {s.attributedOrder ? (
                              <span className="font-semibold text-emerald-600">
                                {s.attributedOrder.order_name || "Order"} ({s.attributedOrder.attributed_amount})
                              </span>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>
                          <td className="py-3 pl-4 text-xs text-gray-400">
                            {new Date(s.created_at).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        )
      }}
    </AnalyticsShell>
  )
}
