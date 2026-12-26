"use client"

import {
  MessageCircle,
  Users,
  ShoppingCart,
  ShoppingBag,
  DollarSign,
  CheckCircle2,
  UserCheck,
  Clock,
} from "lucide-react"
import { AnalyticsShell } from "@/components/analytics/AnalyticsShell"
import { KpiCard, MiniBarChart } from "@/components/analytics/AnalyticsPrimitives"

export default function AnalyticsOverviewPage() {
  return (
    <AnalyticsShell
      section={1}
      title="Overview"
      arabicTitle="نظرة عامة"
      question="What value did the agent bring? — شنو هي القيمة اللي جاب الوكيل؟"
    >
      {({ data, loading }) => {
        const k = data?.kpis || {}
        const currency = k.currency || "USD"

        if (loading && !data) {
          return <div className="py-12 text-center text-sm text-gray-400">Loading overview metrics...</div>
        }

        return (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                title="Conversations"
                value={(k.totalConversations ?? 0).toLocaleString()}
                subtitle="Widget sessions started"
                icon={MessageCircle}
                tone="blue"
              />
              <KpiCard
                title="Engaged Visitors"
                value={(k.engagedVisitors ?? 0).toLocaleString()}
                subtitle="Unique visitors interacting"
                icon={Users}
                tone="violet"
              />
              <KpiCard
                title="Products Added by Agent"
                value={(k.productsAddedByAgent ?? 0).toLocaleString()}
                subtitle="Confirmed cart additions"
                icon={ShoppingCart}
                tone="amber"
              />
              <KpiCard
                title="Agent-Assisted Orders"
                value={(k.assistedOrders ?? 0).toLocaleString()}
                subtitle="Attributed Shopify orders"
                icon={ShoppingBag}
                tone="emerald"
              />
              <KpiCard
                title="Attributed Sales"
                value={`${Number(k.attributedSales ?? 0).toLocaleString()} ${currency}`}
                subtitle="Revenue linked to agent"
                icon={DollarSign}
                tone="emerald"
              />
              <KpiCard
                title="Support Resolution Rate"
                value={`${k.supportResolutionRate ?? 0}%`}
                subtitle="Resolved without human"
                icon={CheckCircle2}
                tone="blue"
              />
              <KpiCard
                title="Human Handoff Rate"
                value={`${k.handoffRate ?? 0}%`}
                subtitle="Escalated to staff"
                icon={UserCheck}
                tone="slate"
              />
              <KpiCard
                title="Avg Response Time"
                value={`${k.avgResponseMs ?? 0} ms`}
                subtitle="Workflow step latency"
                icon={Clock}
                tone="violet"
              />
            </div>

            <MiniBarChart
              title="Daily Conversations Trend"
              description="Conversations captured from the website widget over the selected period"
              items={data?.trend || []}
              colorClass="bg-blue-600"
            />
          </div>
        )
      }}
    </AnalyticsShell>
  )
}
