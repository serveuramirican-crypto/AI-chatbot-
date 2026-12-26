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
  const sessionIdRef = useRef<string>(
    typeof crypto !== "undefined" ? crypto.randomUUID() : `vf_${Date.now()}`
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
      const res = await executeVfGraph({
        nodes: nodesRef.current,
        edges: edgesRef.current,
        variables: varsRef.current,
        startNodeId: opts?.startNodeId,
        initialPortId: opts?.initialPortId,
        userInput: opts?.userInput,
        guard: guardRef.current,
        callbacks: {
          onMessage: (m) => {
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
          },
          onCallAI: callAI,
          onRunPlaybook: runPlaybook,
          onLoadWorkflow: loadVfWorkflow,
          onResolveCartItem: resolveCartItem,
        },
      })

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
    [callAI, runPlaybook, resolveCartItem]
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
          setIsActive(true)
          setChecked(true)
          if (!hasStartedRef.current) {
            hasStartedRef.current = true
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

      setMessages((prev) => [
        ...prev,
        { id: `${Date.now()}_u`, role: "user", text: trimmed },
      ])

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
      setMessages((prev) =>
        prev
          .map((m) => (m.id === msgId ? { ...m, chosenButtonId: btnId } : m))
          .concat({ id: `${Date.now()}_ub`, role: "user", text: label })
      )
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
  }
}
