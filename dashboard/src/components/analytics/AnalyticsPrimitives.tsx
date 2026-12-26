"use client"

import type { LucideIcon } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"

export function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = "blue",
}: {
  title: string
  value: string | number
  subtitle?: string
  icon?: LucideIcon
  tone?: "blue" | "emerald" | "amber" | "red" | "violet" | "slate"
}) {
  const toneMap: Record<string, string> = {
    blue: "text-blue-600 bg-blue-50",
    emerald: "text-emerald-600 bg-emerald-50",
    amber: "text-amber-600 bg-amber-50",
    red: "text-red-600 bg-red-50",
    violet: "text-violet-600 bg-violet-50",
    slate: "text-gray-600 bg-gray-100",
  }

  return (
    <Card className="border-gray-200/80 shadow-xs">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-gray-500 truncate">{title}</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight text-gray-900">
              {value}
            </p>
            {subtitle && (
              <p className="mt-1 text-xs text-gray-500 truncate">{subtitle}</p>
            )}
          </div>
          {Icon && (
            <div className={`rounded-lg p-2.5 shrink-0 ${toneMap[tone]}`}>
              <Icon className="h-4 w-4" />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

export function MiniBarChart({
  title,
  description,
  items,
  colorClass = "bg-blue-600",
}: {
  title: string
  description?: string
  items: Array<{ label: string; value: number }>
  colorClass?: string
}) {
  const max = Math.max(1, ...items.map((i) => i.value))

  return (
    <Card className="border-gray-200/80 shadow-xs">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-sm text-gray-400">
            No data recorded in this period yet.
          </div>
        ) : (
          <div className="flex h-44 items-end gap-2 pt-4">
            {items.map((item) => {
              const pct = Math.max(6, Math.round((item.value / max) * 100))
              return (
                <div
                  key={item.label}
                  className="flex flex-1 flex-col items-center gap-1.5 min-w-0"
                  title={`${item.label}: ${item.value}`}
                >
                  <span className="text-[10px] font-medium text-gray-600">
                    {item.value}
                  </span>
                  <div className="flex w-full flex-1 items-end justify-center">
                    <div
                      className={`w-full max-w-[32px] rounded-t-md transition-all ${colorClass}`}
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span className="w-full truncate text-center text-[10px] text-gray-400">
                    {item.label}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function FunnelSteps({
  title,
  description,
  steps,
}: {
  title: string
  description?: string
  steps: Array<{ label: string; value: number }>
}) {
  const top = Math.max(1, steps[0]?.value || 1)

  return (
    <Card className="border-gray-200/80 shadow-xs">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-3 pt-2">
        {steps.map((step, idx) => {
          const widthPct = step.value === 0 ? 0 : Math.max(6, Math.round((step.value / top) * 100))
          const convFromPrev =
            idx > 0 && steps[idx - 1].value > 0
              ? `${((step.value / steps[idx - 1].value) * 100).toFixed(1)}%`
              : null
          return (
            <div key={step.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-gray-700">{step.label}</span>
                <span className="text-gray-500">
                  <strong className="text-gray-900">{step.value.toLocaleString()}</strong>
                  {convFromPrev ? ` (${convFromPrev} from prev)` : ""}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all duration-500"
                  style={{ width: `${widthPct}%` }}
                />
              </div>
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}
