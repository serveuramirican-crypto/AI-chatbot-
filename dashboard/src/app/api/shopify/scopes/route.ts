import { NextResponse } from "next/server"
import {
  SHOPIFY_API_VERSION,
  SHOPIFY_SCOPES,
  shopifyGraphQL,
} from "@/lib/shopify"
import { getStoredShopifySession } from "@/lib/shopify-store"

const REQUIRED_SALES_SUPPORT_SCOPES = [
  "read_products",
  "read_orders",
]

const OPTIONAL_OR_LEGACY_SCOPES = [
  "write_orders",
  "read_themes",
  "write_themes",
  "write_theme_code",
  "read_customers",
]

export async function GET() {
  const session = await getStoredShopifySession()
  if (!session.accessToken || !session.shopDomain) {
    return NextResponse.json(
      { error: "Shopify store is not connected." },
      { status: 401 }
    )
  }

  const gql = await shopifyGraphQL<{
    currentAppInstallation: {
      accessScopes: Array<{ handle: string; description: string }>
    }
  }>(
    session.shopDomain,
    session.accessToken,
    `query AuditInstalledScopes {
      currentAppInstallation {
        accessScopes {
          handle
          description
        }
      }
    }`
  )

  if (!gql.ok || !gql.data?.currentAppInstallation) {
    return NextResponse.json(
      { error: gql.error || "Failed to query currentAppInstallation.accessScopes." },
      { status: 502 }
    )
  }

  const granted = gql.data.currentAppInstallation.accessScopes
  const grantedSet = new Set(granted.map((s) => s.handle))
  const declared = SHOPIFY_SCOPES.split(",").map((s) => s.trim()).filter(Boolean)

  const missingRequired = REQUIRED_SALES_SUPPORT_SCOPES.filter(
    (s) => !grantedSet.has(s)
  )

  return NextResponse.json({
    apiVersion: SHOPIFY_API_VERSION,
    shopDomain: session.shopDomain,
    declaredScopes: declared,
    grantedScopes: granted,
    requiredScopes: REQUIRED_SALES_SUPPORT_SCOPES,
    optionalOrLegacyScopes: OPTIONAL_OR_LEGACY_SCOPES,
    missingRequiredScopes: missingRequired,
    note: "Order fulfillment status and trackingInfo are covered by read_orders; read_fulfillments is not required.",
  })
}
