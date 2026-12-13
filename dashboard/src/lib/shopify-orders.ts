import crypto from "crypto"
import {
  shopifyGraphQL,
  type ShopifyErrorCode,
  type ShopifyGraphQLOptions,
} from "./shopify"

export interface OrderTrackingItem {
  number: string | null
  url: string | null
  company: string | null
}

export interface ShopifyOrderSummary {
  id: string
  name: string
  createdAt: string
  financialStatus: string
  fulfillmentStatus: string
  totalPrice: string
  currencyCode: string
  fulfillments: Array<{
    status: string
    trackingInfo: OrderTrackingItem[]
  }>
  lineItems: Array<{
    id: string
    title: string
    variantTitle: string | null
    quantity: number
  }>
}

export function normalizeOrderName(raw: string): string {
  const cleaned = raw.trim()
  if (!cleaned) return ""
  return cleaned.startsWith("#") ? cleaned : `#${cleaned}`
}

export function verifyCustomerOrderAccess(
  orderEmail: string | null | undefined,
  suppliedEmail: string | null | undefined
): boolean {
  if (!orderEmail || !suppliedEmail) return false
  const a = Buffer.from(orderEmail.trim().toLowerCase(), "utf8")
  const b = Buffer.from(suppliedEmail.trim().toLowerCase(), "utf8")
  if (a.length !== b.length || a.length === 0) return false
  return crypto.timingSafeEqual(a, b)
}

export async function getVerifiedShopifyOrder(
  shopDomain: string,
  accessToken: string,
  params: { orderName: string; customerEmail: string },
  options?: ShopifyGraphQLOptions
): Promise<{
  ok: boolean
  authorized: boolean
  order: ShopifyOrderSummary | null
  errorCode?: ShopifyErrorCode
  error?: string
}> {
  const normalizedName = normalizeOrderName(params.orderName)
  if (!normalizedName || !params.customerEmail.trim()) {
    return {
      ok: false,
      authorized: false,
      order: null,
      error: "Order number and customer email are required.",
    }
  }

  const gql = await shopifyGraphQL<{
    orders: {
      edges: Array<{
        node: {
          id: string
          name: string
          email: string | null
          createdAt: string
          displayFinancialStatus: string
          displayFulfillmentStatus: string
          totalPriceSet: {
            shopMoney: { amount: string; currencyCode: string }
          }
          fulfillments: Array<{
            status: string
            trackingInfo: Array<{
              number: string | null
              url: string | null
              company: string | null
            }>
          }>
          lineItems: {
            edges: Array<{
              node: {
                id: string
                title: string
                variantTitle: string | null
                quantity: number
              }
            }>
          }
        }
      }>
    }
  }>(
    shopDomain,
    accessToken,
    `query LookupOrderByName($query: String!) {
      orders(first: 1, query: $query) {
        edges {
          node {
            id
            name
            email
            createdAt
            displayFinancialStatus
            displayFulfillmentStatus
            totalPriceSet {
              shopMoney { amount currencyCode }
            }
            fulfillments(first: 5) {
              status
              trackingInfo {
                number
                url
                company
              }
            }
            lineItems(first: 20) {
              edges {
                node {
                  id
                  title
                  variantTitle
                  quantity
                }
              }
            }
          }
        }
      }
    }`,
    { query: `name:${normalizedName}` },
    options
  )

  if (!gql.ok) {
    return {
      ok: false,
      authorized: false,
      order: null,
      errorCode: gql.errorCode,
      error: gql.error || "Failed to look up order.",
    }
  }

  const node = gql.data?.orders?.edges?.[0]?.node
  if (!node) {
    return {
      ok: false,
      authorized: false,
      order: null,
      error: "Order not found or email verification failed.",
    }
  }

  if (!verifyCustomerOrderAccess(node.email, params.customerEmail)) {
    return {
      ok: false,
      authorized: false,
      order: null,
      error: "Order not found or email verification failed.",
    }
  }

  return {
    ok: true,
    authorized: true,
    order: {
      id: node.id,
      name: node.name,
      createdAt: node.createdAt,
      financialStatus: node.displayFinancialStatus,
      fulfillmentStatus: node.displayFulfillmentStatus,
      totalPrice: node.totalPriceSet?.shopMoney?.amount || "0.00",
      currencyCode: node.totalPriceSet?.shopMoney?.currencyCode || "USD",
      fulfillments: node.fulfillments || [],
      lineItems: (node.lineItems?.edges || []).map((e) => e.node),
    },
  }
}
