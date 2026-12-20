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
      // Phase 4 will attach full order attribution & analytics processing here.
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
