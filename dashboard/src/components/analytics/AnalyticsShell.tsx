"use client"

import { useCallback, useEffect, useState, type ReactNode } from "react"
import { RefreshCw, Store, Calendar } from "lucide-react"
import { Button } from "@/components/ui/button"

export type AnalyticsRange = "7d" | "30d" | "90d" | "all"

interface TenantOption {
  id: string
  shop_domain: string
  name: string | null
}

export function AnalyticsShell({
  section,
  title,
  arabicTitle,
  question,
  children,
}: {
  section: number
  title: string
  arabicTitle: string
  question: string
  children: (ctx: {
    data: any
    loading: boolean
    shop: string
    range: AnalyticsRange
    reload: (extraParams?: Record<string, string>) => void
  }) => ReactNode
}) {
  const [shop, setShop] = useState<string>("all")
  const [range, setRange] = useState<AnalyticsRange>("30d")
  const [tenants, setTenants] = useState<TenantOption[]>([])
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const fetchDashboard = useCallback(
    async (extraParams?: Record<string, string>) => {
      setLoading(true)
      setError(null)
      try {
        const qs = new URLSearchParams({
          section: String(section),
          shop,
          range,
          ...(extraParams || {}),
        })
        const res = await fetch(`/api/analytics/dashboard?${qs.toString()}`)
        const json = await res.json()
        if (!res.ok || !json.ok) {
          setError(json.error || "Failed to load analytics")
        } else {
          setTenants(json.tenants || [])
          setData(json.data)
        }
      } catch (err: any) {
        setError(err?.message || "Network error")
      } finally {
        setLoading(false)
      }
    },
    [section, shop, range]
  )

  useEffect(() => {
    fetchDashboard()
  }, [fetchDashboard])

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-gray-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
              Section {section} / 8
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              {title}
            </h1>
            <span className="text-sm font-medium text-gray-400" dir="rtl">
              ({arabicTitle})
            </span>
          </div>
          <p className="mt-1 text-sm text-gray-500">{question}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs">
            <Store className="h-3.5 w-3.5 text-gray-400" />
            <select
              value={shop}
              onChange={(e) => setShop(e.target.value)}
              className="bg-transparent font-medium text-gray-700 outline-none"
              aria-label="Select store"
            >
              <option value="all">All Stores</option>
              {tenants.map((t) => (
                <option key={t.id} value={t.shop_domain}>
                  {t.name ? `${t.name} (${t.shop_domain})` : t.shop_domain}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs">
            <Calendar className="h-3.5 w-3.5 text-gray-400" />
            <select
              value={range}
              onChange={(e) => setRange(e.target.value as AnalyticsRange)}
              className="bg-transparent font-medium text-gray-700 outline-none"
              aria-label="Select date range"
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="all">All time</option>
            </select>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchDashboard()}
            disabled={loading}
            className="gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {children({
        data,
        loading,
        shop,
        range,
        reload: fetchDashboard,
      })}
    </div>
  )
}
