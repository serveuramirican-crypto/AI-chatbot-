import test from "node:test"
import assert from "node:assert/strict"
import {
  validateCartBridgeRequest,
  verifyCartOperationResult,
} from "../cart-bridge"
import { extractNumericShopifyId } from "../shopify-catalog"
import { parseCartProposal } from "../workflowHelpers"

test("extractNumericShopifyId extracts numeric ID from Shopify GID", () => {
  assert.equal(
    extractNumericShopifyId("gid://shopify/ProductVariant/441122334455"),
    "441122334455"
  )
})

test("validateCartBridgeRequest enforces schema, replay protection, and attribute allowlist", () => {
  const seen = new Set<string>()
  const now = 1_700_000_000_000

  const valid = validateCartBridgeRequest(
    {
      type: "ai-chatbot-cart-request",
      requestId: "req-12345678",
      timestamp: now,
      action: "cart:add",
      variantId: "441122334455",
      quantity: 2,
      attributes: {
        _ai_chatbot_session_id: "sess-1",
        injected_key: "should_be_stripped",
      },
    },
    seen,
    now
  )

  assert.equal(valid.valid, true)
  if (valid.valid) {
    assert.deepEqual(valid.request.attributes, { _ai_chatbot_session_id: "sess-1" })
  }

  // Replay protection
  seen.add("req-12345678")
  const replayed = validateCartBridgeRequest(
    {
      type: "ai-chatbot-cart-request",
      requestId: "req-12345678",
      timestamp: now,
      action: "cart:get",
    },
    seen,
    now
  )
  assert.equal(replayed.valid, false)

  // Expired timestamp
  const expired = validateCartBridgeRequest(
    {
      type: "ai-chatbot-cart-request",
      requestId: "req-expired-1",
      timestamp: now - 60_000,
      action: "cart:get",
    },
    seen,
    now
  )
  assert.equal(expired.valid, false)

  // Disallowed action & bad quantity
  const badAction = validateCartBridgeRequest(
    {
      type: "ai-chatbot-cart-request",
      requestId: "req-bad-act-1",
      timestamp: now,
      action: "eval:script",
    },
    seen,
    now
  )
  assert.equal(badAction.valid, false)

  const badQty = validateCartBridgeRequest(
    {
      type: "ai-chatbot-cart-request",
      requestId: "req-bad-qty-1",
      timestamp: now,
      action: "cart:add",
      variantId: "441122334455",
      quantity: 0,
    },
    seen,
    now
  )
  assert.equal(badQty.valid, false)
})

test("verifyCartOperationResult validates real Shopify cart response", () => {
  const okAdd = verifyCartOperationResult(
    "cart:add",
    {
      item_count: 2,
      total_price: 20000,
      currency: "MAD",
      items: [
        {
          key: "441122334455:abc",
          variant_id: 441122334455,
          product_title: "Chemise",
          variant_title: "Black / M",
          quantity: 2,
          price: 10000,
          final_line_price: 20000,
        },
      ],
    },
    "441122334455",
    2
  )
  assert.equal(okAdd.verified, true)

  const missingItem = verifyCartOperationResult(
    "cart:add",
    { item_count: 0, total_price: 0, currency: "MAD", items: [] },
    "441122334455",
    1
  )
  assert.equal(missingItem.verified, false)
})

test("parseCartProposal extracts confirmation card and strips XML block", () => {
  const raw =
    'Click Confirm to add this item:\n<cart_proposal>{"action":"cart:add","variantId":"12345","quantity":1,"productTitle":"Hoodie","requiresConfirmation":true}</cart_proposal>'
  const parsed = parseCartProposal(raw)
  assert.equal(parsed.text, "Click Confirm to add this item:")
  assert.equal(parsed.cartProposal?.variantId, "12345")
  assert.equal(parsed.cartProposal?.requiresConfirmation, true)
})
