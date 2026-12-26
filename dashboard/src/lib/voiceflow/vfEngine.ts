import {
  evaluateConditionRule,
  GraphGuardTracker,
  MAX_GRAPH_STEPS,
  MAX_NODE_VISITS_DEFAULT,
  resolveVariableValue,
} from "../graphEngine"
import type {
  VfCardButton,
  VfCardItem,
  VfEdge,
  VfExecutionLog,
  VfNode,
  VfPort,
  VfRunMessage,
  VfWorkflow,
} from "../../types/voiceflow"
import type { ParsedCartProposal } from "../../lib/workflowHelpers"

function normalizeVariableName(name: string): string {
  return name.trim().replace(/^\{+|\}+$/g, "").trim()
}

function interpolateVariables(template: string, variables: Record<string, string>): string {
  if (!template) return ""
  return template.replace(/\{\{([^}]+)\}\}|\{([a-zA-Z0-9_]+)\}/g, (_, dbl, sgl) =>
    resolveVariableValue(dbl ?? sgl, variables)
  )
}

export interface VfValidationResult {
  valid: boolean
  errors: string[]
  warnings: string[]
}

/**
 * Compute all output ports for a given node based on its type and configuration.
 */
export function getNodeOutputPorts(node: VfNode): VfPort[] {
  const d = node.data ?? {}
  switch (node.type) {
    case "start":
      return [{ id: "default", label: "Next", kind: "default" }]

    case "message": {
      if (d.attachedListen) {
        const ports: VfPort[] = [{ id: "default", label: "Captured", kind: "default" }]
        if (d.attachedListen.noReplyEnabled) {
          ports.push({ id: "no_reply", label: "No reply", kind: "no_reply" })
        }
        return ports
      }
      return [{ id: "default", label: "Next", kind: "default" }]
    }

    case "cards": {
      const card = d.cards?.[0]
      const ports: VfPort[] = (card?.buttons ?? []).map((b) => ({
        id: `btn:${b.id}`,
        label: b.label || "Button",
        kind: "button",
      }))
      if (d.bottomMessage) ports.push({ id: "default", label: "Next", kind: "default" })
      if (d.noMatchEnabled) ports.push({ id: "no_match", label: "No match", kind: "no_match" })
      if (d.noReplyEnabled) ports.push({ id: "no_reply", label: "No reply", kind: "no_reply" })
      if (ports.length === 0) ports.push({ id: "default", label: "Next", kind: "default" })
      return ports
    }

    case "carousel": {
      const ports: VfPort[] = []
      for (const card of d.cards ?? []) {
        for (const b of card.buttons ?? []) {
          ports.push({
            id: `btn:${b.id}`,
            label: `${card.title || "Card"}: ${b.label || "Button"}`,
            kind: "button",
          })
        }
      }
      if (d.bottomMessage) ports.push({ id: "default", label: "Next", kind: "default" })
      if (d.noMatchEnabled) ports.push({ id: "no_match", label: "No match", kind: "no_match" })
      if (d.noReplyEnabled) ports.push({ id: "no_reply", label: "No reply", kind: "no_reply" })
      if (ports.length === 0) ports.push({ id: "default", label: "Next", kind: "default" })
      return ports
    }

    case "buttons": {
      const ports: VfPort[] = (d.buttons ?? []).map((b) => ({
        id: `btn:${b.id}`,
        label: b.label || "Button",
        kind: "button",
      }))
      if (d.noMatchEnabled) ports.push({ id: "no_match", label: "No match", kind: "no_match" })
      if (d.noReplyEnabled) ports.push({ id: "no_reply", label: "No reply", kind: "no_reply" })
      if (ports.length === 0) ports.push({ id: "default", label: "Next", kind: "default" })
      return ports
    }

    case "listen": {
      const ports: VfPort[] = [{ id: "default", label: "Captured", kind: "default" }]
      if (d.noReplyEnabled) ports.push({ id: "no_reply", label: "No reply", kind: "no_reply" })
      return ports
    }

    case "api":
    case "function":
    case "integration":
    case "mcp":
      return [
        { id: "default", label: "Success", kind: "default" },
        { id: "failure", label: "Fail", kind: "failure" },
      ]

    case "add_to_cart":
      return [
        { id: "btn:confirm", label: "Confirm", kind: "button" },
        { id: "btn:cancel", label: "Cancel", kind: "button" },
      ]

    case "set":
      return [{ id: "default", label: "Next", kind: "default" }]

    case "condition": {
      const ports: VfPort[] = (d.paths ?? []).map((p, idx) => ({
        id: `path:${p.id}`,
        label: p.label || `Path ${idx + 1}`,
        kind: "path",
      }))
      ports.push({ id: "else", label: "Else", kind: "else" })
      return ports
    }

    case "operator": {
      const ports: VfPort[] = (d.exitConditions ?? []).map((ec, idx) => ({
        id: `exit:${ec.id}`,
        label: ec.label || `Exit ${idx + 1}`,
        kind: "exit",
      }))
      if (ports.length === 0) ports.push({ id: "default", label: "Next", kind: "default" })
      return ports
    }

    case "code": {
      const ports: VfPort[] = (d.codePaths ?? []).map((cp, idx) => ({
        id: `code:${cp.id}`,
        label: cp.label || `Path ${idx + 1}`,
        kind: "path",
      }))
      if (ports.length === 0) ports.push({ id: "default", label: "Success", kind: "default" })
      if (d.failurePathEnabled) ports.push({ id: "failure", label: "Fail", kind: "failure" })
      return ports
    }

    case "workflow":
      return [{ id: "default", label: "Next", kind: "default" }]

    case "playbook": {
      const exits = d.exitConditions ?? []
      if (exits.length > 0) {
        return exits.map((ec, idx) => ({
          id: `exit:${ec.id}`,
          label: ec.label || `Exit ${idx + 1}`,
          kind: "exit",
        }))
      }
      return [{ id: "default", label: "Next", kind: "default" }]
    }

    case "crew": {
      const exits = d.crewExitConditions ?? []
      if (exits.length > 0) {
        return exits.map((ec, idx) => ({
          id: `exit:${ec.id}`,
          label: ec.description || `Exit ${idx + 1}`,
          kind: "exit",
        }))
      }
      return [{ id: "default", label: "Next", kind: "default" }]
    }

    case "handoff":
      return [{ id: "default", label: "After handoff", kind: "default" }]

    case "end":
      return []

    default:
      return [{ id: "default", label: "Next", kind: "default" }]
  }
}

/**
 * Validate a Voiceflow Version workflow before running or publishing.
 */
export function validateVfWorkflow(nodes: VfNode[], edges: VfEdge[]): VfValidationResult {
  const errors: string[] = []
  const warnings: string[] = []

  const startNode = nodes.find((n) => n.id === "start" || n.type === "start")
  if (!startNode) {
    errors.push("Workflow is missing a Start node.")
  } else {
    const startOut = edges.filter((e) => e.source === startNode.id)
    if (startOut.length === 0) {
      warnings.push("Start node is not connected to any step.")
    }
  }

  for (const node of nodes) {
    if (node.type === "start") continue
    const d = node.data ?? {}
    if (node.type === "api" && !d.apiUrl?.trim()) {
      warnings.push(`API node "${node.label}" has no URL configured.`)
    }
    if (node.type === "condition" && (!d.paths || d.paths.length === 0)) {
      warnings.push(`Condition node "${node.label}" has no conditional paths configured.`)
    }
    if (node.type === "workflow" && !d.targetWorkflowId) {
      warnings.push(`Workflow node "${node.label}" has no target workflow selected.`)
    }
    if (node.type === "integration" && !d.integrationProvider) {
      warnings.push(`Integration node "${node.label}" has no provider selected.`)
    }
    if (node.type === "mcp" && (!d.mcpServerUrl?.trim() || !d.mcpToolName?.trim())) {
      warnings.push(`MCP node "${node.label}" requires a server URL and tool name.`)
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  }
}

export interface VfStepAwait {
  nodeId: string
  mode: "text" | "buttons"
  buttons?: VfCardButton[]
  saveVariable?: string
  noMatchSupported?: boolean
  stayOnNode?: boolean
}

export interface VfEngineCallbacks {
  onMessage?: (msg: VfRunMessage) => void
  onLog?: (log: VfExecutionLog) => void
  onCallAI?: (prompt: string, variables: Record<string, string>) => Promise<string>
  onRunPlaybook?: (
    playbookId: string,
    variables: Record<string, string>,
    extraInstructions?: string,
    crewOptions?: {
      subPlaybookIds?: string[]
      globalExitConditions?: { id: string; description: string }[]
    }
  ) => Promise<{
    reply?: string
    cartProposal?: ParsedCartProposal
    toolCallsExecuted?: string[]
    error?: string
  }>
  onLoadWorkflow?: (workflowId: string) => Promise<VfWorkflow | null>
  onResolveCartItem?: (params: {
    productQuery: string
    variantId?: string
    size?: string
    color?: string
    variantQuery?: string
  }) => Promise<{
    ok: boolean
    variantId?: string
    productTitle?: string
    variantTitle?: string
    price?: string
    currencyCode?: string
    imageUrl?: string
    error?: string
  }>
  onFetch?: typeof fetch
}

export interface VfExecutionResult {
  status: "completed" | "waiting" | "error" | "stopped"
  awaiting?: VfStepAwait
  variables: Record<string, string>
  stepsExecuted: number
  errorMessage?: string
}

function makeLog(
  level: VfExecutionLog["level"],
  message: string,
  node?: VfNode
): VfExecutionLog {
  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    level,
    nodeId: node?.id,
    nodeLabel: node?.label,
    message,
  }
}

function makeMsg(
  role: VfRunMessage["role"],
  text: string,
  extra?: Partial<VfRunMessage>
): VfRunMessage {
  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    role,
    text,
    ...extra,
  }
}

/**
 * Find the next node ID connected from a given node & output port.
 */
export function findNextNodeId(
  edges: VfEdge[],
  sourceNodeId: string,
  portId: string
): string | null {
  const exact = edges.find((e) => e.source === sourceNodeId && e.sourcePortId === portId)
  if (exact) return exact.target
  if (portId === "default") {
    const fallback = edges.find((e) => e.source === sourceNodeId)
    return fallback ? fallback.target : null
  }
  return null
}

/**
 * Execute a Voiceflow Version workflow graph starting from `startNodeId` (or "start"),
 * pausing when user input/button selection is required, and enforcing cycle & step limits.
 */
export async function executeVfGraph(options: {
  nodes: VfNode[]
  edges: VfEdge[]
  variables: Record<string, string>
  startNodeId?: string
  initialPortId?: string
  userInput?: string
  guard?: GraphGuardTracker
  callbacks?: VfEngineCallbacks
}): Promise<VfExecutionResult> {
  const {
    nodes,
    edges,
    variables,
    startNodeId,
    initialPortId,
    userInput,
    callbacks,
  } = options

  const guard =
    options.guard ??
    new GraphGuardTracker({
      maxGraphSteps: MAX_GRAPH_STEPS,
      maxNodeVisits: MAX_NODE_VISITS_DEFAULT,
    })

  const emitLog = (level: VfExecutionLog["level"], message: string, node?: VfNode) => {
    callbacks?.onLog?.(makeLog(level, message, node))
  }
  const emitMsg = (role: VfRunMessage["role"], text: string, extra?: Partial<VfRunMessage>) => {
    callbacks?.onMessage?.(makeMsg(role, text, extra))
  }

  let currentNodeId: string | null = null

  if (startNodeId && initialPortId === "__stay__") {
    // Multi-turn conversational node (Playbook / Crew) stays active for the next user turn
    currentNodeId = startNodeId
  } else if (startNodeId && initialPortId) {
    // Apply any configured button actions (set_variable, go_to_block, end)
    if (initialPortId.startsWith("btn:")) {
      const btnId = initialPortId.slice(4)
      const srcNode = nodes.find((n) => n.id === startNodeId)
      const allBtns = [
        ...(srcNode?.data?.buttons ?? []),
        ...(srcNode?.data?.cards ?? []).flatMap((c) => c.buttons ?? []),
      ]
      const clickedBtn = allBtns.find((b) => b.id === btnId)
      if (clickedBtn?.actions?.length) {
        for (const act of clickedBtn.actions) {
          if (act.type === "set_variable" && act.variable) {
            variables[normalizeVariableName(act.variable)] = interpolateVariables(
              act.value || "",
              variables
            )
          } else if (act.type === "end") {
            emitLog("info", "Button End action triggered.", srcNode)
            return { status: "completed", variables, stepsExecuted: guard.getTotalSteps() }
          } else if (act.type === "go_to_block" && act.targetNodeId) {
            currentNodeId = act.targetNodeId
          }
        }
      }
    }
    if (!currentNodeId) {
      // Resuming from a waiting node on a specific output port
      currentNodeId = findNextNodeId(edges, startNodeId, initialPortId)
    }
    if (!currentNodeId) {
      emitLog("info", "No outgoing connection from selected branch; workflow ended.")
      return { status: "completed", variables, stepsExecuted: guard.getTotalSteps() }
    }
  } else if (startNodeId) {
    currentNodeId = startNodeId
  } else {
    const startNode = nodes.find((n) => n.id === "start" || n.type === "start")
    if (!startNode) {
      emitLog("error", "Start node not found.")
      return {
        status: "error",
        variables,
        stepsExecuted: guard.getTotalSteps(),
        errorMessage: "Start node not found.",
      }
    }
    currentNodeId = startNode.id
  }

  if (userInput !== undefined) {
    variables.last_utterance = userInput
  }

  while (currentNodeId) {
    const node = nodes.find((n) => n.id === currentNodeId)
    if (!node) {
      emitLog("warn", `Target node "${currentNodeId}" not found; stopping.`)
      return { status: "completed", variables, stepsExecuted: guard.getTotalSteps() }
    }

    const check = guard.recordStep(node.id, node.type)
    if (!check.allowed) {
      emitLog("error", check.message || "Execution limit reached.", node)
      emitMsg("system", check.message || "Execution stopped by safety guard.")
      return {
        status: "stopped",
        variables,
        stepsExecuted: guard.getTotalSteps(),
        errorMessage: check.message,
      }
    }

    emitLog("step", `Executing ${node.type.toUpperCase()} (${node.label})`, node)
    const d = node.data ?? {}

    switch (node.type) {
      case "start": {
        currentNodeId = findNextNodeId(edges, node.id, "default")
        break
      }

      case "message": {
        let content = ""
        if (d.messageMode === "prompt") {
          const prompt = interpolateVariables(d.promptText || "", variables)
          if (!prompt.trim()) {
            emitLog("warn", "Message prompt is empty.", node)
          } else if (callbacks?.onCallAI) {
            content = await callbacks.onCallAI(prompt, variables)
          } else {
            content = prompt
          }
        } else {
          const pool = [d.text || "", ...(d.variants ?? [])].filter((s) => s.trim().length > 0)
          const raw = pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : ""
          content = interpolateVariables(raw, variables)
        }

        if (content) {
          emitMsg("bot", content)
        }

        if (d.attachedListen) {
          const targetVar =
            normalizeVariableName(d.attachedListen.saveVariable || "last_utterance") ||
            "last_utterance"
          emitLog("info", `Block Listen waiting for reply -> {${targetVar}}`, node)
          return {
            status: "waiting",
            awaiting: { nodeId: node.id, mode: "text", saveVariable: targetVar },
            variables,
            stepsExecuted: guard.getTotalSteps(),
          }
        }

        if (d.waitForUserInput) {
          emitLog("info", "Waiting for user input after message.", node)
          return {
            status: "waiting",
            awaiting: { nodeId: node.id, mode: "text", saveVariable: "last_utterance" },
            variables,
            stepsExecuted: guard.getTotalSteps(),
          }
        }

        currentNodeId = findNextNodeId(edges, node.id, "default")
        break
      }

      case "cards": {
        const emitAttachedMsg = async (msg?: typeof d.topMessage) => {
          if (!msg) return
          let text = ""
          if (msg.messageMode === "prompt" && msg.promptText) {
            const p = interpolateVariables(msg.promptText, variables)
            text = callbacks?.onCallAI ? await callbacks.onCallAI(p, variables) : p
          } else {
            const pool = [msg.text || "", ...(msg.variants ?? [])].filter((t) => t.trim().length > 0)
            const chosen = pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : ""
            text = interpolateVariables(chosen, variables)
          }
          if (text.trim()) emitMsg("bot", text)
        }

        await emitAttachedMsg(d.topMessage)
        const card = d.cards?.[0]
        if (card) {
          const renderedCard: VfCardItem = {
            ...card,
            title: interpolateVariables(card.title || "", variables),
            description: interpolateVariables(card.description || "", variables),
          }
          emitMsg("bot", "", {
            cards: [renderedCard],
            buttons: renderedCard.buttons,
          })
          await emitAttachedMsg(d.bottomMessage)
          const cardBtns = renderedCard.buttons ?? []
          const defaultNext = findNextNodeId(edges, node.id, "default")
          const hasInteractiveBranch = cardBtns.some(
            (b) =>
              edges.some((ed) => ed.source === node.id && ed.sourcePortId === `btn:${b.id}`) ||
              b.actions?.some((a) => a.type !== "open_url")
          )
          if (cardBtns.length > 0 && (hasInteractiveBranch || !defaultNext)) {
            return {
              status: "waiting",
              awaiting: {
                nodeId: node.id,
                mode: "buttons",
                buttons: cardBtns,
                noMatchSupported: !!d.noMatchEnabled,
              },
              variables,
              stepsExecuted: guard.getTotalSteps(),
            }
          }
          currentNodeId = defaultNext
          break
        } else {
          await emitAttachedMsg(d.bottomMessage)
        }
        currentNodeId = findNextNodeId(edges, node.id, "default")
        break
      }

      case "carousel": {
        const emitAttachedMsg = async (msg?: typeof d.topMessage) => {
          if (!msg) return
          let text = ""
          if (msg.messageMode === "prompt" && msg.promptText) {
            const p = interpolateVariables(msg.promptText, variables)
            text = callbacks?.onCallAI ? await callbacks.onCallAI(p, variables) : p
          } else {
            const pool = [msg.text || "", ...(msg.variants ?? [])].filter((t) => t.trim().length > 0)
            const chosen = pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : ""
            text = interpolateVariables(chosen, variables)
          }
          if (text.trim()) emitMsg("bot", text)
        }

        await emitAttachedMsg(d.topMessage)
        const cards = (d.cards ?? []).map((c) => ({
          ...c,
          title: interpolateVariables(c.title || "", variables),
          description: interpolateVariables(c.description || "", variables),
        }))
        const allBtns = cards.flatMap((c) => c.buttons ?? [])
        if (cards.length > 0) {
          emitMsg("bot", "", {
            cards,
            isCarousel: true,
            buttons: allBtns,
          })
        }
        await emitAttachedMsg(d.bottomMessage)
        const defaultNext = findNextNodeId(edges, node.id, "default")
        const hasInteractiveBranch = allBtns.some(
          (b) =>
            edges.some((ed) => ed.source === node.id && ed.sourcePortId === `btn:${b.id}`) ||
            b.actions?.some((a) => a.type !== "open_url")
        )
        if (allBtns.length > 0 && (hasInteractiveBranch || !defaultNext)) {
          return {
            status: "waiting",
            awaiting: {
              nodeId: node.id,
              mode: "buttons",
              buttons: allBtns,
              noMatchSupported: !!d.noMatchEnabled,
            },
            variables,
            stepsExecuted: guard.getTotalSteps(),
          }
        }
        currentNodeId = defaultNext
        break
      }

      case "buttons": {
        const btns = (d.buttons ?? []).map((b) => ({
          ...b,
          label: interpolateVariables(b.label || "", variables),
        }))
        if (btns.length > 0) {
          emitMsg("bot", "Choose an option:", { buttons: btns })
          return {
            status: "waiting",
            awaiting: {
              nodeId: node.id,
              mode: "buttons",
              buttons: btns,
              noMatchSupported: !!d.noMatchEnabled,
            },
            variables,
            stepsExecuted: guard.getTotalSteps(),
          }
        }
        currentNodeId = findNextNodeId(edges, node.id, "default")
        break
      }

      case "listen": {
        const targetVar = normalizeVariableName(d.saveVariable || "last_utterance") || "last_utterance"
        emitLog("info", `Listening for user reply -> {${targetVar}}`, node)
        return {
          status: "waiting",
          awaiting: { nodeId: node.id, mode: "text", saveVariable: targetVar },
          variables,
          stepsExecuted: guard.getTotalSteps(),
        }
      }

      case "add_to_cart": {
        const productQuery = interpolateVariables(d.cartProductQuery || "", variables).trim()
        const size = interpolateVariables(d.cartSize || "", variables).trim()
        const color = interpolateVariables(d.cartColor || "", variables).trim()
        const variantQuery = interpolateVariables(d.cartVariantQuery || "", variables).trim()
        const explicitVariantId = interpolateVariables(d.cartVariantId || "", variables).trim()
        const rawQty = parseInt(interpolateVariables(d.cartQuantity || "1", variables), 10)
        const quantity = Number.isFinite(rawQty) && rawQty >= 1 && rawQty <= 99 ? rawQty : 1
        const confirmationPrompt =
          interpolateVariables(
            d.cartConfirmationPrompt || "Shall I confirm adding this to your cart?",
            variables
          ).trim() || "Shall I confirm adding this to your cart?"

        let resolvedVariantId = explicitVariantId || undefined
        let productTitle = productQuery || "Product"
        let variantTitle = [color, size, variantQuery].filter(Boolean).join(" / ") || undefined
        let price = d.cartPrice
        let currencyCode: string | undefined
        let imageUrl = d.cartImageUrl

        if (callbacks?.onResolveCartItem) {
          try {
            const resolved = await callbacks.onResolveCartItem({
              productQuery,
              variantId: explicitVariantId || undefined,
              size: size || undefined,
              color: color || undefined,
              variantQuery: variantQuery || undefined,
            })
            if (resolved.variantId) resolvedVariantId = resolved.variantId
            if (resolved.productTitle) productTitle = resolved.productTitle
            if (resolved.variantTitle) variantTitle = resolved.variantTitle
            if (resolved.price) price = resolved.price
            if (resolved.currencyCode) currencyCode = resolved.currencyCode
            if (resolved.imageUrl) imageUrl = resolved.imageUrl
            if (resolved.ok) {
              emitLog(
                "info",
                `Resolved Shopify variant: ${productTitle}${variantTitle ? ` (${variantTitle})` : ""} [id=${resolvedVariantId}]`,
                node
              )
            } else if (resolved.error) {
              emitLog("warn", `Shopify lookup note: ${resolved.error}`, node)
            }
          } catch (err: any) {
            emitLog("warn", `Shopify lookup failed: ${err?.message || "unknown error"}`, node)
          }
        }

        const confirmButtons: VfCardButton[] = [
          { id: "confirm", label: "Confirm" },
          { id: "cancel", label: "Cancel" },
        ]

        emitMsg("bot", confirmationPrompt, {
          cartProposal: {
            action: "cart:add",
            variantId: resolvedVariantId,
            quantity,
            productTitle,
            variantTitle,
            price,
            currencyCode,
            imageUrl,
            requiresConfirmation: true,
          },
          buttons: confirmButtons,
        })

        return {
          status: "waiting",
          awaiting: {
            nodeId: node.id,
            mode: "buttons",
            buttons: confirmButtons,
            noMatchSupported: false,
          },
          variables,
          stepsExecuted: guard.getTotalSteps(),
        }
      }

      case "set": {
        for (const item of d.assignments ?? []) {
          const varName = normalizeVariableName(item.variable)
          if (!varName) continue
          if (item.mode === "prompt" && callbacks?.onCallAI) {
            const prompt = interpolateVariables(item.value || "", variables)
            variables[varName] = await callbacks.onCallAI(prompt, variables)
          } else {
            variables[varName] = interpolateVariables(item.value || "", variables)
          }
          emitLog("info", `Set {${varName}} = "${variables[varName]}"`, node)
        }
        currentNodeId = findNextNodeId(edges, node.id, "default")
        break
      }

      case "condition": {
        let matchedPortId = "else"
        for (const path of d.paths ?? []) {
          const rules = path.rules ?? []
          if (rules.length === 0) continue
          const ok =
            path.logic === "OR"
              ? rules.some((r) => evaluateConditionRule(r, variables))
              : rules.every((r) => evaluateConditionRule(r, variables))
          if (ok) {
            matchedPortId = `path:${path.id}`
            emitLog("info", `Condition matched path "${path.label}"`, node)
            break
          }
        }
        if (matchedPortId === "else") {
          emitLog("info", "No condition path matched; taking Else branch.", node)
        }
        currentNodeId = findNextNodeId(edges, node.id, matchedPortId)
        break
      }

      case "code": {
        const rawCode = d.code ?? ""
        if (!rawCode.trim()) {
          emitLog("warn", "Code node has no JavaScript; taking default/failure path.", node)
          currentNodeId = findNextNodeId(edges, node.id, d.failurePathEnabled ? "failure" : "default")
          break
        }
        try {
          const fn = new Function("variables", `"use strict";\n${rawCode}`)
          const result = fn(variables)
          let nextPort = d.codePaths?.[0] ? `code:${d.codePaths[0].id}` : "default"
          if (typeof result === "string" && d.codePaths?.length) {
            const found = d.codePaths.find(
              (cp) => cp.label.toLowerCase() === result.toLowerCase() || cp.id === result
            )
            if (found) nextPort = `code:${found.id}`
          }
          emitLog("info", `Code executed successfully -> ${nextPort}`, node)
          currentNodeId = findNextNodeId(edges, node.id, nextPort)
        } catch (err: any) {
          const msg = err?.message || "JavaScript execution error"
          emitLog("error", `Code error: ${msg}`, node)
          if (d.failurePathEnabled) {
            currentNodeId = findNextNodeId(edges, node.id, "failure")
          } else {
            return {
              status: "error",
              variables,
              stepsExecuted: guard.getTotalSteps(),
              errorMessage: msg,
            }
          }
        }
        break
      }

      case "api": {
        const url = interpolateVariables(d.apiUrl || "", variables).trim()
        if (!url) {
          const msg = `API node "${node.label}" has no URL configured.`
          emitLog("error", msg, node)
          const failNext = findNextNodeId(edges, node.id, "failure")
          if (failNext) {
            currentNodeId = failNext
            break
          }
          return { status: "error", variables, stepsExecuted: guard.getTotalSteps(), errorMessage: msg }
        }
        try {
          const fetchFn = callbacks?.onFetch ?? fetch
          const headers: Record<string, string> = {}
          for (const h of d.apiHeaders ?? []) {
            if (h.key.trim()) headers[h.key.trim()] = interpolateVariables(h.value || "", variables)
          }
          const method = d.apiMethod || "GET"
          const init: RequestInit = { method, headers }
          if (method !== "GET" && d.apiBody?.trim()) {
            init.body = interpolateVariables(d.apiBody, variables)
            if (!headers["Content-Type"] && !headers["content-type"]) {
              headers["Content-Type"] = "application/json"
            }
          }
          const res = await fetchFn(url, init)
          const text = await res.text()
          const targetVar = normalizeVariableName(d.apiResponseVariable || "api_response")
          if (targetVar) variables[targetVar] = text
          if (!res.ok) {
            emitLog("warn", `API returned HTTP ${res.status}`, node)
            currentNodeId = findNextNodeId(edges, node.id, "failure")
          } else {
            emitLog("info", `API ${method} ${url} -> ${res.status}`, node)
            currentNodeId = findNextNodeId(edges, node.id, "default")
          }
        } catch (err: any) {
          emitLog("error", `API request failed: ${err?.message ?? "Network error"}`, node)
          currentNodeId = findNextNodeId(edges, node.id, "failure")
        }
        break
      }

      case "function": {
        if (!d.functionCode?.trim()) {
          emitLog("error", `Function node "${node.label}" has no code configured.`, node)
          currentNodeId = findNextNodeId(edges, node.id, "failure")
          break
        }
        try {
          const fn = new Function("variables", `"use strict";\n${d.functionCode}`)
          const out = fn(variables)
          if (d.functionOutputVariable && out !== undefined) {
            const vName = normalizeVariableName(d.functionOutputVariable)
            if (vName) variables[vName] = typeof out === "string" ? out : JSON.stringify(out)
          }
          currentNodeId = findNextNodeId(edges, node.id, "default")
        } catch (err: any) {
          emitLog("error", `Function error: ${err?.message}`, node)
          currentNodeId = findNextNodeId(edges, node.id, "failure")
        }
        break
      }

      case "integration": {
        if (!d.integrationProvider) {
          const msg = `Integration node "${node.label}" is not configured (missing provider).`
          emitLog("error", msg, node)
          currentNodeId = findNextNodeId(edges, node.id, "failure")
          break
        }
        const msg = `Integration "${d.integrationProvider}" requires connected credentials to execute externally.`
        emitLog("warn", msg, node)
        currentNodeId = findNextNodeId(edges, node.id, "failure")
        break
      }

      case "mcp": {
        if (!d.mcpServerUrl?.trim() || !d.mcpToolName?.trim()) {
          emitLog("error", `MCP node "${node.label}" is missing server URL or tool name.`, node)
          currentNodeId = findNextNodeId(edges, node.id, "failure")
          break
        }
        emitLog("warn", `MCP tool "${d.mcpToolName}" requires a live MCP server bridge.`, node)
        currentNodeId = findNextNodeId(edges, node.id, "failure")
        break
      }

      case "operator": {
        const prompt = interpolateVariables(d.operatorPrompt || "", variables)
        if (prompt && callbacks?.onCallAI) {
          const reply = await callbacks.onCallAI(prompt, variables)
          if (reply) emitMsg("bot", reply)
        } else {
          emitLog("info", `Executed ${node.type} step.`, node)
        }
        const firstExit = d.exitConditions?.[0]
        const port = firstExit ? `exit:${firstExit.id}` : "default"
        currentNodeId = findNextNodeId(edges, node.id, port)
        break
      }

      case "playbook": {
        if (d.playbookId && callbacks?.onRunPlaybook) {
          const res = await callbacks.onRunPlaybook(
            d.playbookId,
            variables,
            d.operatorPrompt
          )
          if (res.error) {
            emitLog("error", res.error, node)
            emitMsg("system", res.error)
            return {
              status: "error",
              variables,
              stepsExecuted: guard.getTotalSteps(),
              errorMessage: res.error,
            }
          }
          if (res.toolCallsExecuted?.length) {
            emitLog("info", `Shopify tools executed: ${res.toolCallsExecuted.join(", ")}`, node)
          }
          if (res.reply || res.cartProposal) {
            emitMsg("bot", res.reply || "", { cartProposal: res.cartProposal })
          }
          // Stay in multi-turn conversation on this Playbook node
          emitLog("info", "Waiting for user reply in Playbook...", node)
          return {
            status: "waiting",
            awaiting: {
              nodeId: node.id,
              mode: "text",
              saveVariable: "last_utterance",
              stayOnNode: true,
            },
            variables,
            stepsExecuted: guard.getTotalSteps(),
          }
        } else {
          emitLog("warn", `Playbook node "${node.label}" has no playbook selected.`, node)
        }
        const firstExit = d.exitConditions?.[0]
        const port = firstExit ? `exit:${firstExit.id}` : "default"
        currentNodeId = findNextNodeId(edges, node.id, port)
        break
      }

      case "crew": {
        const rootId = d.crewRootPlaybookId
        if (rootId && callbacks?.onRunPlaybook) {
          const res = await callbacks.onRunPlaybook(
            rootId,
            variables,
            undefined,
            {
              subPlaybookIds: d.crewSubPlaybookIds ?? [],
              globalExitConditions: d.crewExitConditions ?? [],
            }
          )
          if (res.error) {
            emitLog("error", res.error, node)
            emitMsg("system", res.error)
            return {
              status: "error",
              variables,
              stepsExecuted: guard.getTotalSteps(),
              errorMessage: res.error,
            }
          }
          if (res.toolCallsExecuted?.length) {
            emitLog("info", `Crew Shopify tools executed: ${res.toolCallsExecuted.join(", ")}`, node)
          }
          if (res.reply || res.cartProposal) {
            emitMsg("bot", res.reply || "", { cartProposal: res.cartProposal })
          }
          // Stay in multi-turn conversation on this Crew node
          emitLog("info", "Waiting for user reply in Crew...", node)
          return {
            status: "waiting",
            awaiting: {
              nodeId: node.id,
              mode: "text",
              saveVariable: "last_utterance",
              stayOnNode: true,
            },
            variables,
            stepsExecuted: guard.getTotalSteps(),
          }
        } else {
          emitLog("warn", `Crew node "${node.label}" has no Root playbook selected.`, node)
        }
        const firstExit = d.crewExitConditions?.[0]
        const port = firstExit ? `exit:${firstExit.id}` : "default"
        currentNodeId = findNextNodeId(edges, node.id, port)
        break
      }

      case "workflow": {
        if (!d.targetWorkflowId || !callbacks?.onLoadWorkflow) {
          emitLog("warn", "Workflow node has no target workflow selected.", node)
          currentNodeId = findNextNodeId(edges, node.id, "default")
          break
        }
        const subWf = await callbacks.onLoadWorkflow(d.targetWorkflowId)
        if (!subWf) {
          emitLog("error", `Sub-workflow "${d.targetWorkflowId}" could not be loaded.`, node)
          currentNodeId = findNextNodeId(edges, node.id, "default")
          break
        }
        emitLog("info", `Entering sub-workflow "${subWf.name}"`, node)
        const subRes = await executeVfGraph({
          nodes: subWf.nodes,
          edges: subWf.edges,
          variables,
          guard,
          callbacks,
        })
        if (subRes.status === "waiting" || subRes.status === "error" || subRes.status === "stopped") {
          return subRes
        }
        currentNodeId = findNextNodeId(edges, node.id, "default")
        break
      }

      case "handoff": {
        const msg = interpolateVariables(
          d.handoffMessage || `Transferring conversation to live agent (${d.handoffProvider || "Unconfigured"}).`,
          variables
        )
        emitMsg("system", msg)
        emitLog("info", `Handoff triggered (${d.handoffProvider || "none"}).`, node)
        currentNodeId = findNextNodeId(edges, node.id, "default")
        break
      }

      case "end": {
        if (d.endMessageEnabled && d.endMessage?.trim()) {
          emitMsg("bot", interpolateVariables(d.endMessage, variables))
        }
        emitLog("info", "Workflow reached End node.", node)
        return {
          status: "completed",
          variables,
          stepsExecuted: guard.getTotalSteps(),
        }
      }

      default:
        currentNodeId = findNextNodeId(edges, node.id, "default")
    }
  }

  return {
    status: "completed",
    variables,
    stepsExecuted: guard.getTotalSteps(),
  }
}
