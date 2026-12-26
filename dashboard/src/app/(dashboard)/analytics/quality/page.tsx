"use client"

import { ShieldCheck, Clock, SearchX, ThumbsDown, UserCheck, Cpu } from "lucide-react"
import { AnalyticsShell } from "@/components/analytics/AnalyticsShell"
import { KpiCard, MiniBarChart } from "@/components/analytics/AnalyticsPrimitives"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export default function AnalyticsQualityPage() {
  return (
    <AnalyticsShell
      section={8}
      title="Quality & Reliability"
      arabicTitle="الجودة والموثوقية"
      question="Can we trust the agent? — واش نقدرو نثقو ف الوكيل؟"
    >
      {({ data, loading }) => {
        const k = data?.kpis || {}
        const toolBreakdown = data?.toolBreakdown || []
        const handoffReasons = data?.handoffReasons || []
        const negativeFeedback = data?.negativeFeedback || []

        if (loading && !data) {
          return <div className="py-12 text-center text-sm text-gray-400">Loading quality & reliability metrics...</div>
        }

        return (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <KpiCard
                title="Tool Success Rate"
                value={`${k.toolSuccessRate ?? 0}%`}
                subtitle={`${k.tcTotal ?? 0} calls (${k.tcFailed ?? 0} failed)`}
                icon={ShieldCheck}
                tone="emerald"
              />
              <KpiCard
                title="Response Time (Avg / P95)"
                value={`${k.avgLatencyMs ?? 0} ms`}
                subtitle={`P95: ${k.p95LatencyMs ?? 0} ms`}
                icon={Clock}
                tone="blue"
              />
              <KpiCard
                title="Failed Searches"
                value={(k.failedSearches ?? 0).toLocaleString()}
                subtitle="Product/KB search tool failures"
                icon={SearchX}
                tone="amber"
              />
              <KpiCard
                title="Negative Feedback"
                value={(k.negativeFeedbackCount ?? 0).toLocaleString()}
                subtitle="Thumbs down or rating <= 2"
                icon={ThumbsDown}
                tone="red"
              />
              <KpiCard
                title="Human Handoffs"
                value={(k.handoffCount ?? 0).toLocaleString()}
                subtitle="Escalations triggered"
                icon={UserCheck}
                tone="slate"
              />
              <KpiCard
                title="LLM Cost per Task"
                value={`$${Number(k.llmCostPerTask ?? 0).toFixed(4)}`}
                subtitle="Average cost per agent run"
                icon={Cpu}
                tone="violet"
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="border-gray-200/80 shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base font-semibold">Tool Execution Reliability</CardTitle>
                </CardHeader>
                <CardContent>
                  {toolBreakdown.length === 0 ? (
                    <p className="text-sm text-gray-400">No tool calls recorded yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-gray-200 text-xs text-gray-500">
                            <th className="py-2 pr-3 font-medium">Tool</th>
                            <th className="py-2 px-2 font-medium text-right">Calls</th>
                            <th className="py-2 px-2 font-medium text-right">Failed</th>
                            <th className="py-2 px-2 font-medium text-right">Success</th>
                            <th className="py-2 pl-2 font-medium text-right">Avg Latency</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {toolBreakdown.map((t: any) => (
                            <tr key={t.toolName}>
                              <td className="py-2 pr-3 font-mono text-xs text-gray-900">{t.toolName}</td>
                              <td className="py-2 px-2 text-right">{t.total}</td>
                              <td className="py-2 px-2 text-right text-red-600">{t.failed}</td>
                              <td className="py-2 px-2 text-right font-semibold text-emerald-600">
                                {t.successRate}%
                              </td>
                              <td className="py-2 pl-2 text-right text-gray-500">{t.avgLatencyMs} ms</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>

              <MiniBarChart
                title="Top Human Handoff Reasons"
                description="Why conversations were escalated to staff"
                items={handoffReasons}
                colorClass="bg-red-500"
              />
            </div>

            {negativeFeedback.length > 0 && (
              <Card className="border-gray-200/80 shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base font-semibold">Recent Negative Feedback</CardTitle>
                </CardHeader>
                <CardContent className="divide-y divide-gray-100">
                  {negativeFeedback.map((fb: any, idx: number) => (
                    <div key={idx} className="flex items-center justify-between py-2 text-sm">
                      <span className="text-gray-700">
                        {fb.comment_sanitized || `Rating: ${fb.rating}/5 (Thumbs down)`}
                      </span>
                      <span className="text-xs text-gray-400">
                        {new Date(fb.created_at).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        )
      }}
    </AnalyticsShell>
  )
}
