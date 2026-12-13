import crypto from "crypto"
import { getSupabaseAdmin } from "../supabase-server"
import { toDecimalMoney, type AttributionCategory } from "@/types/database"

export async function upsertCartAndItems(params: {
  tenantId: string
  shopDomain: string
  cartId: string
  sessionId?: string
  visitorId?: string
  attributionId?: string
  currencyCode: string
  subtotalAmount: number | string
  itemCount: number
  items: Array<{
    lineKey?: string
    shopifyProductId?: string
    shopifyVariantId: string
    productTitle: string
    variantTitle?: string
    quantity: number
    unitPrice: number | string
    lineTotal: number | string
    addedByAi?: boolean
    recommendedMessageId?: string
    recommendedToolCallId?: string
  }>
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const now = new Date().toISOString()

  const { error: cartErr } = await admin.from("carts").upsert(
    {
      cart_id: params.cartId,
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      session_id: params.sessionId ?? null,
      visitor_id: params.visitorId ?? null,
      attribution_id: params.attributionId ?? null,
      currency_code: params.currencyCode,
      subtotal_amount: toDecimalMoney(params.subtotalAmount),
      item_count: params.itemCount,
      updated_at: now,
    },
    { onConflict: "tenant_id,cart_id" }
  )
  if (cartErr) return { ok: false, error: cartErr.message }

  if (params.items.length > 0) {
    const rows = params.items.map((item) => ({
      cart_id: params.cartId,
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      line_key: item.lineKey ?? null,
      shopify_product_id: item.shopifyProductId ?? null,
      shopify_variant_id: item.shopifyVariantId,
      product_title: item.productTitle,
      variant_title: item.variantTitle ?? null,
      quantity: item.quantity,
      unit_price: toDecimalMoney(item.unitPrice),
      line_total: toDecimalMoney(item.lineTotal),
      added_by_ai: item.addedByAi ?? false,
      recommended_message_id: item.recommendedMessageId ?? null,
      recommended_tool_call_id: item.recommendedToolCallId ?? null,
      updated_at: now,
    }))

    const { error: itemsErr } = await admin
      .from("cart_items")
      .upsert(rows, { onConflict: "tenant_id,cart_id,shopify_variant_id" })

    if (itemsErr) return { ok: false, error: itemsErr.message }
  }

  return { ok: true }
}

export async function upsertCheckoutSession(params: {
  tenantId: string
  shopDomain: string
  checkoutId: string
  cartId?: string
  sessionId?: string
  attributionId?: string
  checkoutUrl?: string
  currencyCode: string
  totalAmount: number | string
  status: "started" | "completed" | "abandoned"
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const { error } = await admin.from("checkout_sessions").upsert(
    {
      checkout_id: params.checkoutId,
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      cart_id: params.cartId ?? null,
      session_id: params.sessionId ?? null,
      attribution_id: params.attributionId ?? null,
      checkout_url: params.checkoutUrl ?? null,
      currency_code: params.currencyCode,
      total_amount: toDecimalMoney(params.totalAmount),
      status: params.status,
      ...(params.status === "completed" ? { completed_at: new Date().toISOString() } : {}),
    },
    { onConflict: "tenant_id,checkout_id" }
  )

  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function upsertOrderAndItems(params: {
  tenantId: string
  shopDomain: string
  orderId: string
  orderName: string
  customerId?: string
  customerEmail?: string
  checkoutId?: string
  cartId?: string
  currencyCode: string
  subtotalPrice: number | string
  totalTax: number | string
  totalShipping: number | string
  totalPrice: number | string
  financialStatus: string
  fulfillmentStatus: string
  shopifyCreatedAt?: string
  items: Array<{
    lineItemId: string
    shopifyProductId?: string
    shopifyVariantId?: string
    title: string
    variantTitle?: string
    quantity: number
    unitPrice: number | string
    lineTotal: number | string
  }>
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const emailHash = params.customerEmail
    ? crypto
        .createHash("sha256")
        .update(params.customerEmail.trim().toLowerCase())
        .digest("hex")
    : null

  const { error: orderErr } = await admin.from("orders").upsert(
    {
      order_id: params.orderId,
      order_name: params.orderName,
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      customer_id: params.customerId ?? null,
      customer_email_hash: emailHash,
      checkout_id: params.checkoutId ?? null,
      cart_id: params.cartId ?? null,
      currency_code: params.currencyCode,
      subtotal_price: toDecimalMoney(params.subtotalPrice),
      total_tax: toDecimalMoney(params.totalTax),
      total_shipping: toDecimalMoney(params.totalShipping),
      total_price: toDecimalMoney(params.totalPrice),
      financial_status: params.financialStatus,
      fulfillment_status: params.fulfillmentStatus,
      shopify_created_at: params.shopifyCreatedAt ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "tenant_id,order_id" }
  )
  if (orderErr) return { ok: false, error: orderErr.message }

  if (params.items.length > 0) {
    const rows = params.items.map((item) => ({
      order_id: params.orderId,
      line_item_id: item.lineItemId,
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      shopify_product_id: item.shopifyProductId ?? null,
      shopify_variant_id: item.shopifyVariantId ?? null,
      title: item.title,
      variant_title: item.variantTitle ?? null,
      quantity: item.quantity,
      unit_price: toDecimalMoney(item.unitPrice),
      line_total: toDecimalMoney(item.lineTotal),
    }))

    const { error: itemsErr } = await admin
      .from("order_items")
      .upsert(rows, { onConflict: "tenant_id,order_id,line_item_id" })

    if (itemsErr) return { ok: false, error: itemsErr.message }
  }

  return { ok: true }
}

export async function recordOrderAttribution(params: {
  attributionId: string
  tenantId: string
  shopDomain: string
  orderId: string
  orderName?: string
  visitorId?: string
  sessionId?: string
  conversationId?: string
  messageId?: string
  agentRunId?: string
  toolCallId?: string
  cartId?: string
  checkoutId?: string
  attributionCategory: AttributionCategory
  currencyCode: string
  attributedAmount: number | string
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const { error } = await admin.from("order_attributions").upsert(
    {
      attribution_id: params.attributionId,
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      order_id: params.orderId,
      order_name: params.orderName ?? null,
      visitor_id: params.visitorId ?? null,
      session_id: params.sessionId ?? null,
      conversation_id: params.conversationId ?? null,
      message_id: params.messageId ?? null,
      agent_run_id: params.agentRunId ?? null,
      tool_call_id: params.toolCallId ?? null,
      cart_id: params.cartId ?? null,
      checkout_id: params.checkoutId ?? null,
      attribution_category: params.attributionCategory,
      currency_code: params.currencyCode,
      attributed_amount: toDecimalMoney(params.attributedAmount),
    },
    { onConflict: "tenant_id,order_id" }
  )

  return error ? { ok: false, error: error.message } : { ok: true }
}
