import crypto from "crypto"
import { NextResponse } from "next/server"
import { supabaseServer, supabaseReadOnly } from "@/lib/supabase-server"
import {
  SHOPIFY_AGENT_TOOL_NAMES,
  SHOPIFY_CAPABILITY_IDS,
  executeShopifyAgentTool,
  resolveEnabledShopifyTools,
} from "@/lib/shopify-agent-tools"
import {
  resolveOrCreateTenant,
  startAgentRun,
  completeAgentRun,
  recordToolCall,
} from "@/lib/db/tenants"
import { recordUsageCost, recordSupportEvent } from "@/lib/db/analytics"
import { estimateLlmCostUsd } from "@/lib/analytics/modelPricing"

async function fetchKnowledgeBaseContext(
  userMessage: string,
  maxChunks: number,
  showSourceUrls: boolean
): Promise<string> {
  const limit = Math.min(Math.max(Number(maxChunks) || 10, 1), 25)
  const keywords = (userMessage || "")
    .toLowerCase()
    .split(/[\s,?.!]+/)
    .filter((w) => w.length >= 2)

  const [{ data: products }, { data: sources }] = await Promise.all([
    supabaseReadOnly
      .from("products")
      .select("name, price, description, category, size, color, link, status, shop_domain")
      .not("shop_domain", "is", null)
      .order("created_at", { ascending: false })
      .limit(50),
    supabaseReadOnly
      .from("knowledge_sources")
      .select("type, source_path, metadata, status")
      .eq("status", "active")
      .limit(20),
  ])

  const sections: string[] = []

  if (products && products.length > 0) {
    const scored = products
      .map((p: any) => {
        const hay = `${p.name || ""} ${p.category || ""} ${p.description || ""} ${p.color || ""} ${p.size || ""}`.toLowerCase()
        const score = keywords.reduce((acc, kw) => (hay.includes(kw) ? acc + 1 : acc), 0)
        return { p, score }
      })
      .sort((a, b) => b.score - a.score)

    // Always include top matches, or top catalog items if query is general
    const selected = scored.slice(0, limit).map(({ p }) => p)
    const productLines = selected.map((p: any, idx: number) => {
      const parts = [
        `${idx + 1}. ${p.name} | Price: ${p.price ?? "N/A"} | Status: ${p.status || "active"}`,
        p.category ? `Category: ${p.category}` : "",
        p.size ? `Sizes: ${p.size}` : "",
        p.color ? `Colors: ${p.color}` : "",
        p.description ? `Details: ${p.description}` : "",
        showSourceUrls && p.link ? `URL: ${p.link}` : "",
      ].filter(Boolean)
      return parts.join("\n   ")
    })
    sections.push(`### KNOWLEDGE BASE PRODUCTS (${selected.length})\n${productLines.join("\n")}`)
  }

  if (sources && sources.length > 0) {
    const sourceLines = sources
      .slice(0, 8)
      .map((s: any) => {
        if (s.type === "text" && s.metadata?.content) {
          return `- ${s.source_path}: ${String(s.metadata.content).slice(0, 400)}`
        }
        return `- ${s.source_path} (${s.type})`
      })
    if (sourceLines.length > 0) {
      sections.push(`### KNOWLEDGE BASE DOCUMENTS\n${sourceLines.join("\n")}`)
    }
  }

  return sections.join("\n\n")
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const {
      playbookId,
      playbookName: reqPlaybookName,
      provider: reqProvider,
      model: reqModel,
      customModel: reqCustomModel,
      apiKey: reqApiKey,
      trigger,
      instructions,
      userMessage,
      history,
      variables,
      exitConditions,
      systemTools,
      systemToolConfigs,
      tools: reqTools,
      shopifyCapabilities: reqShopifyCaps,
      subPlaybooks,
      sessionId,
      conversationId,
      visitorId,
      shopDomain,
    } = body

    let provider: "openai" | "openrouter" =
      reqProvider === "openrouter" ? "openrouter" : "openai"
    let model: string =
      reqModel === "custom" && reqCustomModel?.trim()
        ? reqCustomModel.trim()
        : reqModel || "gpt-4o-mini"
    let apiKey: string = (reqApiKey || "").trim()
    let finalInstructions: string = instructions || ""
    let finalTrigger: string = trigger || ""
    let finalName: string = reqPlaybookName || ""
    let finalTools: string[] = Array.isArray(reqTools) ? reqTools : []
    let finalShopifyCaps: string[] = Array.isArray(reqShopifyCaps) ? reqShopifyCaps : []
    let finalSystemTools: Record<string, boolean> =
      systemTools && typeof systemTools === "object" ? systemTools : {}
    let finalSystemToolConfigs: Record<string, any> =
      systemToolConfigs && typeof systemToolConfigs === "object" ? systemToolConfigs : {}

    // Look up persisted playbook in Supabase `agents` if needed
    if (playbookId) {
      const { data: row } = await supabaseServer
        .from("agents")
        .select("*")
        .eq("id", playbookId)
        .maybeSingle()

      if (row) {
        if (!finalName && row.title) finalName = row.title
        if (!finalInstructions) finalInstructions = row.instructions || ""
        const kb = (row.knowledge_base && typeof row.knowledge_base === "object"
          ? row.knowledge_base
          : {}) as Record<string, any>
        if (!finalTrigger && kb.trigger) finalTrigger = kb.trigger
        if (!apiKey && row.api_key) apiKey = row.api_key
        if (!reqProvider && kb.provider) {
          provider = kb.provider === "openrouter" ? "openrouter" : "openai"
        }
        if (finalTools.length === 0 && Array.isArray(row.tools)) {
          finalTools = row.tools
        }
        if (finalShopifyCaps.length === 0 && Array.isArray(kb.shopifyCapabilities)) {
          finalShopifyCaps = kb.shopifyCapabilities
        }
        if (Object.keys(finalSystemTools).length === 0 && kb.systemTools) {
          finalSystemTools = kb.systemTools
        }
        if (Object.keys(finalSystemToolConfigs).length === 0 && kb.systemToolConfigs) {
          finalSystemToolConfigs = kb.systemToolConfigs
        }
        if (!reqModel && row.model_id) {
          const [, ...rest] = String(row.model_id).split(":")
          const parsedModel = rest.join(":")
          model =
            parsedModel === "custom" && row.custom_model_id
              ? row.custom_model_id
              : parsedModel || model
        }
      }
    }

    if (!apiKey) {
      apiKey =
        provider === "openai"
          ? process.env.OPENAI_API_KEY || ""
          : process.env.OPENROUTER_API_KEY || ""
    }

    if (!apiKey) {
      return NextResponse.json(
        {
          error: `No ${provider === "openai" ? "OpenAI" : "OpenRouter"} API key configured. Open the Playbook's Model Settings and paste your API key.`,
        },
        { status: 400 }
      )
    }

    // Resolve Shopify capabilities across Root Playbook and any Crew Sub-Playbooks
    const enabledShopifyCaps = new Set<string>()
    const addCapsIfShopifyEnabled = (toolsArr: string[], capsArr?: string[]) => {
      if (!toolsArr.includes("Shopify")) return
      const effective =
        Array.isArray(capsArr) && capsArr.length > 0 ? capsArr : [...SHOPIFY_CAPABILITY_IDS]
      for (const c of effective) enabledShopifyCaps.add(c)
    }

    addCapsIfShopifyEnabled(finalTools, finalShopifyCaps)
    if (Array.isArray(subPlaybooks)) {
      for (const sp of subPlaybooks) {
        if (Array.isArray(sp?.tools)) {
          addCapsIfShopifyEnabled(sp.tools, sp.shopifyCapabilities)
        }
      }
    }

    const { schemas: shopifySchemas, allowedToolNames } =
      resolveEnabledShopifyTools(enabledShopifyCaps)

    const varSummary =
      variables && Object.keys(variables).length > 0
        ? Object.entries(variables)
            .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`)
            .join("\n")
        : "(none)"

    const exitDesc =
      Array.isArray(exitConditions) && exitConditions.length > 0
        ? `\n\nAvailable exit conditions:\n${exitConditions
            .map((e: any, i: number) => {
              const title = e.name?.trim() || `Exit ${i + 1}`
              const cond = e.description?.trim() || e.label || ""
              const req =
                Array.isArray(e.requiredVariables) && e.requiredVariables.length > 0
                  ? ` (Required variables: ${e.requiredVariables.join(", ")})`
                  : ""
              return `${i + 1}. ${title}: ${cond}${req}`
            })
            .join("\n")}`
        : ""

    const enabledToolsDesc =
      Object.keys(finalSystemTools).length > 0
        ? Object.entries(finalSystemTools)
            .filter(([, enabled]) => Boolean(enabled))
            .map(([key]) => {
              const trig = finalSystemToolConfigs?.[key]?.trigger
              return trig ? `- ${key}: ${trig}` : `- ${key}`
            })
            .join("\n")
        : ""

    const toolCallsExecuted: string[] = []
    let kbContextSection = ""
    if (finalSystemTools.knowledge_base) {
      const kbCfg = finalSystemToolConfigs?.knowledge_base ?? {}
      kbContextSection = await fetchKnowledgeBaseContext(
        userMessage || "",
        kbCfg.maxChunks ?? 10,
        Boolean(kbCfg.showSourceUrls)
      )
      if (kbContextSection) {
        toolCallsExecuted.push("knowledge_base")
      }
    }

    const crewSection =
      Array.isArray(subPlaybooks) && subPlaybooks.length > 0
        ? [
            "### CREW ORCHESTRATION MODE",
            `You are the Root Playbook ("${finalName || "Root"}").`,
            "If the user's message matches a Sub-Playbook's Trigger below, seamlessly adopt that Sub-Playbook's instructions to respond. Otherwise, handle the conversation with the Root Playbook's instructions.",
            "Available Sub-Playbooks:",
            ...subPlaybooks.map(
              (sp: any, i: number) =>
                `${i + 1}. Name: "${sp.name}"\n   Trigger (use when): ${sp.trigger || "(general)"}\n   Instructions: ${sp.instructions || "(none)"}`
            ),
          ].join("\n")
        : ""

    const shopifyGuidance =
      shopifySchemas.length > 0
        ? [
            "### LIVE SHOPIFY STORE TOOLS ENABLED",
            "You have direct access to real-time Shopify store tools. ALWAYS use these tools to look up products, compare items, check live inventory/prices, propose cart/checkout actions, track orders, create returns, or escalate to human support.",
            "Never invent product prices, stock levels, variant IDs, or order statuses.",
            "When adding items to cart or redirecting to checkout via `propose_cart_action`, include the returned `<cart_proposal>...</cart_proposal>` tag verbatim in your final response.",
          ].join("\n")
        : ""

    const systemPrompt = [
      finalName ? `Playbook name / role: ${finalName}` : "",
      finalTrigger ? `Trigger context: ${finalTrigger}` : "",
      finalInstructions || "You are a helpful AI assistant.",
      crewSection,
      shopifyGuidance,
      kbContextSection,
      enabledToolsDesc ? `Enabled system tools:\n${enabledToolsDesc}` : "",
      `Current workflow variables:\n${varSummary}`,
      exitDesc,
    ]
      .filter(Boolean)
      .join("\n\n")

    const endpoint =
      provider === "openai"
        ? "https://api.openai.com/v1/chat/completions"
        : "https://openrouter.ai/api/v1/chat/completions"

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    }
    if (provider === "openrouter") {
      headers["HTTP-Referer"] = "https://ai-chatbot.app"
      headers["X-Title"] = "Voiceflow Version Playbook"
    }

    const historyMessages = Array.isArray(history)
      ? history
          .filter(
            (h: any) =>
              h &&
              (h.role === "user" || h.role === "assistant") &&
              typeof h.content === "string" &&
              h.content.trim().length > 0
          )
          .slice(-10)
      : []

    const currentMessages: any[] = [
      { role: "system", content: systemPrompt },
      ...historyMessages,
      { role: "user", content: userMessage || "Begin." },
    ]

    let finalReply = ""
    const runStartedAt = Date.now()
    const agentRunId = `run_${crypto.randomUUID()}`
    const resolvedShop =
      (typeof shopDomain === "string" && shopDomain.trim()) || "demo-preview.myshopify.com"
    const tenant = await resolveOrCreateTenant(resolvedShop).catch(() => null)
    const activeSessionId = sessionId || `sess_${Date.now()}`
    const activeConversationId = conversationId || activeSessionId

    if (tenant) {
      await startAgentRun({
        agentRunId,
        tenantId: tenant.id,
        shopDomain: tenant.shop_domain,
        sessionId: activeSessionId,
        conversationId: activeConversationId,
        agentId: playbookId || undefined,
        modelId: `${provider}:${model}`,
      }).catch(() => {})
    }

    let totalPromptTokens = 0
    let totalCompletionTokens = 0
    let runFailedError: string | undefined

    // Bounded tool-calling loop (up to 5 rounds)
    for (let round = 0; round < 5; round++) {
      const payload: Record<string, any> = {
        model,
        messages: currentMessages,
        temperature: 0.3,
        max_tokens: 800,
      }
      if (shopifySchemas.length > 0) {
        payload.tools = shopifySchemas
        payload.tool_choice = "auto"
      }

      const response = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const errText = await response.text()
        runFailedError = `${provider.toUpperCase()} error (${response.status}): ${errText.slice(0, 200)}`
        if (tenant) {
          await completeAgentRun({
            agentRunId,
            tenantId: tenant.id,
            status: "failed",
            latencyMs: Date.now() - runStartedAt,
            promptTokens: totalPromptTokens,
            completionTokens: totalCompletionTokens,
            totalTokens: totalPromptTokens + totalCompletionTokens,
            errorMessage: runFailedError,
          }).catch(() => {})
        }
        return NextResponse.json(
          { error: runFailedError },
          { status: response.status }
        )
      }

      const data = await response.json()
      if (data?.usage) {
        totalPromptTokens += Number(data.usage.prompt_tokens || 0)
        totalCompletionTokens += Number(data.usage.completion_tokens || 0)
      }
      const choice = data?.choices?.[0]
      const msg = choice?.message
      if (!msg) break

      const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : []
      if (toolCalls.length === 0) {
        finalReply = (msg.content || "").trim()
        break
      }

      currentMessages.push({
        role: "assistant",
        content: msg.content ?? null,
        tool_calls: toolCalls,
      })

      for (const tc of toolCalls) {
        const fnName: string = tc?.function?.name || ""
        let parsedArgs: Record<string, any> = {}
        try {
          parsedArgs = tc?.function?.arguments ? JSON.parse(tc.function.arguments) : {}
        } catch {
          parsedArgs = {}
        }

        const tcStart = Date.now()
        let tcSuccess = true
        let tcError: string | undefined
        let toolResult = `Tool "${fnName}" is not available.`
        if (SHOPIFY_AGENT_TOOL_NAMES.has(fnName)) {
          toolCallsExecuted.push(fnName)
          try {
            toolResult = await executeShopifyAgentTool(fnName, parsedArgs, {
              sessionId: sessionId || undefined,
              allowedToolNames,
            })
            if (toolResult.toLowerCase().includes('"error"') || toolResult.toLowerCase().includes("failed")) {
              tcSuccess = false
            }
          } catch (e: any) {
            tcSuccess = false
            tcError = e?.message || "Tool execution error"
            toolResult = tcError || "Tool execution error"
          }
        } else {
          tcSuccess = false
          tcError = "Tool unavailable"
        }

        if (tenant) {
          const toolCallId = tc.id || `tc_${crypto.randomUUID()}`
          await recordToolCall({
            toolCallId,
            agentRunId,
            tenantId: tenant.id,
            shopDomain: tenant.shop_domain,
            sessionId: activeSessionId,
            conversationId: activeConversationId,
            toolName: fnName,
            argumentsSanitized: parsedArgs,
            resultSummary: { preview: String(toolResult).slice(0, 300) },
            success: tcSuccess,
            latencyMs: Date.now() - tcStart,
            errorMessage: tcError,
          }).catch(() => {})

          if (fnName === "lookup_order") {
            await recordSupportEvent({
              tenantId: tenant.id,
              shopDomain: tenant.shop_domain,
              sessionId: activeSessionId,
              conversationId: activeConversationId,
              agentRunId,
              toolCallId,
              eventType: tcSuccess ? "order_lookup_success" : "order_lookup_denied",
              resolvedByAi: tcSuccess,
              idempotencyKey: `support:${toolCallId}`,
            }).catch(() => {})
          } else if (fnName === "create_support_ticket") {
            await recordSupportEvent({
              tenantId: tenant.id,
              shopDomain: tenant.shop_domain,
              sessionId: activeSessionId,
              conversationId: activeConversationId,
              agentRunId,
              toolCallId,
              eventType: "ticket_created",
              resolvedByAi: false,
              idempotencyKey: `support:${toolCallId}`,
            }).catch(() => {})
          } else if (fnName === "create_return_request") {
            await recordSupportEvent({
              tenantId: tenant.id,
              shopDomain: tenant.shop_domain,
              sessionId: activeSessionId,
              conversationId: activeConversationId,
              agentRunId,
              toolCallId,
              eventType: "return_requested",
              resolvedByAi: tcSuccess,
              idempotencyKey: `support:${toolCallId}`,
            }).catch(() => {})
          } else if (fnName === "escalate_to_human") {
            await recordSupportEvent({
              tenantId: tenant.id,
              shopDomain: tenant.shop_domain,
              sessionId: activeSessionId,
              conversationId: activeConversationId,
              agentRunId,
              toolCallId,
              eventType: "human_escalated",
              resolvedByAi: false,
              idempotencyKey: `support:${toolCallId}`,
            }).catch(() => {})
          }
        }

        currentMessages.push({
          role: "tool",
          tool_call_id: tc.id,
          name: fnName,
          content: toolResult,
        })
      }
    }

    const totalTokens = totalPromptTokens + totalCompletionTokens
    if (tenant) {
      await completeAgentRun({
        agentRunId,
        tenantId: tenant.id,
        status: "completed",
        latencyMs: Date.now() - runStartedAt,
        promptTokens: totalPromptTokens,
        completionTokens: totalCompletionTokens,
        totalTokens,
      }).catch(() => {})

      if (totalTokens > 0) {
        const costUsd = estimateLlmCostUsd(
          model,
          totalPromptTokens,
          totalCompletionTokens
        )
        await recordUsageCost({
          tenantId: tenant.id,
          shopDomain: tenant.shop_domain,
          agentRunId,
          sessionId: activeSessionId,
          conversationId: activeConversationId,
          provider,
          modelId: model,
          promptTokens: totalPromptTokens,
          completionTokens: totalCompletionTokens,
          totalTokens,
          costUsd,
          idempotencyKey: `cost:${agentRunId}`,
        }).catch(() => {})
      }
    }

    return NextResponse.json({
      reply: finalReply,
      model,
      provider,
      toolCallsExecuted,
    })
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to execute playbook" },
      { status: 500 }
    )
  }
}
