import test from "node:test"
import assert from "node:assert/strict"
import {
  shopifyGraphQL,
  shopifyStorefrontGraphQL,
  type ShopifyApiLogEntry,
} from "../shopify"
import { verifyShopInstallation } from "../shopify-installations"
import { getVerifiedShopifyOrder } from "../shopify-orders"
import { getAuthorizedCustomerSummary } from "../shopify-customers"
import { getVariantInventory } from "../shopify-inventory"

const SHOP = "1tiz0x-q8.myshopify.com"
const noopSleep = async () => {}

function jsonResponse(body: unknown, status = 200, headers?: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...(headers || {}) },
  })
}

test("Successful Admin & Storefront GraphQL requests + secret-free logging", async () => {
  const logs: ShopifyApiLogEntry[] = []
  const secretToken = "shpat_super_secret_do_not_log"

  const adminRes = await shopifyGraphQL<{ shop: { name: string } }>(
    SHOP,
    secretToken,
    "query GetShop { shop { name } }",
    undefined,
    {
      fetchImpl: async () =>
        jsonResponse({
          data: { shop: { name: "Ma boutique 6" } },
          extensions: { cost: { actualQueryCost: 2 } },
        }),
      sleepImpl: noopSleep,
      logger: (e) => logs.push(e),
    }
  )

  assert.equal(adminRes.ok, true)
  assert.equal(adminRes.data?.shop.name, "Ma boutique 6")
  assert.equal(adminRes.queryCost, 2)
  assert.equal(logs.length, 1)
  assert.equal(logs[0].operationName, "GetShop")
  assert.equal(JSON.stringify(logs[0]).includes(secretToken), false)

  const sfRes = await shopifyStorefrontGraphQL<{ shop: { name: string } }>(
    SHOP,
    "sf_public_token_123",
    "query SFShop { shop { name } }",
    undefined,
    {
      fetchImpl: async (url) => {
        assert.ok(String(url).includes("/api/2026-10/graphql.json"))
        return jsonResponse({ data: { shop: { name: "Ma boutique 6" } } })
      },
      sleepImpl: noopSleep,
      logger: (e) => logs.push(e),
    }
  )
  assert.equal(sfRes.ok, true)
  assert.equal(logs[1].api, "storefront_graphql")
})

test("Authentication failures and missing Storefront token", async () => {
  const missingSf = await shopifyStorefrontGraphQL(
    SHOP,
    "",
    "query SF { shop { name } }",
    undefined,
    { logger: () => {} }
  )
  assert.equal(missingSf.ok, false)
  assert.equal(missingSf.errorCode, "CONFIG_MISSING")

  const unauth = await shopifyGraphQL(
    SHOP,
    "bad_token",
    "query Q { shop { name } }",
    undefined,
    {
      fetchImpl: async () => jsonResponse({ errors: [{ message: "Invalid API key" }] }, 401),
      sleepImpl: noopSleep,
      logger: () => {},
    }
  )
  assert.equal(unauth.ok, false)
  assert.equal(unauth.errorCode, "AUTH_FAILED")
  assert.equal(unauth.status, 401)
})

test("Missing scopes detection in GraphQL and verifyShopInstallation", async () => {
  const denied = await getVariantInventory(SHOP, "tok", "12345", {
    fetchImpl: async () =>
      jsonResponse({
        errors: [
          {
            message: "Access denied for productVariant field.",
            extensions: { code: "ACCESS_DENIED" },
          },
        ],
      }),
    sleepImpl: noopSleep,
    logger: () => {},
  })
  assert.equal(denied.ok, false)
  assert.equal(denied.errorCode, "MISSING_SCOPE")

  const installCheck = await verifyShopInstallation(
    SHOP,
    "tok",
    ["read_products", "read_orders"],
    {
      fetchImpl: async () =>
        jsonResponse({
          data: {
            shop: { id: "gid://shopify/Shop/1", name: "Test", myshopifyDomain: SHOP },
            currentAppInstallation: {
              accessScopes: [{ handle: "read_orders" }],
            },
          },
        }),
      sleepImpl: noopSleep,
      logger: () => {},
    }
  )
  assert.equal(installCheck.ok, false)
  assert.equal(installCheck.errorCode, "MISSING_SCOPE")
  assert.deepEqual(installCheck.missingScopes, ["read_products"])
})

test("Shopify GraphQL errors return GRAPHQL_ERROR", async () => {
  const res = await shopifyGraphQL(
    SHOP,
    "tok",
    "query Bad { invalidField }",
    undefined,
    {
      fetchImpl: async () =>
        jsonResponse({
          errors: [{ message: "Field 'invalidField' doesn't exist on type 'QueryRoot'" }],
        }),
      sleepImpl: noopSleep,
      logger: () => {},
    }
  )
  assert.equal(res.ok, false)
  assert.equal(res.errorCode, "GRAPHQL_ERROR")
})

test("Rate limits (429 & THROTTLED) retry and return RATE_LIMITED when exhausted", async () => {
  let calls = 0
  const recovered = await shopifyGraphQL<{ shop: { name: string } }>(
    SHOP,
    "tok",
    "query Recover { shop { name } }",
    undefined,
    {
      maxRetries: 2,
      baseDelayMs: 1,
      sleepImpl: noopSleep,
      logger: () => {},
      fetchImpl: async () => {
        calls += 1
        if (calls === 1) {
          return jsonResponse({ errors: [{ message: "Throttled" }] }, 429, { "retry-after": "0" })
        }
        return jsonResponse({ data: { shop: { name: "Recovered" } } })
      },
    }
  )
  assert.equal(recovered.ok, true)
  assert.equal(recovered.retryAttempts, 1)

  const exhausted = await shopifyGraphQL(
    SHOP,
    "tok",
    "query AlwaysThrottled { shop { name } }",
    undefined,
    {
      maxRetries: 1,
      baseDelayMs: 1,
      sleepImpl: noopSleep,
      logger: () => {},
      fetchImpl: async () =>
        jsonResponse({
          errors: [{ message: "Throttled", extensions: { code: "THROTTLED" } }],
        }),
    }
  )
  assert.equal(exhausted.ok, false)
  assert.equal(exhausted.errorCode, "RATE_LIMITED")
  assert.equal(exhausted.retryAttempts, 1)
})

test("Invalid shop installations & customer/order authorization guards", async () => {
  const badInstall = await verifyShopInstallation("not-a-shop.com", "tok")
  assert.equal(badInstall.ok, false)
  assert.equal(badInstall.errorCode, "INVALID_SHOP")

  const unauthCustomer = await getAuthorizedCustomerSummary(SHOP, "tok", {
    authorized: false,
    email: "user@example.com",
  })
  assert.equal(unauthCustomer.ok, false)
  assert.equal(unauthCustomer.errorCode, "AUTH_FAILED")

  const mismatchedOrder = await getVerifiedShopifyOrder(
    SHOP,
    "tok",
    { orderName: "1001", customerEmail: "wrong@example.com" },
    {
      sleepImpl: noopSleep,
      logger: () => {},
      fetchImpl: async () =>
        jsonResponse({
          data: {
            orders: {
              edges: [
                {
                  node: {
                    id: "gid://shopify/Order/1",
                    name: "#1001",
                    email: "real@example.com",
                    createdAt: "2026-12-01T00:00:00Z",
                    displayFinancialStatus: "PAID",
                    displayFulfillmentStatus: "FULFILLED",
                    totalPriceSet: { shopMoney: { amount: "50.00", currencyCode: "USD" } },
                    fulfillments: [],
                    lineItems: { edges: [] },
                  },
                },
              ],
            },
          },
        }),
    }
  )
  assert.equal(mismatchedOrder.ok, false)
  assert.equal(mismatchedOrder.authorized, false)
  assert.equal(mismatchedOrder.order, null)
})
