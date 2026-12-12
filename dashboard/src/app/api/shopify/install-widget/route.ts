import { NextRequest, NextResponse } from "next/server"
import {
  buildShopifyWidgetSnippet,
  getShopifyConfig,
  removeWidgetFromThemeLiquid,
  shopifyAdminFetch,
  upsertWidgetInThemeLiquid,
} from "@/lib/shopify"
import { getStoredShopifySession } from "@/lib/shopify-store"

export async function POST(req: NextRequest) {
  try {
    const config = getShopifyConfig()
    const session = await getStoredShopifySession()

    if (!session.accessToken || !session.shopDomain) {
      return NextResponse.json(
        { error: "Shopify store is not connected. Connect your store first." },
        { status: 401 }
      )
    }

    const body = (await req.json().catch(() => ({}))) as {
      host?: string
      projectId?: string
      themeId?: string
    }

    const host = (body.host || "").trim().replace(/\/+$/, "")
    const projectId = (body.projectId || "uxihntppwtdhuxoiyfnx").trim()
    const themeId = (body.themeId || config.themeId).trim()

    if (!host) {
      return NextResponse.json(
        { error: "Chatbot host URL is required (e.g. https://your-app.vercel.app)." },
        { status: 400 }
      )
    }

    if (!themeId) {
      return NextResponse.json(
        { error: "SHOPIFY_THEME_ID is required." },
        { status: 400 }
      )
    }

    const assetRes = await shopifyAdminFetch<{
      asset: { value?: string }
    }>(
      session.shopDomain,
      session.accessToken,
      `/themes/${themeId}/assets.json?asset[key]=layout/theme.liquid`
    )

    if (!assetRes.ok || !assetRes.data?.asset?.value) {
      return NextResponse.json(
        { error: assetRes.error || "Could not read layout/theme.liquid from Shopify." },
        { status: 502 }
      )
    }

    const snippet = buildShopifyWidgetSnippet(host, projectId)
    const updatedLiquid = upsertWidgetInThemeLiquid(
      assetRes.data.asset.value,
      snippet
    )

    const saveRes = await shopifyAdminFetch(
      session.shopDomain,
      session.accessToken,
      `/themes/${themeId}/assets.json`,
      {
        method: "PUT",
        body: JSON.stringify({
          asset: {
            key: "layout/theme.liquid",
            value: updatedLiquid,
          },
        }),
      }
    )

    if (!saveRes.ok) {
      return NextResponse.json(
        { error: saveRes.error || "Failed to update layout/theme.liquid." },
        { status: 502 }
      )
    }

    return NextResponse.json({
      installed: true,
      shopDomain: session.shopDomain,
      themeId,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unexpected error" },
      { status: 500 }
    )
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const config = getShopifyConfig()
    const session = await getStoredShopifySession()

    if (!session.accessToken || !session.shopDomain) {
      return NextResponse.json(
        { error: "Shopify store is not connected." },
        { status: 401 }
      )
    }

    const themeId =
      req.nextUrl.searchParams.get("themeId") || config.themeId

    if (!themeId) {
      return NextResponse.json(
        { error: "SHOPIFY_THEME_ID is required." },
        { status: 400 }
      )
    }

    const assetRes = await shopifyAdminFetch<{
      asset: { value?: string }
    }>(
      session.shopDomain,
      session.accessToken,
      `/themes/${themeId}/assets.json?asset[key]=layout/theme.liquid`
    )

    if (!assetRes.ok || !assetRes.data?.asset?.value) {
      return NextResponse.json(
        { error: assetRes.error || "Could not read layout/theme.liquid." },
        { status: 502 }
      )
    }

    const cleanedLiquid = removeWidgetFromThemeLiquid(assetRes.data.asset.value)

    const saveRes = await shopifyAdminFetch(
      session.shopDomain,
      session.accessToken,
      `/themes/${themeId}/assets.json`,
      {
        method: "PUT",
        body: JSON.stringify({
          asset: {
            key: "layout/theme.liquid",
            value: cleanedLiquid,
          },
        }),
      }
    )

    if (!saveRes.ok) {
      return NextResponse.json(
        { error: saveRes.error || "Failed to update layout/theme.liquid." },
        { status: 502 }
      )
    }

    return NextResponse.json({ installed: false, themeId })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unexpected error" },
      { status: 500 }
    )
  }
}
