"use client"

import { Package, TrendingUp } from "lucide-react"
import { AnalyticsShell } from "@/components/analytics/AnalyticsShell"
import { MiniBarChart } from "@/components/analytics/AnalyticsPrimitives"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"

export default function AnalyticsProductsPage() {
  return (
    <AnalyticsShell
      section={6}
      title="Product Performance"
      arabicTitle="أداء المنتجات"
      question="Which products does the agent succeed in selling? — شنو هي المنتجات اللي كينجح الوكيل ف بيعها؟"
    >
      {({ data, loading }) => {
        const products = data?.products || []
        const categories = data?.categories || []

        if (loading && !data) {
          return <div className="py-12 text-center text-sm text-gray-400">Loading product performance...</div>
        }

        return (
          <div className="space-y-6">
            <Card className="border-gray-200/80 shadow-xs">
              <CardHeader>
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <Package className="h-4 w-4 text-blue-600" />
                  Product Funnel & Revenue Breakdown
                </CardTitle>
                <CardDescription>
                  Recommended, added to cart, removed from cart, paid orders, and revenue per product
                </CardDescription>
              </CardHeader>
              <CardContent>
                {products.length === 0 ? (
                  <p className="py-8 text-center text-sm text-gray-400">
                    No product interactions recorded in this period yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-gray-200 text-xs text-gray-500">
                          <th className="py-2.5 pr-4 font-medium">Product</th>
                          <th className="py-2.5 px-3 font-medium">Category</th>
                          <th className="py-2.5 px-3 font-medium text-right">Recommended</th>
                          <th className="py-2.5 px-3 font-medium text-right">Added</th>
                          <th className="py-2.5 px-3 font-medium text-right">Removed</th>
                          <th className="py-2.5 px-3 font-medium text-right">Paid</th>
                          <th className="py-2.5 pl-3 font-medium text-right">Revenue</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {products.map((p: any) => (
                          <tr key={p.key} className="hover:bg-gray-50">
                            <td className="py-2.5 pr-4 font-medium text-gray-900">{p.title}</td>
                            <td className="py-2.5 px-3 text-xs text-gray-500">{p.category}</td>
                            <td className="py-2.5 px-3 text-right text-gray-700">{p.recommended}</td>
                            <td className="py-2.5 px-3 text-right text-blue-600 font-medium">{p.added}</td>
                            <td className="py-2.5 px-3 text-right text-amber-600">{p.removed}</td>
                            <td className="py-2.5 px-3 text-right text-emerald-600 font-semibold">{p.paid}</td>
                            <td className="py-2.5 pl-3 text-right font-semibold text-gray-900">
                              ${Number(p.revenue || 0).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            <MiniBarChart
              title="Top Categories by Customer Interest"
              description="Categories with the most recommendations and questions"
              items={categories}
              colorClass="bg-violet-600"
            />
          </div>
        )
      }}
    </AnalyticsShell>
  )
}
