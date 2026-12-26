"use client"

import React, { useState, useEffect, useRef, useCallback } from "react"
import {
  X,
  RotateCcw,
  Bug,
  Send,
  Play,
  AlertTriangle,
  CheckCircle2,
  ShoppingBag,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  GalleryHorizontalEnd,
  CreditCard,
} from "lucide-react"
import type {
  VfCardButton,
  VfCardItem,
  VfEdge,
  VfExecutionLog,
  VfNode,
  VfPlaybook,
  VfRunMessage,
} from "@/types/voiceflow"
import { executeVfGraph, type VfStepAwait } from "@/lib/voiceflow/vfEngine"
import { loadVfWorkflow } from "@/lib/voiceflow/vfWorkflowStore"
import { GraphGuardTracker } from "@/lib/graphEngine"
import { parseCartProposal } from "@/lib/workflowHelpers"

interface VfRunDrawerProps {
  workflowName: string
  nodes: VfNode[]
  edges: VfEdge[]
  playbooks?: VfPlaybook[]
  onClose: () => void
}

function formatInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g)
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-zinc-900">
          {part.slice(2, -2)}
        </strong>
      )
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
    if (linkMatch) {
      return (
        <a
          key={i}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-600 underline hover:text-blue-700"
        >
          {linkMatch[1]}
        </a>
      )
    }
    return <React.Fragment key={i}>{part}</React.Fragment>
  })
}

function FormattedBotMessage({ text }: { text: string }) {
  // Normalize inline " - **" or " - Size" list items onto separate lines if the LLM collapsed them
  const normalized = text
    .replace(/:\s+-\s+/g, ":\n- ")
    .replace(/\s+-\s+\*\*/g, "\n- **")

  const lines = normalized.split("\n")
  return (
    <div className="space-y-1.5 text-[13px] leading-relaxed text-zinc-800">
      {lines.map((line, idx) => {
        const trimmed = line.trim()
        if (!trimmed) return <div key={idx} className="h-1" />
        if (trimmed.startsWith("- ") || trimmed.startsWith("• ")) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-400" />
              <span className="flex-1">{formatInlineMarkdown(trimmed.slice(2))}</span>
            </div>
          )
        }
        return <p key={idx}>{formatInlineMarkdown(trimmed)}</p>
      })}
    </div>
  )
}

function getButtonOpenUrl(btn: VfCardButton): string | null {
  const fromAction = btn.actions?.find((a) => a.type === "open_url" && a.url?.trim())?.url?.trim()
  if (fromAction) return fromAction
  if (btn.action === "url" && btn.url?.trim()) return btn.url.trim()
  return null
}

function VfChatCarousel({
  cards,
  isCarousel,
  onCardButtonClick,
}: {
  cards: VfCardItem[]
  isCarousel?: boolean
  onCardButtonClick: (btn: VfCardButton) => void
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(cards.length > 1)

  const updateScrollState = () => {
    const el = scrollRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }

  const scrollByAmount = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: "smooth" })
  }

  return (
    <div className="mt-1.5 w-full">
      {/* Voiceflow-style header indicator (Screenshot 2) */}
      <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-zinc-500">
        {isCarousel ? (
          <GalleryHorizontalEnd className="h-3.5 w-3.5 text-zinc-400" />
        ) : (
          <CreditCard className="h-3.5 w-3.5 text-zinc-400" />
        )}
        <span>{isCarousel ? "Showed a carousel" : "Showed a card"}</span>
        <ChevronRight className="h-3 w-3 text-zinc-400" />
      </div>

      <div className="relative">
        <div
          ref={scrollRef}
          onScroll={updateScrollState}
          className={`flex gap-3 ${
            isCarousel
              ? "overflow-x-auto pb-1 scroll-smooth snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              : "flex-col"
          }`}
        >
          {cards.map((card) => (
            <div
              key={card.id}
              className={`flex flex-col rounded-xl border border-zinc-200/90 bg-white overflow-hidden shadow-xs ${
                isCarousel ? "w-[210px] shrink-0 snap-start" : "w-[240px]"
              }`}
            >
              {card.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={card.imageUrl}
                  alt={card.title || "Product"}
                  className="h-[205px] w-full object-cover bg-zinc-100"
                />
              )}
              <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
                <div>
                  <div className="text-[13px] font-semibold text-zinc-900 leading-snug line-clamp-2">
                    {card.title}
                  </div>
                  {card.description && (
                    <div className="mt-1 text-[12px] text-zinc-500 leading-snug line-clamp-2">
                      {card.description.replace(/<[^>]+>/g, "")}
                    </div>
                  )}
                </div>

                {(card.buttons ?? []).length > 0 && (
                  <div className="space-y-1.5 pt-0.5">
                    {(card.buttons ?? []).map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => onCardButtonClick(btn)}
                        className="w-full rounded-lg bg-[#EBECEF] hover:bg-[#DFE1E6] px-3 py-2 text-center text-[12px] font-medium text-zinc-900 transition"
                      >
                        {btn.label || "See Product"}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Floating Carousel Navigation Arrows (Screenshot 2) */}
        {isCarousel && cards.length > 1 && canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollByAmount(-222)}
            aria-label="Previous card"
            className="absolute left-1.5 top-[90px] z-10 flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white/95 text-zinc-700 shadow-md hover:bg-white transition"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        )}
        {isCarousel && cards.length > 1 && canScrollRight && (
          <button
            type="button"
            onClick={() => scrollByAmount(222)}
            aria-label="Next card"
            className="absolute right-1.5 top-[90px] z-10 flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white/95 text-zinc-700 shadow-md hover:bg-white transition"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  )
}

export default function VfRunDrawer({
  workflowName,
  nodes,
  edges,
  playbooks = [],
  onClose,
}: VfRunDrawerProps) {
  const [messages, setMessages] = useState<VfRunMessage[]>([])
  const [logs, setLogs] = useState<VfExecutionLog[]>([])
  const [variables, setVariables] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<"idle" | "running" | "waiting" | "completed" | "error" | "stopped">("idle")
  const [awaiting, setAwaiting] = useState<VfStepAwait | null>(null)
  const [input, setInput] = useState("")
  const [showDebugger, setShowDebugger] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const guardRef = useRef<GraphGuardTracker>(new GraphGuardTracker())
  const varsRef = useRef<Record<string, string>>({})
  const messagesRef = useRef<VfRunMessage[]>([])
  const chatEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    messagesRef.current = messages
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, logs])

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
    return `[AI Prompt]: ${prompt}`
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
    ): Promise<{
      reply?: string
      cartProposal?: VfRunMessage["cartProposal"]
      toolCallsExecuted?: string[]
      error?: string
    }> => {
      const pb = playbooks.find((p) => p.id === playbookId)
      const subPlaybooks = (crewOptions?.subPlaybookIds ?? [])
        .map((id) => playbooks.find((p) => p.id === id))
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
            exitConditions: crewOptions
              ? crewOptions.globalExitConditions
              : pb?.exitConditions,
            systemTools: pb?.systemTools,
            systemToolConfigs: pb?.systemToolConfigs,
            tools: pb?.tools,
            shopifyCapabilities: pb?.shopifyCapabilities,
            subPlaybooks: subPlaybooks.length > 0 ? subPlaybooks : undefined,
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
        return { error: err?.message || "Network error running playbook" }
      }
    },
    [playbooks, messages]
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
        const res = await fetch("/api/voiceflow/cart-resolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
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
      setStatus("running")
      setErrorMsg(null)

      const res = await executeVfGraph({
        nodes,
        edges,
        variables: varsRef.current,
        startNodeId: opts?.startNodeId,
        initialPortId: opts?.initialPortId,
        userInput: opts?.userInput,
        guard: guardRef.current,
        callbacks: {
          onMessage: (m) => setMessages((prev) => [...prev, m]),
          onLog: (l) => setLogs((prev) => [...prev, l]),
          onCallAI: callAI,
          onRunPlaybook: runPlaybook,
          onLoadWorkflow: loadVfWorkflow,
          onResolveCartItem: resolveCartItem,
        },
      })

      varsRef.current = { ...res.variables }
      setVariables({ ...res.variables })

      if (res.status === "waiting" && res.awaiting) {
        setAwaiting(res.awaiting)
        setStatus("waiting")
      } else if (res.status === "error" || res.status === "stopped") {
        setAwaiting(null)
        setStatus(res.status)
        setErrorMsg(res.errorMessage || "Execution stopped.")
      } else {
        setAwaiting(null)
        setStatus("completed")
      }
    },
    [nodes, edges, callAI, runPlaybook, resolveCartItem]
  )

  const startNewChat = useCallback(() => {
    guardRef.current = new GraphGuardTracker()
    varsRef.current = {}
    setMessages([])
    setLogs([])
    setVariables({})
    setAwaiting(null)
    setErrorMsg(null)
    runFrom()
  }, [runFrom])

  useEffect(() => {
    startNewChat()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || status !== "waiting" || !awaiting) return

    setMessages((prev) => [
      ...prev,
      { id: `${Date.now()}_u`, role: "user", text: trimmed },
    ])
    setInput("")

    if (awaiting.mode === "text") {
      if (awaiting.saveVariable) {
        varsRef.current[awaiting.saveVariable] = trimmed
      }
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
  }

  const handleButtonClick = (msgId: string, btn: VfCardButton) => {
    if (status !== "waiting" || !awaiting) return
    setMessages((prev) =>
      prev
        .map((m) => (m.id === msgId ? { ...m, chosenButtonId: btn.id } : m))
        .concat({ id: `${Date.now()}_ub`, role: "user", text: btn.label })
    )
    runFrom({
      startNodeId: awaiting.nodeId,
      initialPortId: `btn:${btn.id}`,
      userInput: btn.label,
    })
  }

  return (
    <aside className="flex h-full w-96 shrink-0 flex-col border-l border-zinc-200 bg-white shadow-xl z-20">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-semibold text-zinc-900">Run</span>
          <span className="truncate text-xs text-zinc-500">· {workflowName}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowDebugger((s) => !s)}
            title="Toggle debugger logs & variables"
            className={`rounded-md p-1.5 transition ${
              showDebugger
                ? "bg-blue-50 text-blue-600"
                : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
            }`}
          >
            <Bug className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={startNewChat}
            title="Reset & restart"
            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Status bar */}
      <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50 px-4 py-1.5 text-[11px]">
        <span className="font-medium text-zinc-600">
          Status:{" "}
          <span
            className={
              status === "error" || status === "stopped"
                ? "text-red-600 font-semibold"
                : status === "completed"
                ? "text-emerald-600 font-semibold"
                : "text-blue-600 font-semibold"
            }
          >
            {status === "running"
              ? "Running..."
              : status === "waiting"
              ? "Waiting for input"
              : status === "completed"
              ? "Chat has ended"
              : status === "stopped"
              ? "Stopped by guard"
              : status === "error"
              ? "Error"
              : "Idle"}
          </span>
        </span>
        <span className="text-zinc-400">{logs.length} log(s)</span>
      </div>

      {/* Main area: Chat or Debugger */}
      {showDebugger ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-4 bg-zinc-950 text-zinc-200 font-mono text-[11px]">
          <div>
            <div className="text-zinc-400 uppercase text-[10px] font-semibold mb-1.5">
              Variables
            </div>
            {Object.keys(variables).length === 0 ? (
              <div className="text-zinc-500">No variables set yet.</div>
            ) : (
              <div className="space-y-1 rounded border border-zinc-800 bg-zinc-900 p-2">
                {Object.entries(variables).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <span className="text-blue-400">{k}</span>
                    <span className="text-emerald-300 truncate">{v}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="text-zinc-400 uppercase text-[10px] font-semibold mb-1.5">
              Execution Trace
            </div>
            <div className="space-y-1.5">
              {logs.map((l) => (
                <div
                  key={l.id}
                  className={`rounded border px-2 py-1 ${
                    l.level === "error"
                      ? "border-red-800 bg-red-950/50 text-red-300"
                      : l.level === "warn"
                      ? "border-amber-800 bg-amber-950/40 text-amber-300"
                      : "border-zinc-800 bg-zinc-900 text-zinc-300"
                  }`}
                >
                  <span className="text-zinc-500 mr-1.5">[{l.time}]</span>
                  <span>{l.message}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-zinc-50/50">
          {messages.length === 0 && status === "completed" && (
            <div className="rounded-xl border border-zinc-200 bg-white p-4 text-center text-xs text-zinc-500">
              Workflow completed with no messages. Add a Message node connected to Start to see output here.
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${
                m.role === "user"
                  ? "items-end"
                  : m.role === "system"
                  ? "items-center"
                  : "items-start"
              }`}
            >
              {m.text && (
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#2563EB] text-white whitespace-pre-wrap"
                      : m.role === "system"
                      ? "bg-amber-50 border border-amber-200 text-amber-800 text-center text-xs"
                      : "bg-[#F4F4F5] text-zinc-900"
                  }`}
                >
                  {m.role === "bot" ? <FormattedBotMessage text={m.text} /> : m.text}
                </div>
              )}

              {m.cards && m.cards.length > 0 && (
                <VfChatCarousel
                  cards={m.cards}
                  isCarousel={m.isCarousel}
                  onCardButtonClick={(btn) => {
                    const url = getButtonOpenUrl(btn)
                    if (url) {
                      window.open(url, "_blank", "noopener,noreferrer")
                      const hasEdge =
                        awaiting &&
                        edges.some(
                          (ed) =>
                            ed.source === awaiting.nodeId &&
                            ed.sourcePortId === `btn:${btn.id}`
                        )
                      const hasControlAction = btn.actions?.some(
                        (a) => a.type === "go_to_block" || a.type === "end"
                      )
                      if (!hasEdge && !hasControlAction) return
                    }
                    handleButtonClick(m.id, btn)
                  }}
                />
              )}

              {m.cartProposal && (
                <div className="mt-2 w-full max-w-[85%] rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-zinc-900">
                      Your cart proposal
                    </span>
                    {m.cartProposal.variantId && (
                      <span className="text-[10px] font-mono text-zinc-400">
                        #{m.cartProposal.variantId}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    {m.cartProposal.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={m.cartProposal.imageUrl}
                        alt={m.cartProposal.productTitle}
                        className="h-14 w-14 rounded-xl object-cover border border-zinc-200 shrink-0"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500 border border-zinc-200">
                        <ShoppingBag className="h-6 w-6" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold text-zinc-900 truncate">
                        {m.cartProposal.productTitle}
                      </div>
                      {m.cartProposal.variantTitle && (
                        <div className="text-[11px] text-zinc-500 mt-0.5">
                          {m.cartProposal.variantTitle}
                        </div>
                      )}
                      <div className="text-[11px] text-zinc-500">
                        Quantity: {m.cartProposal.quantity ?? 1}
                        {m.cartProposal.price
                          ? ` · ${m.cartProposal.price} ${m.cartProposal.currencyCode || ""}`
                          : ""}
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-zinc-100 pt-2.5 space-y-2.5">
                    {m.chosenButtonId === "confirm" ? (
                      <div className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                        ✓ Confirmed (Added to Shopify cart)
                      </div>
                    ) : m.chosenButtonId === "cancel" ? (
                      <div className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-500">
                        Cancelled
                      </div>
                    ) : (
                      <>
                        <div className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200/80 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                          Waiting for confirmation
                        </div>
                        {m.buttons && m.buttons.length > 0 && status === "waiting" && (
                          <div className="grid grid-cols-2 gap-2 pt-0.5">
                            {m.buttons.map((b) => {
                              const isConfirm = b.id === "confirm"
                              return (
                                <button
                                  key={b.id}
                                  type="button"
                                  onClick={() => handleButtonClick(m.id, b)}
                                  className={`rounded-lg py-2 text-xs font-semibold transition ${
                                    isConfirm
                                      ? "bg-zinc-900 text-white hover:bg-zinc-800"
                                      : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                                  }`}
                                >
                                  {b.label}
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}

              {m.buttons &&
                m.buttons.length > 0 &&
                (!m.cards || m.cards.length === 0) &&
                !m.cartProposal && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {m.buttons.map((b) => {
                    const chosen = m.chosenButtonId === b.id
                    const locked = !!m.chosenButtonId || status !== "waiting"
                    return (
                      <button
                        key={b.id}
                        type="button"
                        disabled={locked}
                        onClick={() => handleButtonClick(m.id, b)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                          chosen
                            ? "border-blue-600 bg-blue-600 text-white"
                            : locked
                            ? "border-zinc-200 bg-zinc-100 text-zinc-400"
                            : "border-blue-200 bg-white text-blue-600 hover:bg-blue-50"
                        }`}
                      >
                        {b.label}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          ))}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {status === "completed" && (
            <div className="flex items-center justify-center gap-1.5 pt-2 text-[11px] text-zinc-400">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              <span>Chat has ended</span>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>
      )}

      {/* Footer Input / Start New Chat */}
      <div className="border-t border-zinc-200 p-3 bg-white">
        {status === "completed" || status === "error" || status === "stopped" ? (
          <button
            type="button"
            onClick={startNewChat}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition"
          >
            <Play className="h-3.5 w-3.5" />
            Start new chat
          </button>
        ) : (
          <form onSubmit={handleSendText} className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={status !== "waiting"}
              placeholder={
                status === "waiting" ? "Message..." : "Running workflow..."
              }
              className="flex-1 rounded-lg border border-zinc-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none disabled:bg-zinc-50"
            />
            <button
              type="submit"
              disabled={status !== "waiting" || !input.trim()}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 transition"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        )}
      </div>
    </aside>
  )
}
