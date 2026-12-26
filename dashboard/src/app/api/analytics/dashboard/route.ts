import { NextRequest, NextResponse } from "next/server"
import {
  getAnalyticsSectionData,
  listAnalyticsTenants,
  type AnalyticsRange,
} from "@/lib/analytics/analyticsQueries"

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams
    const section = Number(sp.get("section") || "1")
    const shop = sp.get("shop") || "all"
    const rawRange = sp.get("range") || "30d"
    const range: AnalyticsRange =
      rawRange === "7d" || rawRange === "30d" || rawRange === "90d" || rawRange === "all"
        ? rawRange
        : "30d"
    const sessionId = sp.get("sessionId") || undefined

    const [tenants, data] = await Promise.all([
      listAnalyticsTenants(),
      getAnalyticsSectionData(section, {
        shopDomain: shop,
        range,
        sessionId,
      }),
    ])

    return NextResponse.json({
      ok: true,
      section,
      shop,
      range,
      tenants,
      data,
    })
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to load analytics" },
      { status: 500 }
    )
  }
}
