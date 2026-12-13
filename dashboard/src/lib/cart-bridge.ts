export const ALLOWED_CART_ACTIONS = [
  "cart:get",
  "cart:add",
  "cart:update",
  "cart:remove",
  "cart:clear",
  "checkout:redirect",
] as const

export type CartBridgeAction = (typeof ALLOWED_CART_ACTIONS)[number]

export interface CartBridgeRequest {
  type: "ai-chatbot-cart-request"
  requestId: string
  timestamp: number
  action: CartBridgeAction
  variantId?: string
  lineKey?: string
  quantity?: number
  attributes?: Record<string, string>
}

export interface CartProposal {
  action: "cart:add" | "cart:update" | "cart:remove" | "cart:clear" | "checkout:redirect"
  variantId?: string
  lineKey?: string
  quantity?: number
  productTitle: string
  variantTitle?: string
  price?: string
  currencyCode?: string
  imageUrl?: string
  requiresConfirmation: true
}

export interface ShopifyCartItem {
  key: string
  variant_id: number
  product_title: string
  variant_title: string | null
  quantity: number
  price: number
  final_line_price: number
}

export interface ShopifyCartPayload {
  token?: string
  item_count: number
  total_price: number
  currency: string
  items: ShopifyCartItem[]
  attributes?: Record<string, string>
}

const MAX_TIMESTAMP_SKEW_MS = 30_000

export function validateCartBridgeRequest(
  raw: unknown,
  seenRequestIds: Set<string>,
  nowMs = Date.now()
): { valid: true; request: CartBridgeRequest } | { valid: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { valid: false, error: "Invalid message payload" }
  }

  const msg = raw as Record<string, unknown>
  if (msg.type !== "ai-chatbot-cart-request") {
    return { valid: false, error: "Invalid message type" }
  }

  const requestId = typeof msg.requestId === "string" ? msg.requestId.trim() : ""
  if (!requestId || requestId.length < 8 || requestId.length > 128) {
    return { valid: false, error: "Invalid requestId" }
  }

  if (seenRequestIds.has(requestId)) {
    return { valid: false, error: "Replayed requestId rejected" }
  }

  const timestamp = typeof msg.timestamp === "number" ? msg.timestamp : NaN
  if (!Number.isFinite(timestamp) || Math.abs(nowMs - timestamp) > MAX_TIMESTAMP_SKEW_MS) {
    return { valid: false, error: "Expired or invalid request timestamp" }
  }

  const action = msg.action as CartBridgeAction
  if (!ALLOWED_CART_ACTIONS.includes(action)) {
    return { valid: false, error: "Disallowed cart action" }
  }

  const variantId = msg.variantId !== undefined ? String(msg.variantId).trim() : undefined
  const lineKey = msg.lineKey !== undefined ? String(msg.lineKey).trim() : undefined
  const quantity = msg.quantity !== undefined ? Number(msg.quantity) : undefined

  if (action === "cart:add") {
    if (!variantId || !/^\d+$/.test(variantId)) {
      return { valid: false, error: "cart:add requires a numeric variantId" }
    }
    if (quantity === undefined || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      return { valid: false, error: "cart:add quantity must be an integer between 1 and 99" }
    }
  }

  if (action === "cart:update") {
    if ((!lineKey && (!variantId || !/^\d+$/.test(variantId)))) {
      return { valid: false, error: "cart:update requires lineKey or numeric variantId" }
    }
    if (quantity === undefined || !Number.isInteger(quantity) || quantity < 0 || quantity > 99) {
      return { valid: false, error: "cart:update quantity must be an integer between 0 and 99" }
    }
  }

  if (action === "cart:remove") {
    if (!lineKey && (!variantId || !/^\d+$/.test(variantId))) {
      return { valid: false, error: "cart:remove requires lineKey or numeric variantId" }
    }
  }

  let safeAttributes: Record<string, string> | undefined
  if (msg.attributes && typeof msg.attributes === "object" && !Array.isArray(msg.attributes)) {
    safeAttributes = {}
    for (const [k, v] of Object.entries(msg.attributes as Record<string, unknown>)) {
      if (k.startsWith("_ai_chatbot_") && typeof v === "string" && v.length <= 255) {
        safeAttributes[k] = v
      }
    }
  }

  return {
    valid: true,
    request: {
      type: "ai-chatbot-cart-request",
      requestId,
      timestamp,
      action,
      variantId,
      lineKey,
      quantity,
      attributes: safeAttributes,
    },
  }
}

export function verifyCartOperationResult(
  action: CartBridgeAction,
  cart: ShopifyCartPayload | null | undefined,
  variantId?: string,
  expectedQuantity?: number
): { verified: boolean; reason?: string } {
  if (!cart || !Array.isArray(cart.items)) {
    return { verified: false, reason: "Missing cart payload from Shopify" }
  }

  if (action === "cart:clear") {
    return cart.item_count === 0
      ? { verified: true }
      : { verified: false, reason: "Cart was not cleared" }
  }

  if (action === "cart:add" && variantId) {
    const numId = Number(variantId)
    const item = cart.items.find((i) => Number(i.variant_id) === numId)
    if (!item) {
      return { verified: false, reason: "Added variant not found in verified cart" }
    }
    if (expectedQuantity !== undefined && item.quantity < expectedQuantity) {
      return { verified: false, reason: "Verified cart quantity is lower than requested" }
    }
  }

  if (action === "cart:remove" && variantId) {
    const numId = Number(variantId)
    const stillPresent = cart.items.some((i) => Number(i.variant_id) === numId)
    if (stillPresent) {
      return { verified: false, reason: "Variant still present in cart after removal" }
    }
  }

  return { verified: true }
}
