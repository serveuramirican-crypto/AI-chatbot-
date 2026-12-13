import crypto from "crypto"
import { getSupabaseAdmin } from "../supabase-server"
import {
  AnalyticsEventInputSchema,
  sanitizeAnalyticsPayload,
  toDecimalCost,
  toDecimalMoney,
  type AnalyticsEventInput,
} from "@/types/database"

export async function recordAnalyticsEvent(
  rawInput: AnalyticsEventInput
): Promise<{ ok: boolean; eventId?: string; duplicate?: boolean; error?: string }> {
  const parsed = AnalyticsEventInputSchema.safeParse(rawInput)
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues.map((i) => i.message).join("; "),
    }
  }

  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const data = parsed.data
  const eventId = data.event_id || crypto.randomUUID()
  const sanitizedPayload = sanitizeAnalyticsPayload(data.event_payload)

  const { error } = await admin.from("analytics_events").upsert(
    {
      event_id: eventId,
      event_name: data.event_name,
      tenant_id: data.tenant_id,
      shop_domain: data.shop_domain,
      visitor_id: data.visitor_id ?? null,
      session_id: data.session_id ?? null,
      conversation_id: data.conversation_id ?? null,
      message_id: data.message_id ?? null,
      agent_run_id: data.agent_run_id ?? null,
      tool_call_id: data.tool_call_id ?? null,
      cart_id: data.cart_id ?? null,
      checkout_id: data.checkout_id ?? null,
      order_id: data.order_id ?? null,
      attribution_id: data.attribution_id ?? null,
      actor_type: data.actor_type,
      event_timestamp: data.event_timestamp ?? new Date().toISOString(),
      event_payload: sanitizedPayload,
      idempotency_key: data.idempotency_key,
    },
    { onConflict: "idempotency_key", ignoreDuplicates: true }
  )

  if (error) return { ok: false, error: error.message }
  return { ok: true, eventId }
}

export async function recordProductImpression(params: {
  tenantId: string
  shopDomain: string
  shopifyProductId: string
  shopifyVariantId?: string
  sessionId?: string
  conversationId?: string
  messageId?: string
  agentRunId?: string
  toolCallId?: string
  positionIndex?: number
  idempotencyKey: string
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const { error } = await admin.from("product_impressions").upsert(
    {
      event_id: crypto.randomUUID(),
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      session_id: params.sessionId ?? null,
      conversation_id: params.conversationId ?? null,
      message_id: params.messageId ?? null,
      agent_run_id: params.agentRunId ?? null,
      tool_call_id: params.toolCallId ?? null,
      shopify_product_id: params.shopifyProductId,
      shopify_variant_id: params.shopifyVariantId ?? null,
      position_index: params.positionIndex ?? null,
      idempotency_key: params.idempotencyKey,
    },
    { onConflict: "idempotency_key", ignoreDuplicates: true }
  )
  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function recordProductClick(params: {
  tenantId: string
  shopDomain: string
  shopifyProductId: string
  shopifyVariantId?: string
  clickTarget?: string
  sessionId?: string
  conversationId?: string
  messageId?: string
  idempotencyKey: string
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const { error } = await admin.from("product_clicks").upsert(
    {
      event_id: crypto.randomUUID(),
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      session_id: params.sessionId ?? null,
      conversation_id: params.conversationId ?? null,
      message_id: params.messageId ?? null,
      shopify_product_id: params.shopifyProductId,
      shopify_variant_id: params.shopifyVariantId ?? null,
      click_target: params.clickTarget ?? null,
      idempotency_key: params.idempotencyKey,
    },
    { onConflict: "idempotency_key", ignoreDuplicates: true }
  )
  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function recordCartEvent(params: {
  tenantId: string
  shopDomain: string
  action: "cart:get" | "cart:add" | "cart:update" | "cart:remove" | "cart:clear"
  cartId?: string
  sessionId?: string
  conversationId?: string
  messageId?: string
  agentRunId?: string
  toolCallId?: string
  shopifyVariantId?: string
  quantity?: number
  verifiedCartTotal?: number | string
  currencyCode?: string
  confirmedByCustomer?: boolean
  success?: boolean
  idempotencyKey: string
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const { error } = await admin.from("cart_events").upsert(
    {
      event_id: crypto.randomUUID(),
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      session_id: params.sessionId ?? null,
      conversation_id: params.conversationId ?? null,
      message_id: params.messageId ?? null,
      agent_run_id: params.agentRunId ?? null,
      tool_call_id: params.toolCallId ?? null,
      cart_id: params.cartId ?? null,
      action: params.action,
      shopify_variant_id: params.shopifyVariantId ?? null,
      quantity: params.quantity ?? null,
      verified_cart_total:
        params.verifiedCartTotal !== undefined
          ? toDecimalMoney(params.verifiedCartTotal)
          : null,
      currency_code: params.currencyCode ?? "USD",
      confirmed_by_customer: params.confirmedByCustomer ?? true,
      success: params.success ?? true,
      idempotency_key: params.idempotencyKey,
    },
    { onConflict: "idempotency_key", ignoreDuplicates: true }
  )
  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function recordCheckoutAssistanceEvent(params: {
  tenantId: string
  shopDomain: string
  stage: "redirect_proposed" | "redirect_confirmed" | "checkout_opened" | "checkout_completed"
  sessionId?: string
  conversationId?: string
  cartId?: string
  checkoutId?: string
  attributionId?: string
  idempotencyKey: string
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const { error } = await admin.from("checkout_assistance_events").upsert(
    {
      event_id: crypto.randomUUID(),
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      session_id: params.sessionId ?? null,
      conversation_id: params.conversationId ?? null,
      cart_id: params.cartId ?? null,
      checkout_id: params.checkoutId ?? null,
      attribution_id: params.attributionId ?? null,
      stage: params.stage,
      idempotency_key: params.idempotencyKey,
    },
    { onConflict: "idempotency_key", ignoreDuplicates: true }
  )
  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function recordSupportEvent(params: {
  tenantId: string
  shopDomain: string
  eventType:
    | "order_lookup_success"
    | "order_lookup_denied"
    | "order_lookup_rate_limited"
    | "faq_answered"
    | "return_requested"
    | "ticket_created"
    | "human_escalated"
  resolvedByAi?: boolean
  sessionId?: string
  conversationId?: string
  agentRunId?: string
  toolCallId?: string
  idempotencyKey: string
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const { error } = await admin.from("support_events").upsert(
    {
      event_id: crypto.randomUUID(),
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      session_id: params.sessionId ?? null,
      conversation_id: params.conversationId ?? null,
      agent_run_id: params.agentRunId ?? null,
      tool_call_id: params.toolCallId ?? null,
      event_type: params.eventType,
      resolved_by_ai: params.resolvedByAi ?? false,
      idempotency_key: params.idempotencyKey,
    },
    { onConflict: "idempotency_key", ignoreDuplicates: true }
  )
  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function recordCustomerFeedback(params: {
  tenantId: string
  shopDomain: string
  rating: number
  sentiment?: "positive" | "neutral" | "negative"
  commentSanitized?: string
  sessionId?: string
  conversationId?: string
  messageId?: string
  idempotencyKey: string
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const { error } = await admin.from("customer_feedback").upsert(
    {
      event_id: crypto.randomUUID(),
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      session_id: params.sessionId ?? null,
      conversation_id: params.conversationId ?? null,
      message_id: params.messageId ?? null,
      rating: params.rating,
      sentiment: params.sentiment ?? null,
      comment_sanitized: params.commentSanitized ?? null,
      idempotency_key: params.idempotencyKey,
    },
    { onConflict: "idempotency_key", ignoreDuplicates: true }
  )
  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function recordUsageCost(params: {
  tenantId: string
  shopDomain: string
  agentRunId?: string
  sessionId?: string
  conversationId?: string
  provider: string
  modelId: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
  costUsd: number | string
  idempotencyKey: string
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const { error } = await admin.from("usage_costs").upsert(
    {
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      agent_run_id: params.agentRunId ?? null,
      session_id: params.sessionId ?? null,
      conversation_id: params.conversationId ?? null,
      provider: params.provider,
      model_id: params.modelId,
      prompt_tokens: params.promptTokens,
      completion_tokens: params.completionTokens,
      total_tokens: params.totalTokens,
      cost_usd: toDecimalCost(params.costUsd),
      idempotency_key: params.idempotencyKey,
    },
    { onConflict: "idempotency_key", ignoreDuplicates: true }
  )
  return error ? { ok: false, error: error.message } : { ok: true }
}
