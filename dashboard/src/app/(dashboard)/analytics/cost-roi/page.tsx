"use client"

import { useState, useEffect } from "react"
import { DollarSign, Cpu, MessageCircle, CheckCircle2, ShoppingBag, Clock, TrendingUp } from "lucide-react"
import { AnalyticsShell } from "@/components/analytics/AnalyticsShell"
import { KpiCard, MiniBarChart } from "@/components/analytics/AnalyticsPrimitives"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"

export default function AnalyticsCostRoiPage() {
  const [hostingCost, setHostingCost] = useState<number>(0)

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("analytics_hosting_cost_usd")
      if (saved) setHostingCost(Number(saved) || 0)
    } catch {}
  }, [])

  const updateHostingCost = (val: string) => {
    const num = Math.max(0, Number(val) || 0)
    setHostingCost(num)
    try {
      window.localStorage.setItem("analytics_hosting_cost_usd", String(num))
    } catch {}
  }

  return (
    <AnalyticsShell
      section={7}
      title="Cost & ROI"
      arabicTitle="الكلفة والعائد"
      question="How much does the system cost vs what it brings in? — شحال كيكلف النظام مقابل شنو كيجيب؟"
    >
      {({ data, loading }) => {
        const k = data?.kpis || {}
        const currency = k.currency || "USD"
        const llmCost = Number(k.llmCostUsd ?? 0)
        const totalSystemCost = Number((llmCost + hostingCost).toFixed(4))
        const attributedRevenue = Number(k.attributedRevenue ?? 0)
        const netRoi = Number((attributedRevenue - totalSystemCost).toFixed(2))

        if (loading && !data) {
          return <div className="py-12 text-center text-sm text-gray-400">Loading cost & ROI metrics...</div>
        }

        return (
          <div className="space-y-6">
            <Card className="border-gray-200/80 shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">Hosting & External API Baseline (USD)</CardTitle>
                <CardDescription>
                  Add your monthly hosting / infra cost to combine with live LLM token costs
                </CardDescription>
              </CardHeader>
              <CardContent className="flex items-center gap-3">
                <Input
                  type="number"
                  min={0}
                  step="1"
                  value={hostingCost}
                  onChange={(e) => updateHostingCost(e.target.value)}
                  className="max-w-[180px]"
                />
                <span className="text-xs text-gray-500">
                  Total System Cost = <strong>${llmCost.toFixed(4)}</strong> (LLM) +{" "}
                  <strong>${hostingCost.toFixed(2)}</strong> (Hosting/API) ={" "}
                  <strong className="text-gray-900">${totalSystemCost.toFixed(2)}</strong>
                </span>
              </CardContent>
            </Card>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                title="LLM Token Cost"
                value={`$${llmCost.toFixed(4)}`}
                subtitle={`${(k.totalTokens ?? 0).toLocaleString()} total tokens`}
                icon={Cpu}
                tone="violet"
              />
              <KpiCard
                title="Cost per Conversation"
                value={`$${Number(k.costPerConversation ?? 0).toFixed(4)}`}
                subtitle={`${k.totalConversations ?? 0} conversations`}
                icon={MessageCircle}
                tone="blue"
              />
              <KpiCard
                title="Cost per Resolved Case"
                value={`$${Number(k.costPerResolvedCase ?? 0).toFixed(4)}`}
                subtitle={`${k.resolvedCases ?? 0} resolved cases`}
                icon={CheckCircle2}
                tone="emerald"
              />
              <KpiCard
                title="Cost per Assisted Order"
                value={`$${Number(k.costPerAssistedOrder ?? 0).toFixed(4)}`}
                subtitle={`${k.assistedOrders ?? 0} assisted orders`}
                icon={ShoppingBag}
                tone="amber"
              />
              <KpiCard
                title="Staff Time Saved"
                value={`${k.staffHoursSaved ?? 0} hrs`}
                subtitle="Est. 6 min saved per AI resolution"
                icon={Clock}
                tone="blue"
              />
              <KpiCard
                title="Agent-Attributed Sales"
                value={`${attributedRevenue.toLocaleString()} ${currency}`}
                subtitle="Gross attributed revenue"
                icon={DollarSign}
                tone="emerald"
              />
              <KpiCard
                title="Net Value (Revenue - Cost)"
                value={`${netRoi.toLocaleString()} ${currency}`}
                subtitle="After LLM + Hosting costs"
                icon={TrendingUp}
                tone={netRoi >= 0 ? "emerald" : "red"}
              />
            </div>

            <MiniBarChart
              title="Daily LLM Usage Events"
              description="Number of billed model invocations per day"
              items={data?.costByDay || []}
              colorClass="bg-emerald-600"
            />
          </div>
        )
      }}
    </AnalyticsShell>
  )
}
