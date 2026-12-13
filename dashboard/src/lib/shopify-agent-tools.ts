import { z } from "zod"
import {
  compareShopifyProducts,
  getShopifyProductDetails,
  searchShopifyProducts,
} from "./shopify-catalog"
import { getVariantInventory } from "./shopify-inventory"
import { getVerifiedShopifyOrder } from "./shopify-orders"
import { getStoredShopifySession } from "./shopify-store"
import { resolveOrCreateTenant } from "./db/tenants"
import {
  createHumanHandoff,
  createReturnRequest,
  createSupportTicket,
} from "./db/support"
import { getSupabaseAdmin } from "./supabase-server"
import {
  CHECK_SHOPIFY_INVENTORY_TOOL_SCHEMA,
  COMPARE_SHOPIFY_PRODUCTS_TOOL_SCHEMA,
  CREATE_RETURN_REQUEST_TOOL_SCHEMA,
  CREATE_SUPPORT_TICKET_TOOL_SCHEMA,
  ESCALATE_TO_HUMAN_TOOL_SCHEMA,
  GET_SHOPIFY_PRODUCT_DETAILS_TOOL_SCHEMA,
  LOOKUP_VERIFIED_ORDER_TOOL_SCHEMA,
  PROPOSE_CART_ACTION_TOOL_SCHEMA,
  SEARCH_SHOPIFY_PRODUCTS_TOOL_SCHEMA,
} from "../types/agent"

export const SHOPIFY_CAPABILITY_IDS = [
  "shopify_product_search",
  "shopify_inventory",
  "shopify_cart_checkout",
  "shopify_order_tracking",
  "shopify_return_requests",
  "shopify_support_tickets",
  "shopify_human_handoff",
] as const

export type ShopifyCapabilityId = (typeof SHOPIFY_CAPABILITY_IDS)[number]

const CAPABILITY_TOOL_MAP: Record<ShopifyCapabilityId, readonly any[]> = {
  shopify_product_search: [
    SEARCH_SHOPIFY_PRODUCTS_TOOL_SCHEMA,
    GET_SHOPIFY_PRODUCT_DETAILS_TOOL_SCHEMA,
    COMPARE_SHOPIFY_PRODUCTS_TOOL_SCHEMA,
  ],
  shopify_inventory: [CHECK_SHOPIFY_INVENTORY_TOOL_SCHEMA],
  shopify_cart_checkout: [PROPOSE_CART_ACTION_TOOL_SCHEMA],
  shopify_order_tracking: [LOOKUP_VERIFIED_ORDER_TOOL_SCHEMA],
  shopify_return_requests: [CREATE_RETURN_REQUEST_TOOL_SCHEMA],
  shopify_support_tickets: [CREATE_SUPPORT_TICKET_TOOL_SCHEMA],
  shopify_human_handoff: [ESCALATE_TO_HUMAN_TOOL_SCHEMA],
}

export function resolveEnabledShopifyTools(enabledIds: Set<string>): {
  schemas: Array<{ type: "function"; function: any }>
  allowedToolNames: Set<string>
} {
  const schemas: Array<{ type: "function"; function: any }> = []
  const allowedToolNames = new Set<string>()

  for (const capId of SHOPIFY_CAPABILITY_IDS) {
    if (!enabledIds.has(capId)) continue
    for (const fnSchema of CAPABILITY_TOOL_MAP[capId]) {
      if (!allowedToolNames.has(fnSchema.name)) {
        allowedToolNames.add(fnSchema.name)
        schemas.push({ type: "function", function: fnSchema })
      }
    }
  }

  return { schemas, allowedToolNames }
}

export const SHOPIFY_AGENT_TOOL_NAMES = new Set([
  "search_shopify_products",
  "get_shopify_product_details",
  "compare_shopify_products",
  "check_shopify_inventory",
  "propose_cart_action",
  "lookup_verified_order",
  "create_return_request",
  "create_support_ticket",
  "escalate_to_human",
])

// ── Rate-limit store for failed order lookups (5 attempts / 15 min per session) ─
const orderLookupFailures = new Map<string, { count: number; resetAt: number }>()

function checkOrderLookupRateLimit(key: string): boolean {
  const now = Date.now()
  const entry = orderLookupFailures.get(key)
  if (!entry || now > entry.resetAt) return true
  return entry.count < 5
}

function recordOrderLookupFailure(key: string) {
  const now = Date.now()
  const entry = orderLookupFailures.get(key)
  if (!entry || now > entry.resetAt) {
    orderLookupFailures.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 })
  } else {
    entry.count += 1
  }
}

// ── Zod Schemas ───────────────────────────────────────────────────────────────

const searchSchema = z.object({
  query: z.string().min(1).max(200),
  price_max: z.number().positive().optional(),
  available_only: z.boolean().optional(),
  limit: z.number().int().min(1).max(15).optional(),
})

const detailsSchema = z
  .object({
    handle: z.string().min(1).max(200).optional(),
    product_id: z.string().min(1).max(200).optional(),
  })
  .refine((d) => Boolean(d.handle || d.product_id), {
    message: "Either handle or product_id is required.",
  })

const compareSchema = z.object({
  identifiers: z.array(z.string().min(1)).min(2).max(4),
})

const inventorySchema = z.object({
  variant_id: z.string().min(1).max(128),
})

const proposeCartSchema = z
  .object({
    action: z.enum([
      "cart:add",
      "cart:update",
      "cart:remove",
      "cart:clear",
      "checkout:redirect",
    ]),
    variant_id: z.string().regex(/^\d+$/).optional(),
    quantity: z.number().int().min(0).max(99).optional(),
    product_title: z.string().min(1).max(200),
    variant_title: z.string().max(200).optional(),
    price: z.string().max(50).optional(),
    currency_code: z.string().max(10).optional(),
    image_url: z.string().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.action === "cart:add") {
      if (!val.variant_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "variant_id is required for cart:add",
        })
      }
      if (!val.quantity || val.quantity < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "quantity >= 1 is required for cart:add",
        })
      }
    }
  })

const orderLookupSchema = z.object({
  order_name: z.string().min(1).max(50),
  customer_email: z.string().email().max(255),
})

const returnRequestSchema = z.object({
  order_id: z.string().min(1).max(128),
  order_name: z.string().min(1).max(50),
  reason: z.string().min(3).max(500),
  items: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        quantity: z.number().int().min(1).max(99),
      })
    )
    .min(1),
})

const supportTicketSchema = z.object({
  subject: z.string().min(3).max(200),
  summary: z.string().min(5).max(2000),
  category: z.string().max(50).optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  order_name: z.string().max(50).optional(),
  customer_email: z.string().email().max(255).optional(),
})

const escalateSchema = z.object({
  reason: z.string().min(3).max(500),
})

export async function executeShopifyAgentTool(
  toolName: string,
  rawArgs: unknown,
  context?: { sessionId?: string; allowedToolNames?: Set<string> }
): Promise<string> {
  if (context?.allowedToolNames && !context.allowedToolNames.has(toolName)) {
    return JSON.stringify({
      ok: false,
      error: `Tool "${toolName}" is disabled in this agent's Capabilities.`,
    })
  }

  if (toolName === "propose_cart_action") {
    const parsed = proposeCartSchema.safeParse(rawArgs)
    if (!parsed.success) {
      return JSON.stringify({
        ok: false,
        error: parsed.error.issues.map((i) => i.message).join("; "),
      })
    }
    const proposal = {
      action: parsed.data.action,
      variantId: parsed.data.variant_id,
      quantity:
        parsed.data.quantity ?? (parsed.data.action === "cart:add" ? 1 : undefined),
      productTitle: parsed.data.product_title,
      variantTitle: parsed.data.variant_title,
      price: parsed.data.price,
      currencyCode: parsed.data.currency_code,
      imageUrl: parsed.data.image_url,
      requiresConfirmation: true,
    }
    return (
      "Cart proposal validated. Include this exact XML block in your reply so the customer can explicitly confirm before any cart mutation happens:\n" +
      `<cart_proposal>${JSON.stringify(proposal)}</cart_proposal>`
    )
  }

  const session = await getStoredShopifySession()

  // DB-backed support tools (work even if store connection uses env/supabase)
  if (
    toolName === "create_return_request" ||
    toolName === "create_support_ticket" ||
    toolName === "escalate_to_human"
  ) {
    const shopDomain = session.shopDomain || "1tiz0x-q8.myshopify.com"
    const tenant = await resolveOrCreateTenant(shopDomain)
    if (!tenant) {
      return JSON.stringify({
        ok: false,
        error: "Could not resolve store tenant for support action.",
      })
    }

    if (toolName === "create_return_request") {
      const parsed = returnRequestSchema.safeParse(rawArgs)
      if (!parsed.success) {
        return JSON.stringify({
          ok: false,
          error: parsed.error.issues.map((i) => i.message).join("; "),
        })
      }
      const res = await createReturnRequest({
        tenantId: tenant.id,
        shopDomain,
        sessionId: context?.sessionId,
        orderId: parsed.data.order_id,
        orderName: parsed.data.order_name,
        items: parsed.data.items,
        reason: parsed.data.reason,
      })
      return JSON.stringify(res)
    }

    if (toolName === "create_support_ticket") {
      const parsed = supportTicketSchema.safeParse(rawArgs)
      if (!parsed.success) {
        return JSON.stringify({
          ok: false,
          error: parsed.error.issues.map((i) => i.message).join("; "),
        })
      }
      const res = await createSupportTicket({
        tenantId: tenant.id,
        shopDomain,
        sessionId: context?.sessionId,
        orderName: parsed.data.order_name,
        customerEmail: parsed.data.customer_email,
        category: parsed.data.category,
        priority: parsed.data.priority,
        subject: parsed.data.subject,
        summary: parsed.data.summary,
      })
      return JSON.stringify(res)
    }

    if (toolName === "escalate_to_human") {
      const parsed = escalateSchema.safeParse(rawArgs)
      if (!parsed.success) {
        return JSON.stringify({
          ok: false,
          error: parsed.error.issues.map((i) => i.message).join("; "),
        })
      }
      const sid = context?.sessionId || "unknown_session"
      const handoff = await createHumanHandoff({
        tenantId: tenant.id,
        shopDomain,
        sessionId: sid,
        conversationId: sid,
        reason: parsed.data.reason,
      })
      const admin = getSupabaseAdmin()
      if (admin && context?.sessionId) {
        await admin
          .from("chat_sessions")
          .update({ is_taken_over: true })
          .eq("id", context.sessionId)
      }
      return JSON.stringify(handoff)
    }
  }

  if (!session.accessToken || !session.shopDomain) {
    return JSON.stringify({
      ok: false,
      error: "Shopify store is not connected. Do not invent store data.",
    })
  }

  if (toolName === "search_shopify_products") {
    const parsed = searchSchema.safeParse(rawArgs)
    if (!parsed.success) {
      return JSON.stringify({
        ok: false,
        error: parsed.error.issues.map((i) => i.message).join("; "),
      })
    }
    return JSON.stringify(
      await searchShopifyProducts(session.shopDomain, session.accessToken, {
        query: parsed.data.query,
        priceMax: parsed.data.price_max,
        availableOnly: parsed.data.available_only,
        limit: parsed.data.limit,
      })
    )
  }

  if (toolName === "get_shopify_product_details") {
    const parsed = detailsSchema.safeParse(rawArgs)
    if (!parsed.success) {
      return JSON.stringify({
        ok: false,
        error: parsed.error.issues.map((i) => i.message).join("; "),
      })
    }
    return JSON.stringify(
      await getShopifyProductDetails(session.shopDomain, session.accessToken, {
        handle: parsed.data.handle,
        productId: parsed.data.product_id,
      })
    )
  }

  if (toolName === "compare_shopify_products") {
    const parsed = compareSchema.safeParse(rawArgs)
    if (!parsed.success) {
      return JSON.stringify({
        ok: false,
        error: parsed.error.issues.map((i) => i.message).join("; "),
      })
    }
    return JSON.stringify(
      await compareShopifyProducts(
        session.shopDomain,
        session.accessToken,
        parsed.data.identifiers
      )
    )
  }

  if (toolName === "check_shopify_inventory") {
    const parsed = inventorySchema.safeParse(rawArgs)
    if (!parsed.success) {
      return JSON.stringify({
        ok: false,
        error: parsed.error.issues.map((i) => i.message).join("; "),
      })
    }
    return JSON.stringify(
      await getVariantInventory(
        session.shopDomain,
        session.accessToken,
        parsed.data.variant_id
      )
    )
  }

  if (toolName === "lookup_verified_order") {
    const parsed = orderLookupSchema.safeParse(rawArgs)
    if (!parsed.success) {
      return JSON.stringify({
        ok: false,
        error: parsed.error.issues.map((i) => i.message).join("; "),
      })
    }
    const rateKey = context?.sessionId || session.shopDomain
    if (!checkOrderLookupRateLimit(rateKey)) {
      return JSON.stringify({
        ok: false,
        rateLimited: true,
        error: "Too many failed order lookup attempts. Please wait or escalate to human support.",
      })
    }
    const res = await getVerifiedShopifyOrder(
      session.shopDomain,
      session.accessToken,
      {
        orderName: parsed.data.order_name,
        customerEmail: parsed.data.customer_email,
      }
    )
    if (!res.ok || !res.authorized) {
      recordOrderLookupFailure(rateKey)
    }
    return JSON.stringify(res)
  }

  return JSON.stringify({ ok: false, error: `Unknown Shopify tool: ${toolName}` })
}
