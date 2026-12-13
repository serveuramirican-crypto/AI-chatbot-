import {
  shopifyGraphQL,
  type ShopifyErrorCode,
  type ShopifyGraphQLOptions,
} from "./shopify"

export interface AuthorizedCustomerSummary {
  id: string
  firstName: string | null
  lastName: string | null
  ordersCount: string
  state: string
}

export async function getAuthorizedCustomerSummary(
  shopDomain: string,
  accessToken: string,
  params: {
    authorized: boolean
    email?: string
    customerId?: string
  },
  options?: ShopifyGraphQLOptions
): Promise<{
  ok: boolean
  customer: AuthorizedCustomerSummary | null
  errorCode?: ShopifyErrorCode
  error?: string
}> {
  if (!params.authorized) {
    return {
      ok: false,
      customer: null,
      errorCode: "AUTH_FAILED",
      error: "Customer data access requires explicit verification.",
    }
  }

  if (!params.email && !params.customerId) {
    return {
      ok: false,
      customer: null,
      error: "Provide email or customerId.",
    }
  }

  if (params.customerId) {
    const gid = params.customerId.startsWith("gid://")
      ? params.customerId
      : `gid://shopify/Customer/${params.customerId}`

    const gql = await shopifyGraphQL<{
      customer: {
        id: string
        firstName: string | null
        lastName: string | null
        numberOfOrders: string
        state: string
      } | null
    }>(
      shopDomain,
      accessToken,
      `query GetCustomerById($id: ID!) {
        customer(id: $id) {
          id
          firstName
          lastName
          numberOfOrders
          state
        }
      }`,
      { id: gid },
      options
    )

    if (!gql.ok) {
      return {
        ok: false,
        customer: null,
        errorCode: gql.errorCode,
        error: gql.error,
      }
    }

    const c = gql.data?.customer
    return {
      ok: true,
      customer: c
        ? {
            id: c.id,
            firstName: c.firstName,
            lastName: c.lastName,
            ordersCount: c.numberOfOrders,
            state: c.state,
          }
        : null,
    }
  }

  const gql = await shopifyGraphQL<{
    customers: {
      edges: Array<{
        node: {
          id: string
          firstName: string | null
          lastName: string | null
          numberOfOrders: string
          state: string
        }
      }>
    }
  }>(
    shopDomain,
    accessToken,
    `query LookupCustomerByEmail($query: String!) {
      customers(first: 1, query: $query) {
        edges {
          node {
            id
            firstName
            lastName
            numberOfOrders
            state
          }
        }
      }
    }`,
    { query: `email:${params.email!.trim()}` },
    options
  )

  if (!gql.ok) {
    return {
      ok: false,
      customer: null,
      errorCode: gql.errorCode,
      error: gql.error,
    }
  }

  const c = gql.data?.customers?.edges?.[0]?.node
  return {
    ok: true,
    customer: c
      ? {
          id: c.id,
          firstName: c.firstName,
          lastName: c.lastName,
          ordersCount: c.numberOfOrders,
          state: c.state,
        }
      : null,
  }
}
