import crypto from "crypto"
import { NextRequest, NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/supabase-server"
import {
  resolveOrCreateTenant,
  upsertVisitorAndSession,
  upsertConversation,
  insertMessage,
} from "@/lib/db/tenants"
import {
  recordAnalyticsEvent,
  recordProductImpression,
  recordProductClick,
  recordCartEvent,
  recordCheckoutAssistanceEvent,
  recordSupportEvent,
  recordCustomerFeedback,
} from "@/lib/db/analytics"
import { upsertCartAndItems } from "@/lib/db/ecommerce"
import { createHumanHandoff } from "@/lib/db/support"

export interface TrackEventPayload {
  type:
    | "session_start"
    | "message"
    | "workflow_step"
    | "product_impression"
    | "product_click"
    | "cart_action"
    | "checkout_event"
    | "feedback"
    | "conversation_status"
  idempotencyKey?: string
  timestamp?: string
  visitorId?: string
  sessionId: string
  conversationId?: string
  workflowId?: string
  messageId?: string
  data?: Record<string, any>
}

async function resolveDefaultShopDomain(requested?: string): Promise<string> {
  const clean = (requested || "").trim().toLowerCase()
  if (clean && clean !== "localhost" && clean !== "127.0.0.1") {
    return clean
  }
  const admin = getSupabaseAdmin()
  if (admin) {
    const { data } = await admin
      .from("shop_installations")
      .select("shop_domain")
      .eq("install_status", "installed")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle()
    if (data?.shop_domain) return data.shop_domain
  }
  return "demo-preview.myshopify.com"
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const rawEvents: TrackEventPayload[] = Array.isArray(body?.events)
      ? body.events
      : body?.type
      ? [body]
      : []

    if (rawEvents.length === 0) {
      return NextResponse.json({ ok: true, processed: 0 })
    }

    const shopDomain = await resolveDefaultShopDomain(body?.shopDomain)
    const tenant = await resolveOrCreateTenant(shopDomain)
    if (!tenant) {
      return NextResponse.json(
        { ok: false, error: "Could not resolve tenant" },
        { status: 500 }
      )
    }

    let processed = 0
    for (const ev of rawEvents) {
      if (!ev?.type || !ev?.sessionId) continue
      const conversationId = ev.conversationId || ev.sessionId
      const visitorId = ev.visitorId || `vis_${ev.sessionId}`
      const idem =
        ev.idempotencyKey ||
        `${ev.type}:${ev.sessionId}:${ev.messageId || ""}:${crypto.randomUUID()}`
      const d = ev.data ?? {}

      if (ev.type === "session_start") {
        await upsertVisitorAndSession({
          tenantId: tenant.id,
          shopDomain: tenant.shop_domain,
          visitorId,
          sessionId: ev.sessionId,
          locale: d.locale,
        })
        await upsertConversation({
          tenantId: tenant.id,
          shopDomain: tenant.shop_domain,
          conversationId,
          sessionId: ev.sessionId,
          visitorId,
          workflowId: ev.workflowId,
          status: "active",
        })
        await recordAnalyticsEvent({
          event_name: "widget_session_started",
          tenant_id: tenant.id,
          shop_domain: tenant.shop_domain,
          visitor_id: visitorId,
          session_id: ev.sessionId,
          conversation_id: conversationId,
          actor_type: "customer",
          event_timestamp: ev.timestamp,
          event_payload: { workflowId: ev.workflowId || null },
          idempotency_key: idem,
        })
        processed++
      } else if (ev.type === "message") {
        await upsertConversation({
          tenantId: tenant.id,
          shopDomain: tenant.shop_domain,
          conversationId,
          sessionId: ev.sessionId,
          visitorId,
          workflowId: ev.workflowId,
        })
        const messageId = ev.messageId || crypto.randomUUID()
        await insertMessage({
          tenantId: tenant.id,
          shopDomain: tenant.shop_domain,
          messageId,
          conversationId,
          sessionId: ev.sessionId,
          role: d.role === "user" ? "user" : "assistant",
          content: String(d.text || ""),
          metadata: {
            nodeId: d.nodeId ?? null,
            nodeType: d.nodeType ?? null,
            latencyMs: d.latencyMs ?? null,
          },
        })
        await recordAnalyticsEvent({
          event_name: d.role === "user" ? "customer_message" : "agent_message",
          tenant_id: tenant.id,
          shop_domain: tenant.shop_domain,
          visitor_id: visitorId,
          session_id: ev.sessionId,
          conversation_id: conversationId,
          message_id: messageId,
          actor_type: d.role === "user" ? "customer" : "ai_agent",
          event_timestamp: ev.timestamp,
          event_payload: {
            latency_ms: typeof d.latencyMs === "number" ? d.latencyMs : undefined,
            node_id: d.nodeId,
            node_type: d.nodeType,
            has_buttons: Boolean(d.hasButtons),
          },
          idempotency_key: idem,
        })
        processed++
      } else if (ev.type === "workflow_step") {
        await recordAnalyticsEvent({
          event_name: `vf_step_${d.nodeType || "node"}`,
          tenant_id: tenant.id,
          shop_domain: tenant.shop_domain,
          visitor_id: visitorId,
          session_id: ev.sessionId,
          conversation_id: conversationId,
          actor_type: "ai_agent",
          event_timestamp: ev.timestamp,
          event_payload: {
            node_id: d.nodeId,
            node_type: d.nodeType,
            node_label: d.nodeLabel,
            status: d.status || "ok",
            summary: d.summary,
          },
          idempotency_key: idem,
        })
        if (d.nodeType === "handoff") {
          await upsertConversation({
            tenantId: tenant.id,
            shopDomain: tenant.shop_domain,
            conversationId,
            sessionId: ev.sessionId,
            visitorId,
            status: "escalated",
          })
          await createHumanHandoff({
            tenantId: tenant.id,
            shopDomain: tenant.shop_domain,
            sessionId: ev.sessionId,
            conversationId,
            reason: String(d.summary || "Workflow handoff node triggered"),
          })
          await recordSupportEvent({
            tenantId: tenant.id,
            shopDomain: tenant.shop_domain,
            sessionId: ev.sessionId,
            conversationId,
            eventType: "human_escalated",
            resolvedByAi: false,
            idempotencyKey: `handoff:${idem}`,
          })
        } else if (d.nodeType === "end") {
          await upsertConversation({
            tenantId: tenant.id,
            shopDomain: tenant.shop_domain,
            conversationId,
            sessionId: ev.sessionId,
            visitorId,
            status: "resolved",
          })
        }
        processed++
      } else if (ev.type === "product_impression") {
        await recordProductImpression({
          tenantId: tenant.id,
          shopDomain: tenant.shop_domain,
          shopifyProductId: String(d.productId || d.productTitle || "unknown"),
          shopifyVariantId: d.variantId ? String(d.variantId) : undefined,
          sessionId: ev.sessionId,
          conversationId,
          messageId: ev.messageId,
          positionIndex: typeof d.positionIndex === "number" ? d.positionIndex : undefined,
          idempotencyKey: idem,
        })
        processed++
      } else if (ev.type === "product_click") {
        await recordProductClick({
          tenantId: tenant.id,
          shopDomain: tenant.shop_domain,
          shopifyProductId: String(d.productId || d.productTitle || "unknown"),
          shopifyVariantId: d.variantId ? String(d.variantId) : undefined,
          clickTarget: d.clickTarget ? String(d.clickTarget) : "product_card",
          sessionId: ev.sessionId,
          conversationId,
          messageId: ev.messageId,
          idempotencyKey: idem,
        })
        processed++
      } else if (ev.type === "cart_action") {
        const action = (d.action || "cart:add") as
          | "cart:get"
          | "cart:add"
          | "cart:update"
          | "cart:remove"
          | "cart:clear"
        await recordCartEvent({
          tenantId: tenant.id,
          shopDomain: tenant.shop_domain,
          action,
          cartId: d.cartId || ev.sessionId,
          sessionId: ev.sessionId,
          conversationId,
          messageId: ev.messageId,
          shopifyVariantId: d.variantId ? String(d.variantId) : undefined,
          quantity: typeof d.quantity === "number" ? d.quantity : 1,
          verifiedCartTotal: d.cartTotal,
          currencyCode: d.currencyCode || "USD",
          confirmedByCustomer: d.confirmedByCustomer ?? true,
          success: d.success ?? true,
          idempotencyKey: idem,
        })
        if (d.success !== false && d.variantId && action === "cart:add") {
          const qty = typeof d.quantity === "number" ? d.quantity : 1
          const unitPrice = Number(d.price || 0) || 0
          await upsertCartAndItems({
            tenantId: tenant.id,
            shopDomain: tenant.shop_domain,
            cartId: d.cartId || ev.sessionId,
            sessionId: ev.sessionId,
            visitorId,
            currencyCode: d.currencyCode || "USD",
            subtotalAmount: d.cartTotal ?? unitPrice * qty,
            itemCount: qty,
            items: [
              {
                shopifyProductId: d.productId ? String(d.productId) : undefined,
                shopifyVariantId: String(d.variantId),
                productTitle: String(d.productTitle || "Product"),
                variantTitle: d.variantTitle ? String(d.variantTitle) : undefined,
                quantity: qty,
                unitPrice,
                lineTotal: unitPrice * qty,
                addedByAi: true,
                recommendedMessageId: ev.messageId,
              },
            ],
          })
        }
        processed++
      } else if (ev.type === "checkout_event") {
        await recordCheckoutAssistanceEvent({
          tenantId: tenant.id,
          shopDomain: tenant.shop_domain,
          stage: d.stage || "redirect_proposed",
          sessionId: ev.sessionId,
          conversationId,
          cartId: d.cartId || ev.sessionId,
          checkoutId: d.checkoutId,
          idempotencyKey: idem,
        })
        processed++
      } else if (ev.type === "feedback") {
        const rating = Number(d.rating || 5)
        await recordCustomerFeedback({
          tenantId: tenant.id,
          shopDomain: tenant.shop_domain,
          rating: Math.min(5, Math.max(1, rating)),
          sentiment: d.sentiment || (rating >= 4 ? "positive" : rating <= 2 ? "negative" : "neutral"),
          commentSanitized: d.comment ? String(d.comment).slice(0, 300) : undefined,
          sessionId: ev.sessionId,
          conversationId,
          messageId: ev.messageId,
          idempotencyKey: idem,
        })
        processed++
      } else if (ev.type === "conversation_status") {
        await upsertConversation({
          tenantId: tenant.id,
          shopDomain: tenant.shop_domain,
          conversationId,
          sessionId: ev.sessionId,
          visitorId,
          status: d.status || "resolved",
        })
        processed++
      }
    }

    return NextResponse.json({ ok: true, processed, shopDomain: tenant.shop_domain })
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to track event" },
      { status: 500 }
    )
  }
}
