"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { supabase } from "@/lib/supabase"
import { executeVfGraph, type VfStepAwait } from "@/lib/voiceflow/vfEngine"
import { loadVfWorkflow, VF_ACTIVE_WIDGET_ID } from "@/lib/voiceflow/vfWorkflowStore"
import { listVfPlaybooks } from "@/lib/voiceflow/vfPlaybookStore"
import { GraphGuardTracker } from "@/lib/graphEngine"
import { parseCartProposal } from "@/lib/workflowHelpers"
import type { VfEdge, VfNode, VfPlaybook } from "@/types/voiceflow"
import type { ChatMessage } from "./useWorkflowExecutor"

function resolveWidgetShopDomain(): string {
  if (typeof window === "undefined") return ""
  const sp = new URLSearchParams(window.location.search)
  const fromParam = sp.get("shop")
  if (fromParam) return fromParam
  if (document.referrer) {
    try {
      return new URL(document.referrer).hostname
    } catch {}
  }
  return ""
}

function getOrCreateVisitorId(): string {
  if (typeof window === "undefined") return `vis_${Date.now()}`
  try {
    const existing = window.localStorage.getItem("vf_visitor_id")
    if (existing) return existing
    const created =
      typeof crypto !== "undefined" ? crypto.randomUUID() : `vis_${Date.now()}`
    window.localStorage.setItem("vf_visitor_id", created)
    return created
  } catch {
    return typeof crypto !== "undefined" ? crypto.randomUUID() : `vis_${Date.now()}`
  }
}

export function useVfWidgetExecutor() {
  const [checked, setChecked] = useState(false)
  const [isActive, setIsActive] = useState(false)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [runState, setRunState] = useState<"idle" | "running" | "waiting" | "done">("idle")

  const nodesRef = useRef<VfNode[]>([])
  const edgesRef = useRef<VfEdge[]>([])
  const playbooksRef = useRef<VfPlaybook[]>([])
  const guardRef = useRef<GraphGuardTracker>(new GraphGuardTracker())
  const varsRef = useRef<Record<string, string>>({})
  const awaitingRef = useRef<VfStepAwait | null>(null)
  const messagesRef = useRef<ChatMessage[]>([])
  const hasStartedRef = useRef(false)
  const activeWorkflowIdRef = useRef<string | undefined>(undefined)
  const sessionIdRef = useRef<string>(
    typeof crypto !== "undefined" ? crypto.randomUUID() : `vf_${Date.now()}`
  )
  const visitorIdRef = useRef<string>(getOrCreateVisitorId())

  const trackEvent = useCallback(
    (
      ev:
        | {
            type: string
            messageId?: string
            idempotencyKey?: string
            data?: Record<string, unknown>
          }
        | Array<{
            type: string
            messageId?: string
            idempotencyKey?: string
            data?: Record<string, unknown>
          }>
    ) => {
      if (typeof window === "undefined") return
      const list = Array.isArray(ev) ? ev : [ev]
      if (list.length === 0) return
      const shopDomain = resolveWidgetShopDomain()
      const payload = {
        shopDomain,
        events: list.map((item) => ({
          ...item,
          sessionId: sessionIdRef.current,
          conversationId: sessionIdRef.current,
          visitorId: visitorIdRef.current,
          workflowId: activeWorkflowIdRef.current,
          timestamp: new Date().toISOString(),
        })),
      }
      fetch("/api/analytics/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => {})
    },
    []
  )

  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  const callAI = useCallback(async (prompt: string, vars: Record<string, string>) => {
    try {
      const res = await fetch("/api/chat/prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, variables: vars }),
      })
      if (res.ok) {
        const data = await res.json()
        return data.reply || data.text || prompt
      }
    } catch {}
    return prompt
  }, [])

  const runPlaybook = useCallback(
    async (
      playbookId: string,
      vars: Record<string, string>,
      extraInstructions?: string,
      crewOptions?: {
        subPlaybookIds?: string[]
        globalExitConditions?: { id: string; description: string }[]
      }
    ) => {
      const pb = playbooksRef.current.find((p) => p.id === playbookId)
      const subPlaybooks = (crewOptions?.subPlaybookIds ?? [])
        .map((id) => playbooksRef.current.find((p) => p.id === id))
        .filter(Boolean)
        .map((sp) => ({
          id: sp!.id,
          name: sp!.name,
          trigger: sp!.trigger,
          instructions: sp!.instructions,
          tools: sp!.tools,
          shopifyCapabilities: sp!.shopifyCapabilities,
        }))

      const currentMsgs = messagesRef.current
      const lastUserMsg =
        [...currentMsgs].reverse().find((m) => m.role === "user")?.text ||
        vars.last_utterance ||
        "Hello"
      const history = currentMsgs
        .filter((m) => (m.role === "user" || m.role === "bot") && m.text.trim().length > 0)
        .slice(-12)
        .map((m) => ({
          role: m.role === "bot" ? ("assistant" as const) : ("user" as const),
          content: m.text,
        }))

      try {
        const res = await fetch("/api/voiceflow/playbook-run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            playbookId,
            playbookName: pb?.name,
            provider: pb?.provider,
            model: pb?.model,
            customModel: pb?.customModel,
            apiKey: pb?.apiKey,
            trigger: pb?.trigger,
            instructions: [pb?.instructions || "", extraInstructions || ""]
              .filter(Boolean)
              .join("\n\n"),
            userMessage: lastUserMsg,
            history: history.length > 1 ? history.slice(0, -1) : undefined,
            variables: vars,
            exitConditions: crewOptions ? crewOptions.globalExitConditions : pb?.exitConditions,
            systemTools: pb?.systemTools,
            systemToolConfigs: pb?.systemToolConfigs,
            tools: pb?.tools,
            shopifyCapabilities: pb?.shopifyCapabilities,
            subPlaybooks: subPlaybooks.length > 0 ? subPlaybooks : undefined,
            sessionId: sessionIdRef.current,
            conversationId: sessionIdRef.current,
            visitorId: visitorIdRef.current,
            shopDomain: resolveWidgetShopDomain(),
          }),
        })
        const data = await res.json()
        if (!res.ok) return { error: data.error || "Playbook execution failed" }
        const { text: cleanText, cartProposal } = parseCartProposal(data.reply || "")
        return {
          reply: cleanText,
          cartProposal: cartProposal ?? undefined,
          toolCallsExecuted: data.toolCallsExecuted,
        }
      } catch (err: any) {
        return { error: err?.message || "Network error" }
      }
    },
    []
  )

  const resolveCartItem = useCallback(
    async (params: {
      productQuery: string
      variantId?: string
      size?: string
      color?: string
      variantQuery?: string
    }) => {
      try {
        let shopDomain = ""
        if (typeof window !== "undefined") {
          const sp = new URLSearchParams(window.location.search)
          shopDomain = sp.get("shop") || ""
          if (!shopDomain && document.referrer) {
            try {
              shopDomain = new URL(document.referrer).hostname
            } catch {}
          }
        }
        const res = await fetch("/api/voiceflow/cart-resolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...params, shopDomain }),
        })
        return await res.json()
      } catch (err: any) {
        return { ok: false, error: err?.message || "Failed to resolve Shopify product" }
      }
    },
    []
  )

  const runFrom = useCallback(
    async (opts?: { startNodeId?: string; initialPortId?: string; userInput?: string }) => {
      setLoading(true)
      setRunState("running")
      const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now()
      const stepLogs: Array<{
        nodeId?: string
        nodeLabel?: string
        level: string
        message: string
      }> = []
      const res = await executeVfGraph({
        nodes: nodesRef.current,
        edges: edgesRef.current,
        variables: varsRef.current,
        startNodeId: opts?.startNodeId,
        initialPortId: opts?.initialPortId,
        userInput: opts?.userInput,
        guard: guardRef.current,
        callbacks: {
          onLog: (log) => {
            stepLogs.push({
              nodeId: log.nodeId,
              nodeLabel: log.nodeLabel,
              level: log.level,
              message: log.message,
            })
          },
          onMessage: (m) => {
            const elapsedMs = Math.round(
              (typeof performance !== "undefined" ? performance.now() : Date.now()) - startedAt
            )
            setMessages((prev) => [
              ...prev,
              {
                id: m.id,
                role: m.role === "user" ? "user" : "bot",
                text: m.text,
                buttons: m.buttons?.map((b) => ({ id: b.id, label: b.label })),
                cartProposal: m.cartProposal,
              },
            ])
            const batch: Array<{
              type: string
              messageId?: string
              data?: Record<string, unknown>
            }> = [
              {
                type: "message",
                messageId: m.id,
                data: {
                  role: m.role === "user" ? "user" : "assistant",
                  text: m.text,
                  latencyMs: elapsedMs,
                  hasButtons: Boolean(m.buttons && m.buttons.length > 0),
                },
              },
            ]
            if (m.cartProposal) {
              batch.push({
                type: "product_impression",
                messageId: m.id,
                data: {
                  productId: m.cartProposal.productTitle || m.cartProposal.variantId,
                  productTitle: m.cartProposal.productTitle,
                  variantId: m.cartProposal.variantId,
                },
              })
            }
            trackEvent(batch)
          },
          onCallAI: callAI,
          onRunPlaybook: runPlaybook,
          onLoadWorkflow: loadVfWorkflow,
          onResolveCartItem: resolveCartItem,
        },
      })

      if (stepLogs.length > 0) {
        trackEvent(
          stepLogs.map((log) => {
            const node = nodesRef.current.find((n) => n.id === log.nodeId)
            return {
              type: "workflow_step",
              data: {
                nodeId: log.nodeId,
                nodeType: node?.type || "node",
                nodeLabel: log.nodeLabel,
                status: log.level === "error" ? "error" : "ok",
                summary: log.message,
              },
            }
          })
        )
      }

      varsRef.current = { ...res.variables }
      setLoading(false)
      if (res.status === "waiting" && res.awaiting) {
        awaitingRef.current = res.awaiting
        setRunState("waiting")
      } else {
        awaitingRef.current = null
        setRunState("done")
      }
    },
    [callAI, runPlaybook, resolveCartItem, trackEvent]
  )

  // Bootstrap active published Voiceflow workflow
  useEffect(() => {
    let cancelled = false
    async function init() {
      try {
        const { data } = await supabase
          .from("workflows")
          .select("nodes")
          .eq("id", VF_ACTIVE_WIDGET_ID)
          .maybeSingle()

        const cfg = Array.isArray(data?.nodes) ? (data.nodes[0] as any) : null
        const activeId: string | undefined = cfg?.activeWorkflowId
        if (cfg?.logoUrl) setLogoUrl(cfg.logoUrl)

        if (!activeId) {
          if (!cancelled) {
            setIsActive(false)
            setChecked(true)
          }
          return
        }

        const [wf, pbs] = await Promise.all([loadVfWorkflow(activeId), listVfPlaybooks()])
        if (cancelled) return

        if (wf && wf.nodes.length > 0) {
          nodesRef.current = wf.nodes
          edgesRef.current = wf.edges
          playbooksRef.current = pbs
          activeWorkflowIdRef.current = activeId
          setIsActive(true)
          setChecked(true)
          if (!hasStartedRef.current) {
            hasStartedRef.current = true
            trackEvent({
              type: "session_start",
              idempotencyKey: `session_start:${sessionIdRef.current}`,
              data: {
                locale: typeof navigator !== "undefined" ? navigator.language : "en",
              },
            })
            runFrom()
          }
          return
        }
      } catch {}

      if (!cancelled) {
        setIsActive(false)
        setChecked(true)
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [runFrom])

  const handleSend = useCallback(
    (text: string) => {
      const trimmed = text.trim()
      if (!trimmed || !awaitingRef.current) return
      const awaiting = awaitingRef.current

      const userMsgId = `${Date.now()}_u`
      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: "user", text: trimmed },
      ])
      trackEvent({
        type: "message",
        messageId: userMsgId,
        data: { role: "user", text: trimmed },
      })

      if (awaiting.mode === "text") {
        if (awaiting.saveVariable) varsRef.current[awaiting.saveVariable] = trimmed
        runFrom({
          startNodeId: awaiting.nodeId,
          initialPortId: awaiting.stayOnNode ? "__stay__" : "default",
          userInput: trimmed,
        })
      } else if (awaiting.mode === "buttons") {
        const matched = awaiting.buttons?.find(
          (b) => b.label.toLowerCase() === trimmed.toLowerCase()
        )
        if (matched) {
          runFrom({
            startNodeId: awaiting.nodeId,
            initialPortId: `btn:${matched.id}`,
            userInput: trimmed,
          })
        } else if (awaiting.noMatchSupported) {
          runFrom({
            startNodeId: awaiting.nodeId,
            initialPortId: "no_match",
            userInput: trimmed,
          })
        }
      }
    },
    [runFrom]
  )

  const handleButtonClick = useCallback(
    (label: string, btnId: string, msgId: string) => {
      if (!awaitingRef.current) return
      const awaiting = awaitingRef.current
      const userBtnMsgId = `${Date.now()}_ub`
      setMessages((prev) =>
        prev
          .map((m) => (m.id === msgId ? { ...m, chosenButtonId: btnId } : m))
          .concat({ id: userBtnMsgId, role: "user", text: label })
      )
      trackEvent({
        type: "message",
        messageId: userBtnMsgId,
        data: { role: "user", text: label, buttonId: btnId },
      })
      runFrom({
        startNodeId: awaiting.nodeId,
        initialPortId: `btn:${btnId}`,
        userInput: label,
      })
    },
    [runFrom]
  )

  return {
    checked,
    isActive,
    logoUrl,
    messages,
    loading,
    runState,
    handleSend,
    handleButtonClick,
    trackEvent,
  }
}
