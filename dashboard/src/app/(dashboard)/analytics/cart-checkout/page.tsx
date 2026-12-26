"use client"

import {
  ShoppingCart,
  Edit3,
  AlertTriangle,
  CreditCard,
  CheckCircle2,
  XCircle,
  DollarSign,
} from "lucide-react"
import { AnalyticsShell } from "@/components/analytics/AnalyticsShell"
import { KpiCard, MiniBarChart } from "@/components/analytics/AnalyticsPrimitives"

export default function AnalyticsCartCheckoutPage() {
  return (
    <AnalyticsShell
      section={3}
      title="Cart & Checkout"
      arabicTitle="السلة والشيكاوت"
      question="Where are customers dropping off? — فين كيضيعو الزبناء؟"
    >
      {({ data, loading }) => {
        const k = data?.kpis || {}
        const currency = k.currency || "USD"

        if (loading && !data) {
          return <div className="py-12 text-center text-sm text-gray-400">Loading cart & checkout metrics...</div>
        }

        return (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                title="Cart Additions"
                value={(k.cartAdditions ?? 0).toLocaleString()}
                subtitle="Successful add-to-cart actions"
                icon={ShoppingCart}
                tone="emerald"
              />
              <KpiCard
                title="Removed / Modified Items"
                value={(k.removedOrModified ?? 0).toLocaleString()}
                subtitle="Cart updates or removals"
                icon={Edit3}
                tone="amber"
              />
              <KpiCard
                title="Failed Cart Updates"
                value={(k.failedCartUpdates ?? 0).toLocaleString()}
                subtitle="Errors or cancelled proposals"
                icon={AlertTriangle}
                tone="red"
              />
              <KpiCard
                title="Checkout Sessions"
                value={(k.checkoutSessions ?? 0).toLocaleString()}
                subtitle="Total checkouts started"
                icon={CreditCard}
                tone="blue"
              />
              <KpiCard
                title="Completed Checkouts"
                value={(k.completedCheckouts ?? 0).toLocaleString()}
                subtitle="Converted to order"
                icon={CheckCircle2}
                tone="emerald"
              />
              <KpiCard
                title="Abandoned Checkouts"
                value={(k.abandonedCheckouts ?? 0).toLocaleString()}
                subtitle="Dropped before payment"
                icon={XCircle}
                tone="red"
              />
              <KpiCard
                title="Average Order Value (AOV)"
                value={`${Number(k.aov ?? 0).toLocaleString()} ${currency}`}
                subtitle="Mean order value"
                icon={DollarSign}
                tone="violet"
              />
            </div>

            <MiniBarChart
              title="Daily Cart Activity"
              description="Cart actions recorded from the widget"
              items={data?.trend || []}
              colorClass="bg-amber-500"
            />
          </div>
        )
      }}
    </AnalyticsShell>
  )
}
