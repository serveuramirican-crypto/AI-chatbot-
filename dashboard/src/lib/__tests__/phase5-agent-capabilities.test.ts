import test from "node:test"
import assert from "node:assert/strict"
import {
  SHOPIFY_CAPABILITY_IDS,
  executeShopifyAgentTool,
  resolveEnabledShopifyTools,
} from "../shopify-agent-tools"

test("resolveEnabledShopifyTools maps each Shopify capability toggle to its exact tools", () => {
  const none = resolveEnabledShopifyTools(new Set())
  assert.equal(none.schemas.length, 0)
  assert.equal(none.allowedToolNames.size, 0)

  const salesOnly = resolveEnabledShopifyTools(
    new Set(["shopify_product_search", "shopify_inventory", "shopify_cart_checkout"])
  )
  assert.deepEqual(
    Array.from(salesOnly.allowedToolNames).sort(),
    [
      "check_shopify_inventory",
      "compare_shopify_products",
      "get_shopify_product_details",
      "propose_cart_action",
      "search_shopify_products",
    ]
  )

  const all = resolveEnabledShopifyTools(new Set(SHOPIFY_CAPABILITY_IDS))
  assert.equal(all.schemas.length, 9)
  assert.equal(all.allowedToolNames.size, 9)
})

test("executeShopifyAgentTool blocks tools that are toggled inactive", async () => {
  const { allowedToolNames } = resolveEnabledShopifyTools(
    new Set(["shopify_product_search"])
  )
  const blockedRes = JSON.parse(
    await executeShopifyAgentTool(
      "propose_cart_action",
      { action: "cart:add", variant_id: "123", quantity: 1, product_title: "Test" },
      { allowedToolNames }
    )
  )
  assert.equal(blockedRes.ok, false)
  assert.ok(blockedRes.error.includes("disabled"))
})

test("propose_cart_action validates Zod schema and emits <cart_proposal>", async () => {
  const { allowedToolNames } = resolveEnabledShopifyTools(
    new Set(["shopify_cart_checkout"])
  )

  const invalid = JSON.parse(
    await executeShopifyAgentTool(
      "propose_cart_action",
      { action: "cart:add", product_title: "Missing Variant" },
      { allowedToolNames }
    )
  )
  assert.equal(invalid.ok, false)

  const valid = await executeShopifyAgentTool(
    "propose_cart_action",
    {
      action: "cart:add",
      variant_id: "4411223344",
      quantity: 2,
      product_title: "GORILLA MODE",
      price: "399.00",
      currency_code: "MAD",
    },
    { allowedToolNames }
  )
  assert.ok(valid.includes("<cart_proposal>"))
  assert.ok(valid.includes('"requiresConfirmation":true'))
})

test("lookup_verified_order rejects invalid email format via Zod", async () => {
  const { allowedToolNames } = resolveEnabledShopifyTools(
    new Set(["shopify_order_tracking"])
  )
  const res = JSON.parse(
    await executeShopifyAgentTool(
      "lookup_verified_order",
      { order_name: "#1001", customer_email: "not-an-email" },
      { allowedToolNames }
    )
  )
  assert.equal(res.ok, false)
})
