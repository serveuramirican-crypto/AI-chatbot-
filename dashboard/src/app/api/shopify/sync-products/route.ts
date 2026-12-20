import { NextResponse } from "next/server"
import { getStoredShopifySession } from "@/lib/shopify-store"
import { syncAllShopifyProductsToKnowledgeBase } from "@/lib/shopify-sync"

export async function POST() {
  try {
    const session = await getStoredShopifySession()
    if (!session.accessToken || !session.shopDomain) {
      return NextResponse.json(
        { ok: false, error: "Shopify store is not connected." },
        { status: 400 }
      )
    }

    const res = await syncAllShopifyProductsToKnowledgeBase(
      session.shopDomain,
      session.accessToken,
      session.tenantId
    )

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: res.error || "Sync failed" },
        { status: 500 }
      )
    }

    return NextResponse.json({
      ok: true,
      syncedCount: res.syncedCount,
      shopDomain: session.shopDomain,
    })
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to sync Shopify products" },
      { status: 500 }
    )
  }
}
