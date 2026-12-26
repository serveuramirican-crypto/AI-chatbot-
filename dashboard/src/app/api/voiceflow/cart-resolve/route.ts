import { NextRequest, NextResponse } from "next/server"
import { getStoredShopifySession } from "@/lib/shopify-store"
import { searchShopifyProducts, type ShopifyProductVariant } from "@/lib/shopify-catalog"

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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const productQuery = String(body.productQuery || "").trim()
    const explicitVariantId = String(body.variantId || "").trim()
    const size = String(body.size || "").trim()
    const color = String(body.color || "").trim()
    const variantQuery = String(body.variantQuery || "").trim()

    if (!productQuery && !explicitVariantId) {
      return NextResponse.json(
        { ok: false, error: "Product name or variant ID is required." },
        { status: 400 }
      )
    }

    const session = await getStoredShopifySession()
    if (!session.shopDomain || !session.accessToken) {
      return NextResponse.json({
        ok: false,
        variantId: explicitVariantId || undefined,
        productTitle: productQuery || "Product",
        variantTitle: [color, size, variantQuery].filter(Boolean).join(" / ") || undefined,
        error: "Shopify store not connected",
      })
    }

    const searchTerm = productQuery || explicitVariantId
    const res = await searchShopifyProducts(session.shopDomain, session.accessToken, {
      query: searchTerm,
      limit: 5,
    })

    if (!res.ok || res.products.length === 0) {
      return NextResponse.json({
        ok: false,
        variantId: explicitVariantId || undefined,
        productTitle: productQuery || "Product",
        variantTitle: [color, size, variantQuery].filter(Boolean).join(" / ") || undefined,
        error: res.error || "No matching Shopify product found",
      })
    }

    const tokens = [size, color, variantQuery].filter(Boolean)

    // If explicit numeric variantId was provided, try to find it across matched products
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

    if (!bestVariant) {
      return NextResponse.json({
        ok: false,
        productTitle: product.title,
        imageUrl: product.featuredImageUrl,
        error: "Product has no variants",
      })
    }

    return NextResponse.json({
      ok: true,
      variantId: bestVariant.variantId,
      productTitle: product.title,
      variantTitle:
        bestVariant.title === "Default Title"
          ? [color, size, variantQuery].filter(Boolean).join(" / ") || undefined
          : bestVariant.title,
      price: bestVariant.price,
      currencyCode: bestVariant.currencyCode,
      imageUrl: bestVariant.imageUrl || product.featuredImageUrl,
    })
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to resolve Shopify product" },
      { status: 500 }
    )
  }
}
