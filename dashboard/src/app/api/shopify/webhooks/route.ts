import crypto from "crypto"
import { NextRequest, NextResponse } from "next/server"
import {
  getShopifyConfig,
  sanitizeShopDomain,
  verifyShopifyWebhookHmac,
} from "@/lib/shopify"
import { clearStoredShopifySession } from "@/lib/shopify-store"
import { getSupabaseAdmin } from "@/lib/supabase-server"
import {
  deleteShopifyProductFromWebhook,
  upsertSingleShopifyProductFromWebhook,
} from "@/lib/shopify-sync"
import { upsertOrderAndItems, recordOrderAttribution } from "@/lib/db/ecommerce"
import { recordCheckoutAssistanceEvent } from "@/lib/db/analytics"
import { resolveOrCreateTenant } from "@/lib/db/tenants"

const processedWebhookMemory = new Set<string>()
const MAX_MEMORY_WEBHOOK_IDS = 1000

function rememberWebhookId(id: string) {
  if (processedWebhookMemory.size >= MAX_MEMORY_WEBHOOK_IDS) {
    const first = processedWebhookMemory.values().next().value
    if (first) processedWebhookMemory.delete(first)
  }
  processedWebhookMemory.add(id)
}

export async function POST(req: NextRequest) {
  const config = getShopifyConfig()
  if (!config.clientSecret) {
    return NextResponse.json(
      { error: "SHOPIFY_CLIENT_SECRET is not configured." },
      { status: 500 }
    )
  }

  const rawBody = await req.text()
  const hmacHeader = req.headers.get("x-shopify-hmac-sha256")
  const topic = req.headers.get("x-shopify-topic") || "unknown"
  const shopDomain = sanitizeShopDomain(
    req.headers.get("x-shopify-shop-domain") || ""
  )
  const webhookId =
    req.headers.get("x-shopify-webhook-id") ||
    crypto.createHash("sha256").update(`${topic}:${shopDomain}:${rawBody}`).digest("hex")

  if (!verifyShopifyWebhookHmac(rawBody, hmacHeader, config.clientSecret)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 })
  }

  if (!shopDomain) {
    return NextResponse.json({ error: "Invalid shop domain" }, { status: 400 })
  }

  // Idempotency check (memory + Supabase webhook_events)
  if (processedWebhookMemory.has(webhookId)) {
    return NextResponse.json({ ok: true, duplicate: true })
  }

  const payloadHash = crypto.createHash("sha256").update(rawBody).digest("hex")
  const admin = getSupabaseAdmin()
  let tenantId: string | null = null

  if (admin) {
    const { data: existing } = await admin
      .from("webhook_events")
      .select("id")
      .eq("webhook_id", webhookId)
      .maybeSingle()

    if (existing) {
      rememberWebhookId(webhookId)
      return NextResponse.json({ ok: true, duplicate: true })
    }

    const { data: tenant } = await admin
      .from("tenants")
      .select("id")
      .eq("shop_domain", shopDomain)
      .maybeSingle()
    tenantId = tenant?.id ?? null
  }

  let status: "processed" | "ignored" | "failed" = "processed"
  let errorMessage: string | null = null

  try {
    if (topic === "app/uninstalled") {
      await clearStoredShopifySession(shopDomain)
      if (admin && tenantId) {
        await admin
          .from("tenants")
          .update({ status: "uninstalled", updated_at: new Date().toISOString() })
          .eq("id", tenantId)
      }
    } else if (topic === "products/create" || topic === "products/update") {
      const payload = JSON.parse(rawBody)
      await upsertSingleShopifyProductFromWebhook(shopDomain, payload, tenantId)
      status = "processed"
    } else if (topic === "products/delete") {
      const payload = JSON.parse(rawBody)
      await deleteShopifyProductFromWebhook(shopDomain, payload?.handle)
      status = "processed"
    } else if (
      topic === "orders/create" ||
      topic === "orders/paid" ||
      topic === "orders/fulfilled"
    ) {
      const payload = JSON.parse(rawBody)
      let resolvedTenantId = tenantId
      if (!resolvedTenantId) {
        const tenant = await resolveOrCreateTenant(shopDomain)
        resolvedTenantId = tenant?.id ?? null
      }
      if (admin && resolvedTenantId && payload?.id) {
        const orderId = String(payload.id)
        const orderName = String(payload.name || `#${orderId}`)
        const cartToken = payload.cart_token ? String(payload.cart_token) : undefined
        const checkoutToken = payload.checkout_token ? String(payload.checkout_token) : undefined
        const lineItems = Array.isArray(payload.line_items)
          ? payload.line_items.map((li: any) => ({
              lineItemId: String(li.id),
              shopifyProductId: li.product_id ? String(li.product_id) : undefined,
              shopifyVariantId: li.variant_id ? String(li.variant_id) : undefined,
              title: String(li.title || "Item"),
              variantTitle: li.variant_title ? String(li.variant_title) : undefined,
              quantity: Number(li.quantity || 1),
              unitPrice: li.price || "0.00",
              lineTotal: (Number(li.price || 0) * Number(li.quantity || 1)).toFixed(2),
            }))
          : []

        await upsertOrderAndItems({
          tenantId: resolvedTenantId,
          shopDomain,
          orderId,
          orderName,
          customerId: payload.customer?.id ? String(payload.customer.id) : undefined,
          customerEmail: payload.email || payload.contact_email || undefined,
          checkoutId: checkoutToken,
          cartId: cartToken,
          currencyCode: payload.currency || "USD",
          subtotalPrice: payload.subtotal_price || "0.00",
          totalTax: payload.total_tax || "0.00",
          totalShipping:
            payload.total_shipping_price_set?.shop_money?.amount || "0.00",
          totalPrice: payload.total_price || "0.00",
          financialStatus: payload.financial_status || "pending",
          fulfillmentStatus: payload.fulfillment_status || "unfulfilled",
          shopifyCreatedAt: payload.created_at,
          items: lineItems,
        })

        // Attribute order to AI if cart_token or variant matches an AI-added cart item
        const variantIds = lineItems
          .map((li: any) => li.shopifyVariantId)
          .filter(Boolean)
        let matchedCart: { cart_id: string; session_id: string | null } | null = null

        if (cartToken) {
          const { data: c } = await admin
            .from("carts")
            .select("cart_id, session_id")
            .eq("tenant_id", resolvedTenantId)
            .eq("cart_id", cartToken)
            .maybeSingle()
          if (c) matchedCart = c
        }

        if (!matchedCart && variantIds.length > 0) {
          const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()
          const { data: aiItem } = await admin
            .from("cart_items")
            .select("cart_id")
            .eq("tenant_id", resolvedTenantId)
            .eq("added_by_ai", true)
            .in("shopify_variant_id", variantIds)
            .gte("updated_at", since)
            .order("updated_at", { ascending: false })
            .limit(1)
            .maybeSingle()

          if (aiItem?.cart_id) {
            const { data: c } = await admin
              .from("carts")
              .select("cart_id, session_id")
              .eq("tenant_id", resolvedTenantId)
              .eq("cart_id", aiItem.cart_id)
              .maybeSingle()
            matchedCart = c ?? { cart_id: aiItem.cart_id, session_id: null }
          }
        }

        if (matchedCart) {
          await recordOrderAttribution({
            attributionId: `attr_${orderId}`,
            tenantId: resolvedTenantId,
            shopDomain,
            orderId,
            orderName,
            sessionId: matchedCart.session_id ?? undefined,
            conversationId: matchedCart.session_id ?? undefined,
            cartId: matchedCart.cart_id,
            checkoutId: checkoutToken,
            attributionCategory: "ai_assisted",
            currencyCode: payload.currency || "USD",
            attributedAmount: payload.total_price || "0.00",
          })
          await recordCheckoutAssistanceEvent({
            tenantId: resolvedTenantId,
            shopDomain,
            stage: "checkout_completed",
            sessionId: matchedCart.session_id ?? undefined,
            conversationId: matchedCart.session_id ?? undefined,
            cartId: matchedCart.cart_id,
            checkoutId: checkoutToken,
            attributionId: `attr_${orderId}`,
            idempotencyKey: `checkout_completed:${orderId}`,
          })
        }
      }
      status = "processed"
    } else {
      status = "ignored"
    }
  } catch (err) {
    status = "failed"
    errorMessage = err instanceof Error ? err.message : "Webhook processing failed"
  }

  rememberWebhookId(webhookId)

  if (admin) {
    await admin.from("webhook_events").upsert(
      {
        tenant_id: tenantId,
        shop_domain: shopDomain,
        webhook_id: webhookId,
        topic,
        payload_hash: payloadHash,
        status,
        error_message: errorMessage,
        processed_at: new Date().toISOString(),
      },
      { onConflict: "webhook_id" }
    )
  }

  if (status === "failed") {
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 })
  }

  return NextResponse.json({ ok: true, topic, status })
}
