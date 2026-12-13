import {
  sanitizeShopDomain,
  shopifyGraphQL,
  type ShopifyErrorCode,
  type ShopifyGraphQLOptions,
} from "./shopify"
import { resolveOrCreateTenant, upsertShopInstallation } from "./db/tenants"

export interface InstallationVerificationResult {
  ok: boolean
  shopDomain: string
  shopName?: string
  grantedScopes: string[]
  missingScopes: string[]
  errorCode?: ShopifyErrorCode
  error?: string
}

export async function verifyShopInstallation(
  shopDomain: string,
  accessToken: string,
  requiredScopes: string[] = ["read_products", "read_orders"],
  options?: ShopifyGraphQLOptions
): Promise<InstallationVerificationResult> {
  const cleanShop = sanitizeShopDomain(shopDomain)
  if (!cleanShop) {
    return {
      ok: false,
      shopDomain: "",
      grantedScopes: [],
      missingScopes: requiredScopes,
      errorCode: "INVALID_SHOP",
      error: "Invalid Shopify shop domain.",
    }
  }

  const gql = await shopifyGraphQL<{
    shop: { id: string; name: string; myshopifyDomain: string }
    currentAppInstallation: {
      accessScopes: Array<{ handle: string }>
    }
  }>(
    cleanShop,
    accessToken,
    `query VerifyShopInstallation {
      shop {
        id
        name
        myshopifyDomain
      }
      currentAppInstallation {
        accessScopes {
          handle
        }
      }
    }`,
    undefined,
    options
  )

  if (!gql.ok || !gql.data?.shop || !gql.data?.currentAppInstallation) {
    return {
      ok: false,
      shopDomain: cleanShop,
      grantedScopes: [],
      missingScopes: requiredScopes,
      errorCode: gql.errorCode,
      error: gql.error || "Failed to verify Shopify installation.",
    }
  }

  const grantedScopes = gql.data.currentAppInstallation.accessScopes.map(
    (s) => s.handle
  )
  const grantedSet = new Set(grantedScopes)
  const missingScopes = requiredScopes.filter((s) => !grantedSet.has(s))

  const tenant = await resolveOrCreateTenant(cleanShop, gql.data.shop.name)
  if (tenant) {
    await upsertShopInstallation({
      tenantId: tenant.id,
      shopDomain: cleanShop,
      scopes: grantedScopes,
      installStatus: "installed",
    })
  }

  return {
    ok: missingScopes.length === 0,
    shopDomain: cleanShop,
    shopName: gql.data.shop.name,
    grantedScopes,
    missingScopes,
    errorCode: missingScopes.length > 0 ? "MISSING_SCOPE" : undefined,
    error:
      missingScopes.length > 0
        ? `Missing required Shopify scopes: ${missingScopes.join(", ")}`
        : undefined,
  }
}
