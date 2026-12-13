import { z } from "zod"
import {
  compareShopifyProducts,
  getShopifyProductDetails,
  searchShopifyProducts,
} from "./shopify-catalog"
import { getStoredShopifySession } from "./shopify-store"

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

export const SHOPIFY_AGENT_TOOL_NAMES = new Set([
  "search_shopify_products",
  "get_shopify_product_details",
  "compare_shopify_products",
  "propose_cart_action",
])

export async function executeShopifyAgentTool(
  toolName: string,
  rawArgs: unknown
): Promise<string> {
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
      quantity: parsed.data.quantity ?? (parsed.data.action === "cart:add" ? 1 : undefined),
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
  if (!session.accessToken || !session.shopDomain) {
    return JSON.stringify({
      ok: false,
      error: "Shopify store is not connected. Do not invent product data.",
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
    const res = await searchShopifyProducts(session.shopDomain, session.accessToken, {
      query: parsed.data.query,
      priceMax: parsed.data.price_max,
      availableOnly: parsed.data.available_only,
      limit: parsed.data.limit,
    })
    return JSON.stringify(res)
  }

  if (toolName === "get_shopify_product_details") {
    const parsed = detailsSchema.safeParse(rawArgs)
    if (!parsed.success) {
      return JSON.stringify({
        ok: false,
        error: parsed.error.issues.map((i) => i.message).join("; "),
      })
    }
    const res = await getShopifyProductDetails(session.shopDomain, session.accessToken, {
      handle: parsed.data.handle,
      productId: parsed.data.product_id,
    })
    return JSON.stringify(res)
  }

  if (toolName === "compare_shopify_products") {
    const parsed = compareSchema.safeParse(rawArgs)
    if (!parsed.success) {
      return JSON.stringify({
        ok: false,
        error: parsed.error.issues.map((i) => i.message).join("; "),
      })
    }
    const res = await compareShopifyProducts(
      session.shopDomain,
      session.accessToken,
      parsed.data.identifiers
    )
    return JSON.stringify(res)
  }

  return JSON.stringify({ ok: false, error: `Unknown Shopify tool: ${toolName}` })
}
