"use client"

import {
  Eye,
  MousePointerClick,
  ShoppingCart,
  PackagePlus,
  CreditCard,
  ShoppingBag,
  TrendingUp,
} from "lucide-react"
import { AnalyticsShell } from "@/components/analytics/AnalyticsShell"
import { KpiCard, FunnelSteps } from "@/components/analytics/AnalyticsPrimitives"

export default function AnalyticsSalesPage() {
  return (
    <AnalyticsShell
      section={2}
      title="Sales Performance"
      arabicTitle="أداء المبيعات"
      question="How much did the agent sell or influence? — شحال باع الوكيل ولا أثر ف بيعو؟"
    >
      {({ data, loading }) => {
        const k = data?.kpis || {}
        const currency = k.currency || "USD"

        if (loading && !data) {
          return <div className="py-12 text-center text-sm text-gray-400">Loading sales performance...</div>
        }

        return (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                title="Recommended Products"
                value={(k.recommendedCount ?? 0).toLocaleString()}
                subtitle="Product impressions in chat"
                icon={Eye}
                tone="blue"
              />
              <KpiCard
                title="Product Clicks"
                value={(k.clicksCount ?? 0).toLocaleString()}
                subtitle="Visitors opening product links"
                icon={MousePointerClick}
                tone="violet"
              />
              <KpiCard
                title="Add-to-Cart Success"
                value={`${k.addSuccessCount ?? 0} / ${k.addAttempts ?? 0}`}
                subtitle={`${k.addSuccessRate ?? 0}% success rate`}
                icon={ShoppingCart}
                tone="amber"
              />
              <KpiCard
                title="Units & Cart Value Added"
                value={`${k.unitsAdded ?? 0} units`}
                subtitle={`${Number(k.cartValueAdded ?? 0).toLocaleString()} ${currency} value`}
                icon={PackagePlus}
                tone="emerald"
              />
              <KpiCard
                title="Checkouts Initiated"
                value={(k.checkoutsInitiated ?? 0).toLocaleString()}
                subtitle="Proceeded to checkout"
                icon={CreditCard}
                tone="blue"
              />
              <KpiCard
                title="Paid Orders"
                value={(k.paidOrders ?? 0).toLocaleString()}
                subtitle={`${Number(k.attributedRevenue ?? 0).toLocaleString()} ${currency} revenue`}
                icon={ShoppingBag}
                tone="emerald"
              />
              <KpiCard
                title="Conversion Rate"
                value={`${k.conversionRate ?? 0}%`}
                subtitle="Orders / engaged recommendations"
                icon={TrendingUp}
                tone="emerald"
              />
            </div>

            <FunnelSteps
              title="Agent Sales Funnel"
              description="Progression from product recommendation to completed paid order"
              steps={data?.funnel || []}
            />
          </div>
        )
      }}
    </AnalyticsShell>
  )
}
