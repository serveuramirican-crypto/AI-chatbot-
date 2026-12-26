import { getSupabaseAdmin } from "@/lib/supabase-server"

export type AnalyticsRange = "7d" | "30d" | "90d" | "all"

export interface AnalyticsFilter {
  shopDomain?: string
  range: AnalyticsRange
  sessionId?: string
}

export function getRangeStartIso(range: AnalyticsRange): string | null {
  if (range === "all") return null
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
}

export function computeRate(numerator: number, denominator: number): number {
  if (!denominator || denominator <= 0) return 0
  return Number(((numerator / denominator) * 100).toFixed(1))
}

export function computeAverage(values: number[]): number {
  if (!values.length) return 0
  return Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2))
}

export function computePercentile(values: number[], p: number): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)
  )
  return sorted[idx]
}

export async function listAnalyticsTenants(): Promise<
  Array<{ id: string; shop_domain: string; name: string | null }>
> {
  const admin = getSupabaseAdmin()
  if (!admin) return []
  const { data } = await admin
    .from("tenants")
    .select("id, shop_domain, name")
    .order("updated_at", { ascending: false })
  return data ?? []
}

function applyTenantAndTime(
  query: any,
  shopDomain?: string,
  sinceIso?: string | null,
  timeCol = "created_at"
) {
  let q = query
  if (shopDomain && shopDomain !== "all") {
    q = q.eq("shop_domain", shopDomain)
  }
  if (sinceIso) {
    q = q.gte(timeCol, sinceIso)
  }
  return q
}

function groupByDay(rows: Array<{ [k: string]: any }>, dateCol = "created_at") {
  const map = new Map<string, number>()
  for (const r of rows) {
    const raw = r[dateCol]
    if (!raw) continue
    const day = String(raw).slice(0, 10)
    map.set(day, (map.get(day) || 0) + 1)
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([date, count]) => ({ label: date.slice(5), value: count }))
}

export async function getAnalyticsSectionData(
  section: number,
  filter: AnalyticsFilter
) {
  const admin = getSupabaseAdmin()
  const sinceIso = getRangeStartIso(filter.range)
  const shop = filter.shopDomain

  if (!admin) {
    return { error: "Supabase admin client unavailable" }
  }

  switch (section) {
    // ── 1. Overview (نظرة عامة) ──────────────────────────────────────────────
    case 1: {
      const [
        { data: conversations },
        { data: visitors },
        { data: cartEvents },
        { data: attributions },
        { data: supportEvents },
        { data: handoffs },
        { data: agentMsgs },
      ] = await Promise.all([
        applyTenantAndTime(
          admin.from("conversations").select("conversation_id, status, created_at"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin.from("visitors").select("visitor_id, last_seen_at"),
          shop,
          sinceIso,
          "last_seen_at"
        ),
        applyTenantAndTime(
          admin
            .from("cart_events")
            .select("action, quantity, success, created_at")
            .eq("action", "cart:add")
            .eq("success", true),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin
            .from("order_attributions")
            .select("order_id, attributed_amount, currency_code, created_at"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin.from("support_events").select("event_type, resolved_by_ai"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin.from("human_handoffs").select("handoff_id"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin
            .from("analytics_events")
            .select("event_payload, event_timestamp")
            .eq("event_name", "agent_message"),
          shop,
          sinceIso,
          "event_timestamp"
        ),
      ])

      const convList = conversations ?? []
      const totalConversations = convList.length
      const engagedVisitors = (visitors ?? []).length
      const productsAddedByAgent = (cartEvents ?? []).reduce(
        (sum: number, r: any) => sum + Number(r.quantity || 1),
        0
      )
      const assistedOrders = (attributions ?? []).length
      const attributedSales = Number(
        (attributions ?? [])
          .reduce((sum: number, r: any) => sum + Number(r.attributed_amount || 0), 0)
          .toFixed(2)
      )
      const currency = (attributions ?? [])[0]?.currency_code || "USD"

      const supportTotal = (supportEvents ?? []).length
      const supportResolved = (supportEvents ?? []).filter((e: any) => e.resolved_by_ai).length
      const convResolved = convList.filter((c: any) => c.status === "resolved").length
      const supportResolutionRate =
        supportTotal > 0
          ? computeRate(supportResolved, supportTotal)
          : computeRate(convResolved, totalConversations)

      const handoffCount = (handoffs ?? []).length
      const escalatedConvs = convList.filter((c: any) => c.status === "escalated").length
      const handoffRate = computeRate(
        Math.max(handoffCount, escalatedConvs),
        totalConversations
      )

      const latencies = (agentMsgs ?? [])
        .map((m: any) => Number(m.event_payload?.latency_ms))
        .filter((n: number) => Number.isFinite(n) && n > 0)
      const avgResponseMs = Math.round(computeAverage(latencies))

      return {
        kpis: {
          totalConversations,
          engagedVisitors,
          productsAddedByAgent,
          assistedOrders,
          attributedSales,
          currency,
          supportResolutionRate,
          handoffRate,
          avgResponseMs,
        },
        trend: groupByDay(convList, "created_at"),
      }
    }

    // ── 2. Sales Performance (أداء المبيعات) ──────────────────────────────────
    case 2: {
      const [
        { data: impressions },
        { data: clicks },
        { data: cartEvents },
        { data: checkouts },
        { data: attributions },
      ] = await Promise.all([
        applyTenantAndTime(
          admin.from("product_impressions").select("id, created_at"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin.from("product_clicks").select("id, created_at"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin
            .from("cart_events")
            .select("action, quantity, verified_cart_total, success, currency_code, created_at")
            .eq("action", "cart:add"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin.from("checkout_assistance_events").select("stage, created_at"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin
            .from("order_attributions")
            .select("order_id, attributed_amount, currency_code, created_at"),
          shop,
          sinceIso
        ),
      ])

      const recommendedCount = (impressions ?? []).length
      const clicksCount = (clicks ?? []).length
      const addAttempts = (cartEvents ?? []).length
      const addSuccessList = (cartEvents ?? []).filter((e: any) => e.success)
      const addSuccessCount = addSuccessList.length
      const addSuccessRate = computeRate(addSuccessCount, addAttempts)
      const unitsAdded = addSuccessList.reduce(
        (sum: number, e: any) => sum + Number(e.quantity || 1),
        0
      )
      const cartValueAdded = Number(
        addSuccessList
          .reduce((sum: number, e: any) => sum + Number(e.verified_cart_total || 0), 0)
          .toFixed(2)
      )
      const checkoutsInitiated = (checkouts ?? []).filter(
        (c: any) => c.stage === "checkout_opened" || c.stage === "redirect_confirmed"
      ).length
      const paidOrders = (attributions ?? []).length
      const attributedRevenue = Number(
        (attributions ?? [])
          .reduce((sum: number, a: any) => sum + Number(a.attributed_amount || 0), 0)
          .toFixed(2)
      )
      const conversionRate = computeRate(paidOrders, Math.max(recommendedCount, addSuccessCount))

      return {
        kpis: {
          recommendedCount,
          clicksCount,
          addAttempts,
          addSuccessCount,
          addSuccessRate,
          unitsAdded,
          cartValueAdded,
          checkoutsInitiated,
          paidOrders,
          attributedRevenue,
          conversionRate,
          currency: (attributions ?? [])[0]?.currency_code || "USD",
        },
        funnel: [
          { label: "Recommended Products", value: recommendedCount },
          { label: "Product Clicks", value: clicksCount },
          { label: "Add-to-Cart Success", value: addSuccessCount },
          { label: "Checkouts Initiated", value: checkoutsInitiated },
          { label: "Paid Orders", value: paidOrders },
        ],
      }
    }

    // ── 3. Cart & Checkout (السلة والشيكاوت) ──────────────────────────────────
    case 3: {
      const [{ data: cartEvents }, { data: checkouts }, { data: orders }] =
        await Promise.all([
          applyTenantAndTime(
            admin.from("cart_events").select("action, quantity, success, created_at"),
            shop,
            sinceIso
          ),
          applyTenantAndTime(
            admin
              .from("checkout_sessions")
              .select("checkout_id, total_amount, status, currency_code, started_at"),
            shop,
            sinceIso,
            "started_at"
          ),
          applyTenantAndTime(
            admin.from("orders").select("total_price, currency_code, created_at"),
            shop,
            sinceIso
          ),
        ])

      const evs = cartEvents ?? []
      const cartAdditions = evs.filter((e: any) => e.action === "cart:add" && e.success).length
      const removedOrModified = evs.filter(
        (e: any) => (e.action === "cart:remove" || e.action === "cart:update") && e.success
      ).length
      const failedCartUpdates = evs.filter((e: any) => !e.success).length

      const ckList = checkouts ?? []
      const checkoutSessions = ckList.length
      const completedCheckouts = ckList.filter((c: any) => c.status === "completed").length
      const abandonedCheckouts = ckList.filter((c: any) => c.status === "abandoned").length

      const orderTotals = (orders ?? []).map((o: any) => Number(o.total_price || 0))
      const aov = computeAverage(orderTotals)

      return {
        kpis: {
          cartAdditions,
          removedOrModified,
          failedCartUpdates,
          checkoutSessions,
          completedCheckouts,
          abandonedCheckouts,
          aov,
          currency: (orders ?? [])[0]?.currency_code || "USD",
        },
        trend: groupByDay(evs, "created_at"),
      }
    }

    // ── 4. Customer Support (دعم الزبناء) ─────────────────────────────────────
    case 4: {
      const [
        { data: supportEvents },
        { data: handoffs },
        { data: tickets },
        { data: feedback },
        { data: conversations },
        { data: agentMsgs },
      ] = await Promise.all([
        applyTenantAndTime(
          admin.from("support_events").select("event_type, resolved_by_ai, created_at"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin
            .from("human_handoffs")
            .select("handoff_id, conversation_id, reason, status, created_at"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin
            .from("support_tickets")
            .select("ticket_number, category, priority, status, subject, created_at"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin.from("customer_feedback").select("rating, sentiment, created_at"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin.from("conversations").select("conversation_id, status, created_at, updated_at"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin
            .from("analytics_events")
            .select("conversation_id, event_payload, event_timestamp")
            .eq("event_name", "agent_message"),
          shop,
          sinceIso,
          "event_timestamp"
        ),
      ])

      const evs = supportEvents ?? []
      const convList = conversations ?? []
      const supportConversations = evs.length || convList.length
      const resolvedByAi =
        evs.filter((e: any) => e.resolved_by_ai).length ||
        convList.filter((c: any) => c.status === "resolved").length
      const escalatedToHuman =
        (handoffs ?? []).length ||
        convList.filter((c: any) => c.status === "escalated").length
      const unresolved = Math.max(0, supportConversations - resolvedByAi - escalatedToHuman)

      const latencies = (agentMsgs ?? [])
        .map((m: any) => Number(m.event_payload?.latency_ms))
        .filter((n: number) => Number.isFinite(n) && n > 0)
      const firstResponseMs = Math.round(computeAverage(latencies))

      const resolutionDurationsMin = convList
        .filter((c: any) => c.status === "resolved" && c.created_at && c.updated_at)
        .map(
          (c: any) =>
            (new Date(c.updated_at).getTime() - new Date(c.created_at).getTime()) / 60000
        )
        .filter((m: number) => m >= 0)
      const avgResolutionMin = computeAverage(resolutionDurationsMin)

      const ratings = (feedback ?? []).map((f: any) => Number(f.rating || 0))
      const csatAvg = computeAverage(ratings)
      const positiveCount = (feedback ?? []).filter((f: any) => f.sentiment === "positive").length
      const csatPct = computeRate(positiveCount, (feedback ?? []).length)

      return {
        kpis: {
          supportConversations,
          resolvedByAi,
          escalatedToHuman,
          unresolved,
          firstResponseMs,
          avgResolutionMin,
          csatAvg,
          csatPct,
          feedbackCount: (feedback ?? []).length,
        },
        tickets: (tickets ?? []).slice(0, 20),
        handoffs: (handoffs ?? []).slice(0, 20),
      }
    }

    // ── 5. Agent Activity (نشاط الوكيل) ──────────────────────────────────────
    case 5: {
      if (filter.sessionId) {
        const [
          { data: messages },
          { data: events },
          { data: toolCalls },
          { data: attributions },
        ] = await Promise.all([
          applyTenantAndTime(
            admin
              .from("messages")
              .select("message_id, role, content, metadata, created_at")
              .eq("session_id", filter.sessionId)
              .order("created_at", { ascending: true }),
            shop,
            null
          ),
          applyTenantAndTime(
            admin
              .from("analytics_events")
              .select("event_id, event_name, actor_type, event_payload, event_timestamp")
              .eq("session_id", filter.sessionId)
              .order("event_timestamp", { ascending: true }),
            shop,
            null
          ),
          applyTenantAndTime(
            admin
              .from("tool_calls")
              .select("tool_call_id, tool_name, arguments_sanitized, result_summary, success, latency_ms, error_message, created_at")
              .eq("session_id", filter.sessionId)
              .order("created_at", { ascending: true }),
            shop,
            null
          ),
          applyTenantAndTime(
            admin
              .from("order_attributions")
              .select("order_id, order_name, attributed_amount, currency_code, attribution_category")
              .eq("session_id", filter.sessionId),
            shop,
            null
          ),
        ])

        return {
          detail: {
            sessionId: filter.sessionId,
            messages: messages ?? [],
            events: events ?? [],
            toolCalls: toolCalls ?? [],
            attributions: attributions ?? [],
          },
        }
      }

      const [{ data: conversations }, { data: toolCalls }, { data: attributions }] =
        await Promise.all([
          applyTenantAndTime(
            admin
              .from("conversations")
              .select("conversation_id, session_id, shop_domain, status, workflow_id, created_at, updated_at")
              .order("created_at", { ascending: false })
              .limit(50),
            shop,
            sinceIso
          ),
          applyTenantAndTime(
            admin.from("tool_calls").select("session_id, success"),
            shop,
            sinceIso
          ),
          applyTenantAndTime(
            admin.from("order_attributions").select("session_id, order_name, attributed_amount"),
            shop,
            sinceIso
          ),
        ])

      const tcBySession = new Map<string, { total: number; failed: number }>()
      for (const tc of toolCalls ?? []) {
        const cur = tcBySession.get(tc.session_id) || { total: 0, failed: 0 }
        cur.total++
        if (!tc.success) cur.failed++
        tcBySession.set(tc.session_id, cur)
      }

      const attrBySession = new Map<string, any>()
      for (const a of attributions ?? []) {
        if (a.session_id) attrBySession.set(a.session_id, a)
      }

      const sessions = (conversations ?? []).map((c: any) => {
        const tc = tcBySession.get(c.session_id) || { total: 0, failed: 0 }
        const attr = attrBySession.get(c.session_id) || null
        return {
          ...c,
          toolCallsTotal: tc.total,
          toolCallsFailed: tc.failed,
          attributedOrder: attr,
        }
      })

      return { sessions }
    }

    // ── 6. Product Performance (أداء المنتجات) ───────────────────────────────
    case 6: {
      const [
        { data: impressions },
        { data: cartEvents },
        { data: cartItems },
        { data: orderItems },
        { data: products },
      ] = await Promise.all([
        applyTenantAndTime(
          admin.from("product_impressions").select("shopify_product_id, shopify_variant_id"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin.from("cart_events").select("action, shopify_variant_id, quantity, success"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin.from("cart_items").select("shopify_product_id, shopify_variant_id, product_title, quantity"),
          shop,
          sinceIso,
          "updated_at"
        ),
        applyTenantAndTime(
          admin.from("order_items").select("shopify_product_id, shopify_variant_id, title, quantity, line_total"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin.from("products").select("shopify_product_id, name, category"),
          shop,
          null
        ),
      ])

      const productMap = new Map<
        string,
        {
          key: string
          title: string
          category: string
          recommended: number
          added: number
          removed: number
          paid: number
          revenue: number
        }
      >()

      const catalogById = new Map<string, { name: string; category: string }>()
      for (const p of products ?? []) {
        if (p.shopify_product_id) {
          catalogById.set(String(p.shopify_product_id), {
            name: p.name,
            category: p.category || "Uncategorized",
          })
        }
      }

      const ensure = (key: string, title?: string) => {
        if (!productMap.has(key)) {
          const cat = catalogById.get(key)
          productMap.set(key, {
            key,
            title: title || cat?.name || key,
            category: cat?.category || "General",
            recommended: 0,
            added: 0,
            removed: 0,
            paid: 0,
            revenue: 0,
          })
        }
        return productMap.get(key)!
      }

      for (const imp of impressions ?? []) {
        ensure(String(imp.shopify_product_id)).recommended++
      }
      for (const ci of cartItems ?? []) {
        const key = String(ci.shopify_product_id || ci.product_title || ci.shopify_variant_id)
        ensure(key, ci.product_title).added += Number(ci.quantity || 1)
      }
      for (const ce of cartEvents ?? []) {
        if (ce.action === "cart:remove" && ce.shopify_variant_id) {
          ensure(String(ce.shopify_variant_id)).removed += Number(ce.quantity || 1)
        }
      }
      for (const oi of orderItems ?? []) {
        const key = String(oi.shopify_product_id || oi.title || oi.shopify_variant_id)
        const entry = ensure(key, oi.title)
        entry.paid += Number(oi.quantity || 1)
        entry.revenue = Number((entry.revenue + Number(oi.line_total || 0)).toFixed(2))
      }

      const rows = Array.from(productMap.values()).sort(
        (a, b) => b.revenue - a.revenue || b.added - a.added || b.recommended - a.recommended
      )

      const categoryMap = new Map<string, number>()
      for (const r of rows) {
        categoryMap.set(r.category, (categoryMap.get(r.category) || 0) + r.recommended + r.added)
      }
      const categories = Array.from(categoryMap.entries())
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 8)

      return { products: rows.slice(0, 50), categories }
    }

    // ── 7. Cost & ROI (الكلفة والعائد) ────────────────────────────────────────
    case 7: {
      const [
        { data: costs },
        { data: conversations },
        { data: supportEvents },
        { data: attributions },
      ] = await Promise.all([
        applyTenantAndTime(
          admin.from("usage_costs").select("provider, model_id, total_tokens, cost_usd, created_at"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin.from("conversations").select("conversation_id, status"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin.from("support_events").select("resolved_by_ai"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin.from("order_attributions").select("attributed_amount, currency_code"),
          shop,
          sinceIso
        ),
      ])

      const llmCostUsd = Number(
        (costs ?? [])
          .reduce((sum: number, c: any) => sum + Number(c.cost_usd || 0), 0)
          .toFixed(4)
      )
      const totalTokens = (costs ?? []).reduce(
        (sum: number, c: any) => sum + Number(c.total_tokens || 0),
        0
      )
      const totalConversations = (conversations ?? []).length
      const resolvedCases =
        (supportEvents ?? []).filter((e: any) => e.resolved_by_ai).length ||
        (conversations ?? []).filter((c: any) => c.status === "resolved").length
      const assistedOrders = (attributions ?? []).length
      const attributedRevenue = Number(
        (attributions ?? [])
          .reduce((sum: number, a: any) => sum + Number(a.attributed_amount || 0), 0)
          .toFixed(2)
      )

      // Assume ~6 minutes of human support time saved per AI-resolved conversation
      const staffHoursSaved = Number(((resolvedCases * 6) / 60).toFixed(1))

      return {
        kpis: {
          llmCostUsd,
          totalTokens,
          totalConversations,
          costPerConversation: totalConversations
            ? Number((llmCostUsd / totalConversations).toFixed(4))
            : 0,
          resolvedCases,
          costPerResolvedCase: resolvedCases
            ? Number((llmCostUsd / resolvedCases).toFixed(4))
            : 0,
          assistedOrders,
          costPerAssistedOrder: assistedOrders
            ? Number((llmCostUsd / assistedOrders).toFixed(4))
            : 0,
          staffHoursSaved,
          attributedRevenue,
          currency: (attributions ?? [])[0]?.currency_code || "USD",
        },
        costByDay: groupByDay(costs ?? [], "created_at"),
      }
    }

    // ── 8. Quality & Reliability (الجودة والموثوقية) ─────────────────────────
    case 8: {
      const [
        { data: toolCalls },
        { data: agentRuns },
        { data: handoffs },
        { data: feedback },
        { data: costs },
      ] = await Promise.all([
        applyTenantAndTime(
          admin.from("tool_calls").select("tool_name, success, latency_ms, error_message, created_at"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin.from("agent_runs").select("status, latency_ms, error_message, started_at"),
          shop,
          sinceIso,
          "started_at"
        ),
        applyTenantAndTime(
          admin.from("human_handoffs").select("reason, created_at"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin
            .from("customer_feedback")
            .select("rating, sentiment, comment_sanitized, created_at"),
          shop,
          sinceIso
        ),
        applyTenantAndTime(
          admin.from("usage_costs").select("cost_usd"),
          shop,
          sinceIso
        ),
      ])

      const tcList = toolCalls ?? []
      const tcTotal = tcList.length
      const tcSuccess = tcList.filter((t: any) => t.success).length
      const tcFailed = tcTotal - tcSuccess
      const toolSuccessRate = computeRate(tcSuccess, tcTotal)

      const failedSearches = tcList.filter(
        (t: any) => !t.success && String(t.tool_name).includes("search")
      ).length

      const runLatencies = (agentRuns ?? [])
        .map((r: any) => Number(r.latency_ms))
        .filter((n: number) => Number.isFinite(n) && n > 0)
      const avgLatencyMs = Math.round(computeAverage(runLatencies))
      const p95LatencyMs = Math.round(computePercentile(runLatencies, 95))

      const negativeFeedback = (feedback ?? []).filter(
        (f: any) => f.sentiment === "negative" || Number(f.rating) <= 2
      )

      const totalCost = (costs ?? []).reduce(
        (sum: number, c: any) => sum + Number(c.cost_usd || 0),
        0
      )
      const totalRuns = (agentRuns ?? []).length
      const llmCostPerTask = totalRuns
        ? Number((totalCost / totalRuns).toFixed(4))
        : 0

      // Group tool breakdown
      const toolStatsMap = new Map<
        string,
        { toolName: string; total: number; success: number; failed: number; avgLatencyMs: number; latencies: number[] }
      >()
      for (const tc of tcList) {
        if (!toolStatsMap.has(tc.tool_name)) {
          toolStatsMap.set(tc.tool_name, {
            toolName: tc.tool_name,
            total: 0,
            success: 0,
            failed: 0,
            avgLatencyMs: 0,
            latencies: [],
          })
        }
        const st = toolStatsMap.get(tc.tool_name)!
        st.total++
        if (tc.success) st.success++
        else st.failed++
        if (tc.latency_ms) st.latencies.push(Number(tc.latency_ms))
      }
      const toolBreakdown = Array.from(toolStatsMap.values()).map((st) => ({
        toolName: st.toolName,
        total: st.total,
        success: st.success,
        failed: st.failed,
        successRate: computeRate(st.success, st.total),
        avgLatencyMs: Math.round(computeAverage(st.latencies)),
      }))

      // Handoff reasons
      const reasonMap = new Map<string, number>()
      for (const h of handoffs ?? []) {
        const r = h.reason || "Unspecified"
        reasonMap.set(r, (reasonMap.get(r) || 0) + 1)
      }
      const handoffReasons = Array.from(reasonMap.entries())
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 8)

      return {
        kpis: {
          toolSuccessRate,
          tcTotal,
          tcFailed,
          avgLatencyMs,
          p95LatencyMs,
          failedSearches,
          negativeFeedbackCount: negativeFeedback.length,
          handoffCount: (handoffs ?? []).length,
          llmCostPerTask,
        },
        toolBreakdown,
        handoffReasons,
        negativeFeedback: negativeFeedback.slice(0, 15),
      }
    }

    default:
      return { error: "Invalid section (expected 1..8)" }
  }
}
