import {
  shopifyGraphQL,
  type ShopifyErrorCode,
  type ShopifyGraphQLOptions,
} from "./shopify"

export interface VariantInventoryLevel {
  locationName: string
  available: number
  onHand: number
}

export interface VariantInventoryResult {
  ok: boolean
  variantId: string
  tracked: boolean
  totalAvailable: number
  levels: VariantInventoryLevel[]
  errorCode?: ShopifyErrorCode
  error?: string
}

export async function getVariantInventory(
  shopDomain: string,
  accessToken: string,
  variantId: string,
  options?: ShopifyGraphQLOptions
): Promise<VariantInventoryResult> {
  const gid = variantId.startsWith("gid://")
    ? variantId
    : `gid://shopify/ProductVariant/${variantId}`

  const gql = await shopifyGraphQL<{
    productVariant: {
      id: string
      inventoryQuantity: number | null
      inventoryItem: {
        id: string
        tracked: boolean
        inventoryLevels: {
          edges: Array<{
            node: {
              location: { name: string }
              quantities: Array<{ name: string; quantity: number }>
            }
          }>
        }
      } | null
    } | null
  }>(
    shopDomain,
    accessToken,
    `query GetVariantInventory($id: ID!) {
      productVariant(id: $id) {
        id
        inventoryQuantity
        inventoryItem {
          id
          tracked
          inventoryLevels(first: 10) {
            edges {
              node {
                location { name }
                quantities(names: ["available", "on_hand"]) {
                  name
                  quantity
                }
              }
            }
          }
        }
      }
    }`,
    { id: gid },
    options
  )

  if (!gql.ok) {
    return {
      ok: false,
      variantId,
      tracked: false,
      totalAvailable: 0,
      levels: [],
      errorCode: gql.errorCode,
      error: gql.error || "Failed to fetch variant inventory.",
    }
  }

  const pv = gql.data?.productVariant
  if (!pv) {
    return {
      ok: false,
      variantId,
      tracked: false,
      totalAvailable: 0,
      levels: [],
      errorCode: "GRAPHQL_ERROR",
      error: "Product variant not found.",
    }
  }

  const levels: VariantInventoryLevel[] = (
    pv.inventoryItem?.inventoryLevels?.edges || []
  ).map(({ node }) => {
    const avail =
      node.quantities.find((q) => q.name === "available")?.quantity ?? 0
    const onHand =
      node.quantities.find((q) => q.name === "on_hand")?.quantity ?? 0
    return {
      locationName: node.location?.name || "Default",
      available: avail,
      onHand,
    }
  })

  const totalAvailable =
    levels.length > 0
      ? levels.reduce((sum, l) => sum + l.available, 0)
      : pv.inventoryQuantity ?? 0

  return {
    ok: true,
    variantId,
    tracked: Boolean(pv.inventoryItem?.tracked),
    totalAvailable,
    levels,
  }
}
