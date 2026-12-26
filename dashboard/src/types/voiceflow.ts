import type { ConditionOperator } from "./graphNode"
import type { ShopifyCapabilityId } from "../lib/shopify-agent-tools"
import type { ParsedCartProposal } from "../lib/workflowHelpers"

export const VF_SHOPIFY_CAPABILITY_IDS: readonly ShopifyCapabilityId[] = [
  "shopify_product_search",
  "shopify_inventory",
  "shopify_cart_checkout",
  "shopify_order_tracking",
  "shopify_return_requests",
  "shopify_support_tickets",
  "shopify_human_handoff",
] as const

export type VfNodeCategory = "scripted" | "agentic" | "tools" | "logic"

export type VfNodeType =
  | "start"
  // Scripted
  | "message"
  | "cards"
  | "carousel"
  | "buttons"
  | "listen"
  // Agentic
  | "playbook"
  | "crew"
  // Tools
  | "api"
  | "function"
  | "integration"
  | "mcp"
  | "add_to_cart"
  // Logic
  | "set"
  | "condition"
  | "operator"
  | "code"
  | "workflow"
  | "handoff"
  | "end"

export interface VfPort {
  id: string
  label: string
  kind?: "default" | "button" | "path" | "else" | "no_match" | "no_reply" | "failure" | "exit"
}

export type VfButtonActionType =
  | "go_to_block"
  | "go_to_intent"
  | "call_forward"
  | "handoff"
  | "end"
  | "set_variable"
  | "open_url"
  | "tool"
  | "code"
  | "component"

export interface VfCardButtonAction {
  id: string
  type: VfButtonActionType
  url?: string
  targetNodeId?: string
  variable?: string
  value?: string
  intent?: string
  phone?: string
  workflowId?: string
  code?: string
  toolName?: string
  handoffMessage?: string
}

export interface VfCardButton {
  id: string
  label: string
  action?: "path" | "url"
  url?: string
  actions?: VfCardButtonAction[]
}

export interface VfCardItem {
  id: string
  title: string
  description: string
  imageUrl: string
  imageSourceType: "upload" | "link"
  buttons: VfCardButton[]
}

export interface VfConditionRule {
  id: string
  variable: string
  operator: ConditionOperator
  value: string
}

export interface VfConditionPath {
  id: string
  label: string
  logic: "AND" | "OR"
  rules: VfConditionRule[]
}

export interface VfSetAssignment {
  id: string
  variable: string
  mode: "value" | "expression" | "prompt"
  value: string
}

export interface VfPropertyAssignment {
  id: string
  property: string
  value: string
}

export interface VfCodePath {
  id: string
  label: string
}

export interface VfHeaderPair {
  id: string
  key: string
  value: string
}

export interface VfAttachedMessage {
  messageMode?: "scripted" | "prompt"
  text?: string
  variants?: string[]
  promptText?: string
}

export interface VfNodeData {
  // Start
  triggerDescription?: string
  events?: string[]

  // Message
  messageMode?: "scripted" | "prompt"
  text?: string
  variants?: string[]
  promptText?: string
  waitForUserInput?: boolean
  attachedListen?: {
    saveVariable: string
    noReplyEnabled?: boolean
    listenForOtherTriggers?: boolean
  }

  // Cards / Carousel
  cards?: VfCardItem[]
  noMatchEnabled?: boolean
  noReplyEnabled?: boolean
  topMessage?: VfAttachedMessage
  bottomMessage?: VfAttachedMessage

  // Buttons
  buttons?: VfCardButton[]
  listenForOtherTriggers?: boolean

  // Listen
  saveVariable?: string

  // API
  apiName?: string
  apiMethod?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  apiUrl?: string
  apiHeaders?: VfHeaderPair[]
  apiBody?: string
  apiResponseVariable?: string

  // Function
  functionName?: string
  functionCode?: string
  functionOutputVariable?: string

  // Integration
  integrationProvider?: string
  integrationAction?: string
  integrationConfig?: Record<string, string>

  // MCP
  mcpServerUrl?: string
  mcpToolName?: string
  mcpArgsJson?: string
  mcpOutputVariable?: string

  // Add to Cart (Shopify)
  cartProductQuery?: string
  cartVariantId?: string
  cartSize?: string
  cartColor?: string
  cartVariantQuery?: string
  cartQuantity?: string
  cartConfirmationPrompt?: string
  cartPrice?: string
  cartImageUrl?: string

  // Set
  assignments?: VfSetAssignment[]
  propertyAssignments?: VfPropertyAssignment[]

  // Condition
  paths?: VfConditionPath[]

  // Operator
  operatorPrompt?: string
  operatorTools?: string[]
  exitConditions?: { id: string; label: string }[]

  // Code
  code?: string
  codePaths?: VfCodePath[]
  failurePathEnabled?: boolean

  // Workflow
  targetWorkflowId?: string

  // Handoff
  handoffProvider?: string
  handoffMessage?: string

  // End
  endMessageEnabled?: boolean
  endMessage?: string

  // Agentic (Playbook / Crew)
  playbookId?: string
  agentId?: string
  crewRootPlaybookId?: string
  crewSubPlaybookIds?: string[]
  crewExitConditions?: VfPlaybookExitCondition[]
  crewTalksFirst?: boolean
  crewListenForOtherTriggers?: boolean
}

export interface VfNode {
  id: string
  type: VfNodeType
  label: string
  position: { x: number; y: number }
  data: VfNodeData
}

export interface VfEdge {
  id: string
  source: string
  sourcePortId: string
  target: string
}

export interface VfStickyNote {
  id: string
  text: string
  position: { x: number; y: number }
  color: "yellow" | "blue" | "green" | "pink"
}

export type VfModelProvider = "openai" | "openrouter"

export interface VfPlaybookExitCondition {
  id: string
  name?: string
  description: string
  requiredVariables?: string[]
  messages?: string[]
}

export interface VfSystemToolConfig {
  trigger: string
  messages?: string[]
  showSourceUrls?: boolean
  maxChunks?: number
}

export type VfSystemToolKey =
  | "knowledge_base"
  | "buttons"
  | "cards"
  | "carousels"
  | "web_search"
  | "end"

export interface VfPlaybook {
  id: string
  name: string
  trigger: string
  instructions: string
  provider: VfModelProvider
  model: string
  customModel?: string
  apiKey?: string
  tools: string[]
  shopifyCapabilities?: ShopifyCapabilityId[]
  systemTools: Record<VfSystemToolKey, boolean>
  systemToolConfigs?: Partial<Record<VfSystemToolKey, VfSystemToolConfig>>
  exitConditions: VfPlaybookExitCondition[]
  updated_at: string
}

export interface VfWorkflowMeta {
  id: string
  name: string
  updated_at: string
  isPublished?: boolean
  published_at?: string | null
}

export interface VfWorkflow {
  id: string
  name: string
  nodes: VfNode[]
  edges: VfEdge[]
  notes?: VfStickyNote[]
  startNodePos: { x: number; y: number }
  updated_at: string
}

export interface VfExecutionLog {
  id: string
  time: string
  level: "info" | "warn" | "error" | "step"
  nodeId?: string
  nodeLabel?: string
  message: string
}

export interface VfRunMessage {
  id: string
  role: "bot" | "user" | "system"
  text: string
  buttons?: VfCardButton[]
  cards?: VfCardItem[]
  isCarousel?: boolean
  chosenButtonId?: string
  cartProposal?: ParsedCartProposal
}
