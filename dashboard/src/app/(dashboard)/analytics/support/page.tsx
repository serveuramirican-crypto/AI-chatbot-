"use client"

import {
  Headphones,
  CheckCircle2,
  UserCheck,
  AlertCircle,
  Clock,
  Timer,
  Smile,
} from "lucide-react"
import { AnalyticsShell } from "@/components/analytics/AnalyticsShell"
import { KpiCard } from "@/components/analytics/AnalyticsPrimitives"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export default function AnalyticsSupportPage() {
  return (
    <AnalyticsShell
      section={4}
      title="Customer Support"
      arabicTitle="دعم الزبناء"
      question="Is the agent actually helping? — واش الوكيل كيعاون فعلاً؟"
    >
      {({ data, loading }) => {
        const k = data?.kpis || {}
        const tickets = data?.tickets || []
        const handoffs = data?.handoffs || []

        if (loading && !data) {
          return <div className="py-12 text-center text-sm text-gray-400">Loading support metrics...</div>
        }

        return (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                title="Support Conversations"
                value={(k.supportConversations ?? 0).toLocaleString()}
                subtitle="Total support interactions"
                icon={Headphones}
                tone="blue"
              />
              <KpiCard
                title="Resolved by AI"
                value={(k.resolvedByAi ?? 0).toLocaleString()}
                subtitle="Handled without escalation"
                icon={CheckCircle2}
                tone="emerald"
              />
              <KpiCard
                title="Escalated to Human"
                value={(k.escalatedToHuman ?? 0).toLocaleString()}
                subtitle="Handoffs created"
                icon={UserCheck}
                tone="amber"
              />
              <KpiCard
                title="Unresolved"
                value={(k.unresolved ?? 0).toLocaleString()}
                subtitle="Still open or unanswered"
                icon={AlertCircle}
                tone="red"
              />
              <KpiCard
                title="First Response Time"
                value={`${k.firstResponseMs ?? 0} ms`}
                subtitle="Average first reply speed"
                icon={Clock}
                tone="violet"
              />
              <KpiCard
                title="Avg Resolution Time"
                value={`${k.avgResolutionMin ?? 0} min`}
                subtitle="Mean time to resolve"
                icon={Timer}
                tone="slate"
              />
              <KpiCard
                title="Customer Satisfaction (CSAT)"
                value={k.feedbackCount ? `${k.csatPct ?? 0}% (${k.csatAvg}/5)` : "No ratings yet"}
                subtitle={`${k.feedbackCount ?? 0} feedback responses`}
                icon={Smile}
                tone="emerald"
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="border-gray-200/80 shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base font-semibold">Recent Support Tickets</CardTitle>
                </CardHeader>
                <CardContent>
                  {tickets.length === 0 ? (
                    <p className="text-sm text-gray-400">No support tickets recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-gray-100">
                      {tickets.map((t: any) => (
                        <div key={t.ticket_number} className="flex items-center justify-between py-2.5 text-sm">
                          <div className="min-w-0">
                            <p className="font-medium text-gray-900 truncate">{t.subject}</p>
                            <p className="text-xs text-gray-500">
                              {t.ticket_number} · {t.category}
                            </p>
                          </div>
                          <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700">
                            {t.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="border-gray-200/80 shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base font-semibold">Recent Human Handoffs</CardTitle>
                </CardHeader>
                <CardContent>
                  {handoffs.length === 0 ? (
                    <p className="text-sm text-gray-400">No human escalations recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-gray-100">
                      {handoffs.map((h: any) => (
                        <div key={h.handoff_id} className="flex items-center justify-between py-2.5 text-sm">
                          <div className="min-w-0">
                            <p className="font-medium text-gray-900 truncate">{h.reason}</p>
                            <p className="text-xs text-gray-500">Session: {h.session_id?.slice(0, 12)}...</p>
                          </div>
                          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
                            {h.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )
      }}
    </AnalyticsShell>
  )
}
