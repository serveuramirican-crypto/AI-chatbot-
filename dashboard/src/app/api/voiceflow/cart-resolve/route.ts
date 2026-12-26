import { NextRequest, NextResponse } from "next/server"
import { getStoredShopifySession } from "@/lib/shopify-store"
import { searchShopifyProducts, type ShopifyProductVariant } from "@/lib/shopify-catalog"
import { sanitizeShopDomain } from "@/lib/shopify"
import { getSupabaseAdmin } from "@/lib/supabase-server"

function scoreVariant(
  variant: ShopifyProductVariant,
  tokens: string[]
): number {
  if (tokens.length === 0) return variant.availableForSale ? 1 : 0
  const haystack = [
    variant.title,
    ...variant.selectedOptions.map((o) => `${o.name} ${o.value}`),
    ...variant.selectedOptions.map((o) => o.value),
  ]
    .join(" ")
    .toLowerCase()

  let score = 0
  for (const t of tokens) {
    const clean = t.trim().toLowerCase()
    if (!clean) continue
    const exactOption = variant.selectedOptions.some(
      (o) => o.value.trim().toLowerCase() === clean
    )
    if (exactOption) {
      score += 5
    } else if (haystack.includes(clean)) {
      score += 2
    }
  }
  if (variant.availableForSale) score += 0.5
  return score
}

interface PublicShopifyProduct {
  id: number
  title: string
  handle: string
  images?: Array<{ src: string }>
  variants?: Array<{
    id: number
    title: string
    price: string
    available?: boolean
    option1?: string | null
    option2?: string | null
    option3?: string | null
    featured_image?: { src: string } | null
  }>
}

async function resolveFromPublicProductsJson(
  shopDomain: string,
  productQuery: string,
  tokens: string[],
  explicitVariantId?: string
) {
  const safeShop = sanitizeShopDomain(shopDomain)
  if (!safeShop) return null

  const res = await fetch(`https://${safeShop}/products.json?limit=250`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  })
  if (!res.ok) return null
  const json = (await res.json()) as { products?: PublicShopifyProduct[] }
  const products = json.products || []
  if (products.length === 0) return null

  const q = productQuery.toLowerCase()
  const matchedProduct =
    products.find((p) => p.title.toLowerCase() === q) ||
    products.find((p) => p.title.toLowerCase().includes(q)) ||
    products.find((p) => q.includes(p.title.toLowerCase())) ||
    products.find((p) => p.handle.toLowerCase().includes(q))

  if (!matchedProduct || !matchedProduct.variants?.length) return null

  const mappedVariants: ShopifyProductVariant[] = matchedProduct.variants.map((v) => {
    const opts = [v.option1, v.option2, v.option3]
      .filter((x): x is string => Boolean(x && x !== "Default Title"))
      .map((val, idx) => ({ name: `Option ${idx + 1}`, value: val }))
    return {
      gid: `gid://shopify/ProductVariant/${v.id}`,
      variantId: String(v.id),
      title: v.title,
      price: v.price,
      currencyCode: "",
      availableForSale: v.available ?? true,
      selectedOptions: opts,
      imageUrl: v.featured_image?.src || matchedProduct.images?.[0]?.src,
    }
  })

  if (explicitVariantId && /^\d+$/.test(explicitVariantId)) {
    const found = mappedVariants.find((v) => v.variantId === explicitVariantId)
    if (found) {
      return {
        ok: true,
        variantId: found.variantId,
        productTitle: matchedProduct.title,
        variantTitle: found.title === "Default Title" ? undefined : found.title,
        price: found.price,
        currencyCode: found.currencyCode || undefined,
        imageUrl: found.imageUrl,
      }
    }
  }

  let best = mappedVariants[0]
  let bestScore = -1
  for (const v of mappedVariants) {
    const s = scoreVariant(v, tokens)
    if (s > bestScore) {
      bestScore = s
      best = v
    }
  }

  return {
    ok: true,
    variantId: best.variantId,
    productTitle: matchedProduct.title,
    variantTitle:
      best.title === "Default Title"
        ? tokens.join(" / ") || undefined
        : best.title,
    price: best.price,
    currencyCode: best.currencyCode || undefined,
    imageUrl: best.imageUrl,
  }
}

async function resolveFromSupabaseProducts(
  productQuery: string,
  tokens: string[]
) {
  const admin = getSupabaseAdmin()
  if (!admin || !productQuery) return null

  const { data } = await admin
    .from("products")
    .select("name, description, price, image_url")
    .ilike("name", `%${productQuery}%`)
    .limit(5)

  const row = data?.[0]
  if (!row || !row.description) return null

  const lines = String(row.description)
    .split("\n")
    .filter((l) => l.includes("variant_id:"))

  if (lines.length === 0) return null

  let bestId: string | undefined
  let bestTitle: string | undefined
  let bestScore = -1

  for (const line of lines) {
    const idMatch = line.match(/variant_id:(\d+)/)
    if (!idMatch) continue
    const titlePart = line.replace(/^•\s*/, "").split("|")[0]?.trim() || ""
    const lower = titlePart.toLowerCase()
    let score = 0
    for (const t of tokens) {
      if (lower.includes(t.toLowerCase())) score += 3
    }
    if (score > bestScore) {
      bestScore = score
      bestId = idMatch[1]
      bestTitle = titlePart === "Default Title" ? undefined : titlePart
    }
  }

  if (!bestId) return null
  return {
    ok: true,
    variantId: bestId,
    productTitle: row.name,
    variantTitle: bestTitle || (tokens.join(" / ") || undefined),
    price: row.price ? String(row.price) : undefined,
    imageUrl: row.image_url || undefined,
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const productQuery = String(body.productQuery || "").trim()
    const explicitVariantId = String(body.variantId || "").trim()
    const size = String(body.size || "").trim()
    const color = String(body.color || "").trim()
    const variantQuery = String(body.variantQuery || "").trim()
    const requestedShop = String(body.shopDomain || "").trim()

    if (!productQuery && !explicitVariantId) {
      return NextResponse.json(
        { ok: false, error: "Product name or variant ID is required." },
        { status: 400 }
      )
    }

    const tokens = [size, color, variantQuery].filter(Boolean)
    const session = await getStoredShopifySession(requestedShop || undefined)

    // 1. Try Shopify Admin GraphQL API if connected
    if (session.shopDomain && session.accessToken) {
      const searchTerm = productQuery || explicitVariantId
      const res = await searchShopifyProducts(session.shopDomain, session.accessToken, {
        query: searchTerm,
        limit: 5,
      })

      if (res.ok && res.products.length > 0) {
        if (explicitVariantId && /^\d+$/.test(explicitVariantId)) {
          for (const prod of res.products) {
            const found = prod.variants.find((v) => v.variantId === explicitVariantId)
            if (found) {
              return NextResponse.json({
                ok: true,
                variantId: found.variantId,
                productTitle: prod.title,
                variantTitle: found.title === "Default Title" ? undefined : found.title,
                price: found.price,
                currencyCode: found.currencyCode,
                imageUrl: found.imageUrl || prod.featuredImageUrl,
              })
            }
          }
        }

        const product = res.products[0]
        let bestVariant: ShopifyProductVariant | undefined = product.variants[0]
        let bestScore = -1

        for (const v of product.variants) {
          const s = scoreVariant(v, tokens)
          if (s > bestScore) {
            bestScore = s
            bestVariant = v
          }
        }

        if (bestVariant) {
          return NextResponse.json({
            ok: true,
            variantId: bestVariant.variantId,
            productTitle: product.title,
            variantTitle:
              bestVariant.title === "Default Title"
                ? tokens.join(" / ") || undefined
                : bestVariant.title,
            price: bestVariant.price,
            currencyCode: bestVariant.currencyCode,
            imageUrl: bestVariant.imageUrl || product.featuredImageUrl,
          })
        }
      }
    }

    // 2. Fallback: Public Shopify Storefront /products.json (works directly from widget shopDomain!)
    const shopForPublic = requestedShop || session.shopDomain
    if (shopForPublic && productQuery) {
      const pubResult = await resolveFromPublicProductsJson(
        shopForPublic,
        productQuery,
        tokens,
        explicitVariantId || undefined
      )
      if (pubResult) {
        return NextResponse.json(pubResult)
      }
    }

    // 3. Fallback: Synced Supabase products table
    if (productQuery) {
      const dbResult = await resolveFromSupabaseProducts(productQuery, tokens)
      if (dbResult) {
        return NextResponse.json(dbResult)
      }
    }

    return NextResponse.json({
      ok: false,
      variantId: explicitVariantId || undefined,
      productTitle: productQuery || "Product",
      variantTitle: tokens.join(" / ") || undefined,
      error: "Could not resolve Shopify variantId for this product.",
    })
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to resolve Shopify product" },
      { status: 500 }
    )
  }
}
