import { shopifyGraphQL } from "./shopify"

export interface ShopifyProductVariant {
  gid: string
  variantId: string // numeric ID for Shopify Ajax Cart /cart/add.js
  title: string
  price: string
  currencyCode: string
  availableForSale: boolean
  selectedOptions: Array<{ name: string; value: string }>
  imageUrl?: string
}

export interface ShopifyProduct {
  id: string
  title: string
  handle: string
  description: string
  productType: string
  onlineStoreUrl: string
  featuredImageUrl?: string
  minPrice: string
  maxPrice: string
  currencyCode: string
  variants: ShopifyProductVariant[]
}

export function extractNumericShopifyId(gid: string): string {
  const parts = gid.split("/")
  const last = parts[parts.length - 1] || ""
  return /^\d+$/.test(last) ? last : gid
}

interface GraphQLProductNode {
  id: string
  title: string
  handle: string
  description: string
  productType: string
  onlineStoreUrl: string | null
  featuredImage: { url: string } | null
  priceRangeV2: {
    minVariantPrice: { amount: string; currencyCode: string }
    maxVariantPrice: { amount: string; currencyCode: string }
  }
  variants: {
    edges: Array<{
      node: {
        id: string
        title: string
        price: string
        availableForSale: boolean
        selectedOptions: Array<{ name: string; value: string }>
        image: { url: string } | null
      }
    }>
  }
}

function mapProductNode(
  node: GraphQLProductNode,
  shopDomain: string
): ShopifyProduct {
  const currencyCode = node.priceRangeV2?.minVariantPrice?.currencyCode || "USD"
  return {
    id: node.id,
    title: node.title,
    handle: node.handle,
    description: node.description || "",
    productType: node.productType || "",
    onlineStoreUrl:
      node.onlineStoreUrl || `https://${shopDomain}/products/${node.handle}`,
    featuredImageUrl: node.featuredImage?.url,
    minPrice: node.priceRangeV2?.minVariantPrice?.amount || "0.00",
    maxPrice: node.priceRangeV2?.maxVariantPrice?.amount || "0.00",
    currencyCode,
    variants: (node.variants?.edges || []).map(({ node: v }) => ({
      gid: v.id,
      variantId: extractNumericShopifyId(v.id),
      title: v.title,
      price: v.price,
      currencyCode,
      availableForSale: Boolean(v.availableForSale),
      selectedOptions: v.selectedOptions || [],
      imageUrl: v.image?.url || node.featuredImage?.url,
    })),
  }
}

export async function searchShopifyProducts(
  shopDomain: string,
  accessToken: string,
  params: {
    query: string
    priceMax?: number
    availableOnly?: boolean
    limit?: number
  }
): Promise<{
  ok: boolean
  products: ShopifyProduct[]
  missingScope?: string
  error?: string
}> {
  const limit = Math.min(Math.max(params.limit ?? 6, 1), 15)
  const searchQuery = params.query.trim()

  const gql = await shopifyGraphQL<{
    products: { edges: Array<{ node: GraphQLProductNode }> }
  }>(
    shopDomain,
    accessToken,
    `query SearchShopifyProducts($first: Int!, $query: String) {
      products(first: $first, query: $query) {
        edges {
          node {
            id
            title
            handle
            description
            productType
            onlineStoreUrl
            featuredImage { url }
            priceRangeV2 {
              minVariantPrice { amount currencyCode }
              maxVariantPrice { amount currencyCode }
            }
            variants(first: 20) {
              edges {
                node {
                  id
                  title
                  price
                  availableForSale
                  selectedOptions { name value }
                  image { url }
                }
              }
            }
          }
        }
      }
    }`,
    {
      first: limit,
      query: searchQuery || null,
    }
  )

  if (!gql.ok || !gql.data?.products) {
    const errText = gql.error || "Failed to query Shopify products."
    const isScopeErr = errText.toLowerCase().includes("access denied")
    return {
      ok: false,
      products: [],
      missingScope: isScopeErr ? "read_products" : undefined,
      error: errText,
    }
  }

  let products = gql.data.products.edges.map(({ node }) =>
    mapProductNode(node, shopDomain)
  )

  // Fallback: if Shopify's query filter returned 0 items, fetch catalog and match keywords locally
  if (products.length === 0 && searchQuery) {
    const fallbackGql = await shopifyGraphQL<{
      products: { edges: Array<{ node: GraphQLProductNode }> }
    }>(
      shopDomain,
      accessToken,
      `query SearchShopifyProductsFallback($first: Int!) {
        products(first: $first) {
          edges {
            node {
              id
              title
              handle
              description
              productType
              onlineStoreUrl
              featuredImage { url }
              priceRangeV2 {
                minVariantPrice { amount currencyCode }
                maxVariantPrice { amount currencyCode }
              }
              variants(first: 20) {
                edges {
                  node {
                    id
                    title
                    price
                    availableForSale
                    selectedOptions { name value }
                    image { url }
                  }
                }
              }
            }
          }
        }
      }`,
      { first: 25 }
    )

    if (fallbackGql.ok && fallbackGql.data?.products) {
      const all = fallbackGql.data.products.edges.map(({ node }) =>
        mapProductNode(node, shopDomain)
      )
      const tokens = searchQuery
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length >= 2)
      const matched = all.filter((p) => {
        const hay = `${p.title} ${p.handle} ${p.productType} ${p.description}`.toLowerCase()
        return tokens.some((t) => hay.includes(t))
      })
      products = matched.slice(0, limit)
    }
  }

  if (params.availableOnly) {
    products = products.filter((p) =>
      p.variants.some((v) => v.availableForSale)
    )
  }

  if (typeof params.priceMax === "number" && params.priceMax > 0) {
    products = products.filter((p) => Number(p.minPrice) <= params.priceMax!)
  }

  return { ok: true, products }
}

export async function getShopifyProductDetails(
  shopDomain: string,
  accessToken: string,
  params: { handle?: string; productId?: string }
): Promise<{
  ok: boolean
  product: ShopifyProduct | null
  missingScope?: string
  error?: string
}> {
  if (!params.handle && !params.productId) {
    return { ok: false, product: null, error: "Provide handle or productId." }
  }

  if (params.handle) {
    const gql = await shopifyGraphQL<{ productByHandle: GraphQLProductNode | null }>(
      shopDomain,
      accessToken,
      `query GetProductByHandle($handle: String!) {
        productByHandle(handle: $handle) {
          id
          title
          handle
          description
          productType
          onlineStoreUrl
          featuredImage { url }
          priceRangeV2 {
            minVariantPrice { amount currencyCode }
            maxVariantPrice { amount currencyCode }
          }
          variants(first: 30) {
            edges {
              node {
                id
                title
                price
                availableForSale
                selectedOptions { name value }
                image { url }
              }
            }
          }
        }
      }`,
      { handle: params.handle }
    )

    if (!gql.ok) {
      const errText = gql.error || "Failed to fetch product."
      return {
        ok: false,
        product: null,
        missingScope: errText.toLowerCase().includes("access denied")
          ? "read_products"
          : undefined,
        error: errText,
      }
    }

    return {
      ok: true,
      product: gql.data?.productByHandle
        ? mapProductNode(gql.data.productByHandle, shopDomain)
        : null,
    }
  }

  const gid = params.productId!.startsWith("gid://")
    ? params.productId!
    : `gid://shopify/Product/${params.productId}`

  const gql = await shopifyGraphQL<{ product: GraphQLProductNode | null }>(
    shopDomain,
    accessToken,
    `query GetProductById($id: ID!) {
      product(id: $id) {
        id
        title
        handle
        description
        productType
        onlineStoreUrl
        featuredImage { url }
        priceRangeV2 {
          minVariantPrice { amount currencyCode }
          maxVariantPrice { amount currencyCode }
        }
        variants(first: 30) {
          edges {
            node {
              id
              title
              price
              availableForSale
              selectedOptions { name value }
              image { url }
            }
          }
        }
      }
    }`,
    { id: gid }
  )

  if (!gql.ok) {
    const errText = gql.error || "Failed to fetch product."
    return {
      ok: false,
      product: null,
      missingScope: errText.toLowerCase().includes("access denied")
        ? "read_products"
        : undefined,
      error: errText,
    }
  }

  return {
    ok: true,
    product: gql.data?.product
      ? mapProductNode(gql.data.product, shopDomain)
      : null,
  }
}

export async function compareShopifyProducts(
  shopDomain: string,
  accessToken: string,
  identifiers: string[]
): Promise<{
  ok: boolean
  products: ShopifyProduct[]
  missingScope?: string
  error?: string
}> {
  const unique = Array.from(new Set(identifiers.filter(Boolean))).slice(0, 4)
  if (unique.length < 2) {
    return {
      ok: false,
      products: [],
      error: "Provide at least 2 product handles or IDs to compare.",
    }
  }

  const results = await Promise.all(
    unique.map((idOrHandle) =>
      idOrHandle.startsWith("gid://") || /^\d+$/.test(idOrHandle)
        ? getShopifyProductDetails(shopDomain, accessToken, { productId: idOrHandle })
        : getShopifyProductDetails(shopDomain, accessToken, { handle: idOrHandle })
    )
  )

  const scopeErr = results.find((r) => r.missingScope)
  if (scopeErr) {
    return {
      ok: false,
      products: [],
      missingScope: scopeErr.missingScope,
      error: scopeErr.error,
    }
  }

  return {
    ok: true,
    products: results
      .map((r) => r.product)
      .filter((p): p is ShopifyProduct => p !== null),
  }
}

export async function getShopifyProductVariants(
  shopDomain: string,
  accessToken: string,
  params: { handle?: string; productId?: string }
): Promise<{
  ok: boolean
  variants: ShopifyProductVariant[]
  missingScope?: string
  error?: string
}> {
  const details = await getShopifyProductDetails(shopDomain, accessToken, params)
  if (!details.ok) {
    return {
      ok: false,
      variants: [],
      missingScope: details.missingScope,
      error: details.error,
    }
  }
  return {
    ok: true,
    variants: details.product?.variants || [],
  }
}
