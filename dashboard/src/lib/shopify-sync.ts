import { shopifyGraphQL } from "./shopify"
import { extractNumericShopifyId } from "./shopify-catalog"
import { getSupabaseAdmin } from "./supabase-server"

interface RawGqlProduct {
  id: string
  title: string
  handle: string
  description: string
  productType: string
  status: string
  onlineStoreUrl: string | null
  featuredImage: { url: string } | null
  priceRangeV2: {
    minVariantPrice: { amount: string; currencyCode: string }
  }
  variants: {
    edges: Array<{
      node: {
        id: string
        title: string
        price: string
        availableForSale: boolean
        inventoryQuantity?: number | null
        selectedOptions: Array<{ name: string; value: string }>
      }
    }>
  }
}

function buildSyncedDescription(
  baseDesc: string,
  currencyCode: string,
  variants: Array<{
    variantId: string
    title: string
    price: string
    availableForSale: boolean
    inventoryQuantity?: number | null
  }>
): string {
  const cleanBase = (baseDesc || "").trim()
  const variantLines = variants
    .slice(0, 12)
    .map((v) => {
      const stockLabel =
        typeof v.inventoryQuantity === "number"
          ? `${v.inventoryQuantity} in stock`
          : v.availableForSale
          ? "In stock"
          : "Out of stock"
      return `• ${v.title} | ${v.price} ${currencyCode} | ${stockLabel} | variant_id:${v.variantId}`
    })
    .join("\n")

  if (!variantLines) return cleanBase
  return cleanBase
    ? `${cleanBase}\n\n[Shopify Variants]\n${variantLines}`
    : `[Shopify Variants]\n${variantLines}`
}

function extractOptionList(
  variants: Array<{ selectedOptions?: Array<{ name: string; value: string }> }>,
  names: string[]
): string {
  const vals = new Set<string>()
  for (const v of variants) {
    for (const opt of v.selectedOptions || []) {
      if (names.some((n) => opt.name.toLowerCase().includes(n))) {
        if (opt.value && opt.value.toLowerCase() !== "default title") {
          vals.add(opt.value)
        }
      }
    }
  }
  return Array.from(vals).join(", ")
}

async function upsertProductRow(params: {
  shopDomain: string
  tenantId: string | null
  shopifyProductId?: string | null
  name: string
  description: string
  category: string
  price: number
  link: string
  imageUrl: string
  size: string
  color: string
  status: string
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return

  const { data: existing } = await admin
    .from("products")
    .select("id")
    .eq("link", params.link)
    .limit(1)
    .maybeSingle()

  const payload = {
    name: params.name,
    description: params.description,
    category: params.category || "General",
    price: Number.isFinite(params.price) ? params.price : 0,
    link: params.link,
    image_url: params.imageUrl,
    size: params.size,
    color: params.color,
    status: params.status,
    tenant_id: params.tenantId,
    shop_domain: params.shopDomain,
    ...(params.shopifyProductId ? { shopify_product_id: params.shopifyProductId } : {}),
  }

  if (existing?.id) {
    await admin.from("products").update(payload).eq("id", existing.id)
  } else {
    await admin.from("products").insert(payload)
  }
}

/**
 * Fetch all products from Shopify Admin GraphQL and sync them into `public.products`
 * so the Knowledge Base always has an up-to-date catalog.
 */
export async function syncAllShopifyProductsToKnowledgeBase(
  shopDomain: string,
  accessToken: string,
  tenantId: string | null = null
): Promise<{ ok: boolean; syncedCount: number; error?: string }> {
  const admin = getSupabaseAdmin()
  if (!admin) {
    return {
      ok: false,
      syncedCount: 0,
      error: "Supabase admin client is not configured (missing service role key).",
    }
  }

  let hasNextPage = true
  let cursor: string | null = null
  let syncedCount = 0

  while (hasNextPage) {
    const gql: {
      ok: boolean
      error?: string
      data: {
        products: {
          pageInfo: { hasNextPage: boolean; endCursor: string | null }
          edges: Array<{ node: RawGqlProduct }>
        }
      } | null
    } = await shopifyGraphQL<{
      products: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null }
        edges: Array<{ node: RawGqlProduct }>
      }
    }>(
      shopDomain,
      accessToken,
      `query SyncShopifyProducts($first: Int!, $after: String) {
        products(first: $first, after: $after) {
          pageInfo { hasNextPage endCursor }
          edges {
            node {
              id
              title
              handle
              description
              productType
              status
              onlineStoreUrl
              featuredImage { url }
              priceRangeV2 {
                minVariantPrice { amount currencyCode }
              }
              variants(first: 25) {
                edges {
                  node {
                    id
                    title
                    price
                    availableForSale
                    inventoryQuantity
                    selectedOptions { name value }
                  }
                }
              }
            }
          }
        }
      }`,
      { first: 50, after: cursor }
    )

    if (!gql.ok || !gql.data?.products) {
      return {
        ok: false,
        syncedCount,
        error: gql.error || "Failed to fetch products from Shopify.",
      }
    }

    const edges = gql.data.products.edges || []
    for (const { node } of edges) {
      const currency = node.priceRangeV2?.minVariantPrice?.currencyCode || "USD"
      const minPrice = Number(node.priceRangeV2?.minVariantPrice?.amount || 0)
      const variants = (node.variants?.edges || []).map(({ node: v }) => ({
        variantId: extractNumericShopifyId(v.id),
        title: v.title,
        price: v.price,
        availableForSale: Boolean(v.availableForSale),
        inventoryQuantity: v.inventoryQuantity,
        selectedOptions: v.selectedOptions || [],
      }))

      const link = node.onlineStoreUrl || `https://${shopDomain}/products/${node.handle}`
      const size = extractOptionList(variants, ["size", "taille"])
      const color = extractOptionList(variants, ["color", "colour", "couleur"])
      const description = buildSyncedDescription(node.description, currency, variants)
      const status = node.status === "ACTIVE" ? "active" : "draft"

      await upsertProductRow({
        shopDomain,
        tenantId,
        shopifyProductId: extractNumericShopifyId(node.id),
        name: node.title,
        description,
        category: node.productType || "Shopify",
        price: minPrice,
        link,
        imageUrl: node.featuredImage?.url || "",
        size,
        color,
        status,
      })
      syncedCount += 1
    }

    hasNextPage = Boolean(gql.data.products.pageInfo?.hasNextPage)
    cursor = gql.data.products.pageInfo?.endCursor || null
    if (!cursor) break
  }

  return { ok: true, syncedCount }
}

/**
 * Sync a single product from a Shopify `products/create` or `products/update` webhook.
 */
export async function upsertSingleShopifyProductFromWebhook(
  shopDomain: string,
  payload: any,
  tenantId: string | null = null
): Promise<void> {
  if (!payload || !payload.title || !payload.handle) return

  const variants = Array.isArray(payload.variants)
    ? payload.variants.map((v: any) => ({
        variantId: String(v.id || ""),
        title: String(v.title || "Default"),
        price: String(v.price || "0.00"),
        availableForSale:
          typeof v.inventory_quantity === "number" ? v.inventory_quantity > 0 : true,
        inventoryQuantity:
          typeof v.inventory_quantity === "number" ? v.inventory_quantity : null,
      }))
    : []

  const firstPrice = Number(variants[0]?.price || 0)
  const rawDesc = String(payload.body_html || "").replace(/<[^>]+>/g, " ").trim()
  const description = buildSyncedDescription(rawDesc, "USD", variants)
  const link = `https://${shopDomain}/products/${payload.handle}`
  const imageUrl = payload.image?.src || payload.images?.[0]?.src || ""

  await upsertProductRow({
    shopDomain,
    tenantId,
    shopifyProductId: payload.id ? String(payload.id) : null,
    name: String(payload.title),
    description,
    category: String(payload.product_type || "Shopify"),
    price: firstPrice,
    link,
    imageUrl,
    size: "",
    color: "",
    status: payload.status === "active" ? "active" : "draft",
  })
}

/**
 * Delete a product from `public.products` when Shopify sends `products/delete`.
 */
export async function deleteShopifyProductFromWebhook(
  shopDomain: string,
  handle?: string
): Promise<void> {
  if (!handle) return
  const admin = getSupabaseAdmin()
  if (!admin) return
  const link = `https://${shopDomain}/products/${handle}`
  await admin.from("products").delete().eq("link", link)
}
