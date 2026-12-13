// ─────────────────────────────────────────────────────────────────────────────
// Agent types — data-isolation architecture
// Each AgentConfig is a fully independent entity. Credentials are referenced
// by ID only — raw keys never live in client state.
// ─────────────────────────────────────────────────────────────────────────────

export type ModelId =
  | 'gpt-4o'
  | 'gpt-4o-mini'
  | 'openai/direct-gpt-4o'
  | 'openai/direct-gpt-4o-mini'
  | 'claude-3-5-sonnet'
  | 'claude-3-5-haiku'
  | 'openrouter/custom'

// ─────────────────────────────────────────────────────────────────────────────
// Credentials — isolated per-agent, referenced not embedded
// ─────────────────────────────────────────────────────────────────────────────

export interface AgentCredential {
  id: string
  /** FK — enforces one credential is never shared across agents */
  agentId: string
  provider: ModelId
  /** Raw key NEVER lives in client state. Client only sees this masked form. */
  maskedKey: string
  createdAt: string
  lastRotatedAt?: string
}

// ─────────────────────────────────────────────────────────────────────────────
// Tools — scoped per-agent
// ─────────────────────────────────────────────────────────────────────────────

export type SystemToolId =
  | 'knowledge_base'
  | 'buttons'
  | 'cards'
  | 'carousels'
  | 'call_forward'
  | 'web_search'
  | 'end'
  | 'query_products_db'
  | 'response_example'
  | 'shopify_product_search'
  | 'shopify_inventory'
  | 'shopify_cart_checkout'
  | 'shopify_order_tracking'
  | 'shopify_return_requests'
  | 'shopify_support_tickets'
  | 'shopify_human_handoff'

export const QUERY_PRODUCTS_DB_TOOL_SCHEMA = {
  name: 'query_products_db',
  description:
    'Searches the product catalog database by name, description, or features. ' +
    'Use this whenever the user asks about product availability, pricing, features, or stock — ' +
    'never guess or fabricate product details.',
  parameters: {
    type: 'object',
    properties: {
      search_query: {
        type: 'string',
        description: 'Natural language search term, e.g. "wireless headphones under $100" or "blue running shoes"',
      },
      color: {
        type: 'string',
        description: 'Optional specific color requested by the user, e.g. "black", "red"',
      },
      size: {
        type: 'string',
        description: 'Optional specific size requested by the user, e.g. "S", "M", "L", "XL"',
      },
      category: {
        type: 'string',
        description: 'Optional product category, e.g. "chemise", "pull", "pantalon"',
      }
    },
    required: ['search_query'],
  },
} as const

export const SEARCH_KNOWLEDGE_BASE_TOOL_SCHEMA = {
  name: 'search_knowledge_base',
  description:
    'Searches the Knowledge Base for product information, FAQs, and store data using a semantic search query.',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Semantic search query, e.g. "black chemise size S" or "return policy"',
      },
      color: {
        type: 'string',
        description: 'Optional specific color requested by the user, e.g. "black", "red"',
      },
      size: {
        type: 'string',
        description: 'Optional specific size requested by the user, e.g. "S", "M", "L", "XL"',
      },
      category: {
        type: 'string',
        description: 'Optional product category, e.g. "chemise", "pull", "pantalon"',
      }
    },
    required: ['query'],
  },
} as const

export const SEARCH_SHOPIFY_PRODUCTS_TOOL_SCHEMA = {
  name: 'search_shopify_products',
  description:
    'Searches the live Shopify store catalog via GraphQL Admin API (2026-10) for products, variants, prices, and availability.',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Search query (keywords, title, product type)' },
      price_max: { type: 'number', description: 'Optional maximum price filter' },
      available_only: { type: 'boolean', description: 'Only return products with at least one available variant' },
      limit: { type: 'number', description: 'Max number of products (1-15)' },
    },
    required: ['query'],
  },
} as const

export const GET_SHOPIFY_PRODUCT_DETAILS_TOOL_SCHEMA = {
  name: 'get_shopify_product_details',
  description:
    'Fetches full details and all variants (sizes, colors, variantId, price, availability) for a single Shopify product by handle or ID.',
  parameters: {
    type: 'object',
    properties: {
      handle: { type: 'string', description: 'Shopify product handle (slug)' },
      product_id: { type: 'string', description: 'Shopify product GID or numeric ID' },
    },
  },
} as const

export const COMPARE_SHOPIFY_PRODUCTS_TOOL_SCHEMA = {
  name: 'compare_shopify_products',
  description:
    'Compares 2 to 4 Shopify products side by side on price, variants, and availability.',
  parameters: {
    type: 'object',
    properties: {
      identifiers: {
        type: 'array',
        items: { type: 'string' },
        description: 'Array of 2-4 product handles or IDs to compare',
      },
    },
    required: ['identifiers'],
  },
} as const

export const PROPOSE_CART_ACTION_TOOL_SCHEMA = {
  name: 'propose_cart_action',
  description:
    'Proposes a Shopify cart action (add, update, remove, clear, or checkout redirect) that requires explicit customer confirmation in the chat widget. Never mutates the cart directly.',
  parameters: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        enum: ['cart:add', 'cart:update', 'cart:remove', 'cart:clear', 'checkout:redirect'],
      },
      variant_id: { type: 'string', description: 'Numeric Shopify ProductVariant ID (required for cart:add)' },
      quantity: { type: 'number', description: 'Integer quantity (1-99 for cart:add, 0-99 for cart:update)' },
      product_title: { type: 'string', description: 'Product title shown on confirmation card' },
      variant_title: { type: 'string', description: 'Optional variant title (e.g. Black / M)' },
      price: { type: 'string', description: 'Verified price from Shopify' },
      currency_code: { type: 'string', description: 'Currency code (e.g. MAD, USD)' },
      image_url: { type: 'string', description: 'Optional product image URL' },
    },
    required: ['action', 'product_title'],
  },
} as const

export const CHECK_SHOPIFY_INVENTORY_TOOL_SCHEMA = {
  name: 'check_shopify_inventory',
  description:
    'Checks real-time Shopify stock quantities (available and on-hand across locations) for a specific ProductVariant ID.',
  parameters: {
    type: 'object',
    properties: {
      variant_id: {
        type: 'string',
        description: 'Shopify ProductVariant GID or numeric ID',
      },
    },
    required: ['variant_id'],
  },
} as const

export const LOOKUP_VERIFIED_ORDER_TOOL_SCHEMA = {
  name: 'lookup_verified_order',
  description:
    'Looks up a Shopify order status, payment status, line items, and shipment tracking info. Requires BOTH order number and customer email for verification.',
  parameters: {
    type: 'object',
    properties: {
      order_name: { type: 'string', description: 'Order number (e.g. #1001 or 1001)' },
      customer_email: { type: 'string', description: 'Customer email address for verification' },
    },
    required: ['order_name', 'customer_email'],
  },
} as const

export const CREATE_RETURN_REQUEST_TOOL_SCHEMA = {
  name: 'create_return_request',
  description:
    'Submits a customer return request into the dashboard for human review (never auto-approves refunds).',
  parameters: {
    type: 'object',
    properties: {
      order_id: { type: 'string', description: 'Shopify Order ID' },
      order_name: { type: 'string', description: 'Order number (e.g. #1001)' },
      reason: { type: 'string', description: 'Customer return reason' },
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            quantity: { type: 'number' },
          },
          required: ['title', 'quantity'],
        },
      },
    },
    required: ['order_id', 'order_name', 'reason', 'items'],
  },
} as const

export const CREATE_SUPPORT_TICKET_TOOL_SCHEMA = {
  name: 'create_support_ticket',
  description:
    'Creates a customer support ticket in the dashboard for follow-up.',
  parameters: {
    type: 'object',
    properties: {
      subject: { type: 'string', description: 'Short ticket subject' },
      summary: { type: 'string', description: 'Detailed summary of the customer issue' },
      category: { type: 'string', description: 'Category (e.g. shipping, order, product, billing)' },
      priority: { type: 'string', enum: ['low', 'normal', 'high', 'urgent'] },
      order_name: { type: 'string', description: 'Optional related order number' },
      customer_email: { type: 'string', description: 'Optional customer email (stored masked)' },
    },
    required: ['subject', 'summary'],
  },
} as const

export const ESCALATE_TO_HUMAN_TOOL_SCHEMA = {
  name: 'escalate_to_human',
  description:
    'Escalates the conversation to a live human support agent and marks the chat session as taken over.',
  parameters: {
    type: 'object',
    properties: {
      reason: { type: 'string', description: 'Reason for escalating to human support' },
    },
    required: ['reason'],
  },
} as const

export type IntegrationToolId =
  | 'api'
  | 'function'
  | 'mcp'
  | 'zendesk'
  | 'salesforce'
  | 'shopify'
  | 'google_sheets'
  | 'gmail'
  | 'airtable'
  | 'make'
  | 'twilio'
  | 'hubspot'

export interface ToolConfig {
  /** The unique ID of this tool instance in the agent's tool array. Usually the SystemToolId for system tools, or a generated ID for integration tools */
  id: SystemToolId | IntegrationToolId | string
  enabled: boolean
  /** 
   * If this is an integration tool (e.g. added dynamically from the "+" menu), this indicates the tool type. 
   * For system tools, this is usually undefined or matches the `id`.
   */
  type?: SystemToolId | IntegrationToolId
  /** Config can be anything, but specifically typed for Integration tools */
  config?: Record<string, unknown>
}

export interface ApiToolConfig extends ToolConfig {
  type: 'api'
  config: {
    /** The ID of the API node this tool is mapped to */
    apiNodeId: string
    /** Trigger description for LLM system prompt */
    triggerOverride: string
    /** Whether to parse and capture the response */
    captureResponse: boolean
    /** Whether to execute asynchronously (fire and forget) */
    asyncExecution: boolean
    /** The actual API configuration copied from the canvas node */
    apiConfig: {
      url: string
      method: string
      headers: { key: string; value: string }[]
      params: { key: string; value: string }[]
      bodyVariables: { key: string; value: string }[]
      timeout: number
    }
  }
}


/**
 * EndToolConfig — special-cased because the End tool has mandatory safety
 * behavior that is NOT toggleable off. These fields are enforced at the
 * orchestrator level regardless of agent config.
 */
export interface EndToolConfig extends ToolConfig {
  id: 'end'
  config: {
    politeGoodbyeMessage: string
    abuseHandlingPolicy: 'block_and_log' | 'block_and_escalate'
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Knowledge base — agent-specific document store
// ─────────────────────────────────────────────────────────────────────────────

export interface KnowledgeBaseDocument {
  id: string
  /** FK — a document belongs to exactly one agent */
  agentId: string
  filename: string
  status: 'processing' | 'indexed' | 'error'
  uploadedAt: string
}

export interface KnowledgeBaseConfig {
  /** Drives the warning icon in the UI */
  isConfigured: boolean
  documents: KnowledgeBaseDocument[]
}

// ─────────────────────────────────────────────────────────────────────────────
// Exit Conditions — defines hand-off targets
// ─────────────────────────────────────────────────────────────────────────────

export interface ExitCondition {
  id: string
  /** Natural language: "If the user asks about billing, hand off to Agent Y" */
  description: string
  /** null = hand off to Orchestrator for re-routing */
  targetAgentId: string | null
}

// ─────────────────────────────────────────────────────────────────────────────
// THE CORE ENTITY — AgentConfig
// Lives in its own normalized collection, keyed by id.
// Never nested inside another agent or inside the canvas node.
// ─────────────────────────────────────────────────────────────────────────────

export interface AgentConfig {
  id: string
  title: string
  model: ModelId
  customModelId?: string

  /** FK into AgentCredential, 1:1, never shared. Null until set. */
  credentialId: string | null

  /**
   * Raw API key — write-only transient field.
   * Set by ApiKeyField so persistAgent can write it to Supabase.
   * Never read back from DB into client state (DB round-trip is server-side only).
   */
  apiKey?: string

  instructions: string

  tools: ToolConfig[]
  /** Owned exclusively by this agent — never shared. */
  knowledgeBase: KnowledgeBaseConfig
  response_examples?: { question: string; answer: string; buttons?: string[] }[]
  exitConditions: ExitCondition[]

  createdAt: string
  updatedAt: string
  status: 'draft' | 'published'
}

// ─────────────────────────────────────────────────────────────────────────────
// Canvas-side node — visual only, points at AgentConfig by id
// ─────────────────────────────────────────────────────────────────────────────

/**
 * AgentNodeData — the canvas representation.
 * It holds ONLY a reference (agentId FK) — never duplicates AgentConfig content.
 * This is the load-bearing isolation guarantee on the canvas side.
 */
export interface AgentNodeData {
  id: string
  type: 'agent'
  position: { x: number; y: number }
  /** FK into the AgentConfig collection */
  agentId: string
}

// ─────────────────────────────────────────────────────────────────────────────
// Orchestrator types
// ─────────────────────────────────────────────────────────────────────────────

export interface Message {
  role: 'user' | 'assistant'
  content: string
}

/**
 * HandoffSummary — transient orchestrator artifact.
 * Generated fresh per hand-off, never persisted into either AgentConfig.
 * Keeps it completely outside the isolation boundary.
 */
export interface HandoffSummary {
  id: string
  fromAgentId: string
  toAgentId: string
  /** AI-generated, short (~1-3 sentences) — never the raw transcript */
  summary: string
  exitConditionId: string
  createdAt: string
}

export interface OrchestratorContext {
  activeAgentId: string
  conversationHistory: Message[]
}
