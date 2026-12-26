"use client"

import React from "react"
import {
  Flag,
  MessageSquare,
  CreditCard,
  GalleryHorizontalEnd,
  MousePointerClick,
  Ear,
  Globe,
  Code2,
  Plug,
  Cpu,
  Sliders,
  GitBranch,
  Bot,
  FileCode2,
  Workflow,
  Headset,
  LogOut,
  BookOpen,
  Users,
  Plus,
  ImageIcon,
  Link2,
  ShoppingCart,
} from "lucide-react"
import type { VfNode, VfNodeType, VfPlaybook } from "@/types/voiceflow"
import { getNodeOutputPorts } from "@/lib/voiceflow/vfEngine"

export const VF_START_WIDTH = 112
export const VF_START_HEIGHT = 40
export const VF_NODE_WIDTH = 240
export const VF_CARD_NODE_WIDTH = 256
export const VF_NODE_HEADER_H = 36
export const VF_NODE_BODY_H = 34
export const VF_PORT_ROW_H = 26
export const VF_ATTACHED_LISTEN_H = 52

function stripRichText(value?: string): string {
  if (!value) return ""
  return value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
}

function getButtonOpenUrl(btn: {
  action?: string
  url?: string
  actions?: { type: string; url?: string }[]
}): string | null {
  const fromActions = btn.actions?.find((a) => a.type === "open_url" && a.url?.trim())?.url?.trim()
  if (fromActions) return fromActions
  if (btn.action === "url" && btn.url?.trim()) return btn.url.trim()
  return null
}

export function isSingleDefaultPort(node: VfNode): boolean {
  if (node.type === "message" && node.data?.attachedListen) return false
  const ports = getNodeOutputPorts(node)
  return ports.length === 1 && ports[0].id === "default"
}

export function getInputPortPos(node: VfNode): { x: number; y: number } {
  return { x: node.position.x, y: node.position.y + 20 }
}

export function getOutputPortPos(
  node: VfNode,
  portId: string
): { x: number; y: number } {
  if (node.type === "start") {
    return {
      x: node.position.x + VF_START_WIDTH,
      y: node.position.y + VF_START_HEIGHT / 2,
    }
  }
  if (node.type === "message" && node.data?.attachedListen) {
    const baseTop = node.position.y + VF_NODE_HEADER_H + VF_NODE_BODY_H
    if (portId === "no_reply" && node.data.attachedListen.noReplyEnabled) {
      return {
        x: node.position.x + VF_NODE_WIDTH,
        y: baseTop + VF_ATTACHED_LISTEN_H + VF_PORT_ROW_H / 2,
      }
    }
    return {
      x: node.position.x + VF_NODE_WIDTH,
      y: baseTop + VF_ATTACHED_LISTEN_H / 2,
    }
  }
  if (node.type === "cards" || node.type === "carousel") {
    const ports = getNodeOutputPorts(node)
    if (ports.length === 1 && ports[0].id === "default") {
      return { x: node.position.x + VF_CARD_NODE_WIDTH, y: node.position.y + 20 }
    }
    const d = node.data ?? {}
    const cardsList =
      node.type === "cards"
        ? [
            d.cards?.[0] ?? {
              id: "c1",
              title: "",
              description: "",
              imageUrl: "",
              imageSourceType: "upload" as const,
              buttons: [],
            },
          ]
        : d.cards ?? []
    const topMsgOffset = d.topMessage ? 48 : 0
    let y = node.position.y + VF_NODE_HEADER_H + topMsgOffset + 9 // 36px header + optional topMsg + 8px margin + 1px border
    for (const card of cardsList) {
      y += 10 + 40 // 10px top pad + 40px thumb/text row
      const btns = card.buttons ?? []
      if (btns.length > 0) {
        y += 8 // mt-2
        for (let i = 0; i < btns.length; i++) {
          if (portId === `btn:${btns[i].id}`) {
            return { x: node.position.x + VF_CARD_NODE_WIDTH, y: y + 15 }
          }
          y += 30
          if (i < btns.length - 1) y += 6
        }
      }
      y += 10 + 1 // 10px bottom pad + 1px divider
    }
    y += 8 // bottom margin (mb-2 on inner cards container)
    if (d.bottomMessage) {
      if (portId === "default") {
        return { x: node.position.x + VF_CARD_NODE_WIDTH, y: y + 21 }
      }
      y += 42 + 8 // h-[42px] + mb-2
    }
    if (d.noMatchEnabled) {
      if (portId === "no_match") {
        return { x: node.position.x + VF_CARD_NODE_WIDTH, y: y + VF_PORT_ROW_H / 2 }
      }
      y += VF_PORT_ROW_H
    }
    if (d.noReplyEnabled) {
      if (portId === "no_reply") {
        return { x: node.position.x + VF_CARD_NODE_WIDTH, y: y + VF_PORT_ROW_H / 2 }
      }
      y += VF_PORT_ROW_H
    }
    return { x: node.position.x + VF_CARD_NODE_WIDTH, y: node.position.y + 20 }
  }

  const ports = getNodeOutputPorts(node)
  if (ports.length === 0) {
    return { x: node.position.x + VF_NODE_WIDTH, y: node.position.y + 20 }
  }
  if (isSingleDefaultPort(node)) {
    return { x: node.position.x + VF_NODE_WIDTH, y: node.position.y + 20 }
  }
  const idx = Math.max(
    0,
    ports.findIndex((p) => p.id === portId)
  )
  return {
    x: node.position.x + VF_NODE_WIDTH,
    y: node.position.y + VF_NODE_HEADER_H + VF_NODE_BODY_H + idx * VF_PORT_ROW_H + VF_PORT_ROW_H / 2,
  }
}

const NODE_ICONS: Record<VfNodeType, React.ComponentType<{ className?: string }>> = {
  start: Flag,
  message: MessageSquare,
  cards: CreditCard,
  carousel: GalleryHorizontalEnd,
  buttons: MousePointerClick,
  listen: Ear,
  playbook: BookOpen,
  crew: Users,
  api: Globe,
  function: Code2,
  integration: Plug,
  mcp: Cpu,
  add_to_cart: ShoppingCart,
  set: Sliders,
  condition: GitBranch,
  operator: Bot,
  code: FileCode2,
  workflow: Workflow,
  handoff: Headset,
  end: LogOut,
}

function getPreviewText(node: VfNode): string {
  const d = node.data ?? {}
  switch (node.type) {
    case "message":
      return d.messageMode === "prompt"
        ? d.promptText?.trim() || "Add prompt"
        : d.text?.trim() || "Add message"
    case "cards":
      return d.cards?.[0]?.title?.trim() || "Untitled card"
    case "carousel":
      return `${d.cards?.length ?? 1} card(s)`
    case "buttons":
      return d.buttons?.length ? `${d.buttons.length} button(s)` : "Listening for a trigger..."
    case "listen":
      return `Save reply to: {${d.saveVariable || "last_utterance"}}`
    case "api":
      return d.apiUrl?.trim() ? `${d.apiMethod || "GET"} ${d.apiUrl}` : "Select API tool"
    case "function":
      return d.functionName?.trim() || "Select function tool"
    case "integration":
      return d.integrationProvider || "Select integration tool"
    case "mcp":
      return d.mcpToolName?.trim() || "Select MCP tool"
    case "add_to_cart":
      return d.cartProductQuery?.trim()
        ? `Add ${d.cartProductQuery} to cart`
        : "Configure Shopify product"
    case "set":
      return d.assignments?.length ? `${d.assignments.length} variable(s)` : "Set variable"
    case "condition":
      return d.paths?.length ? `${d.paths.length} conditional path(s)` : "Add conditional path"
    case "operator":
      return d.operatorPrompt?.trim() || "Enter prompt"
    case "code":
      return d.code?.trim() ? "JavaScript configured" : "Add JavaScript"
    case "workflow":
      return d.targetWorkflowId ? "Linked workflow" : "Select workflow"
    case "handoff":
      return d.handoffProvider || "Select live agent integration"
    case "end":
      return d.endMessageEnabled && d.endMessage ? d.endMessage : "End conversation"
    case "playbook":
      return d.playbookId ? "Playbook linked" : "Select playbook"
    case "crew":
      return d.agentId ? "Crew linked" : "Configure crew"
    default:
      return node.label
  }
}

interface VfCanvasNodeProps {
  node: VfNode
  isSelected: boolean
  selectedSubStep?: "listen" | "topMessage" | "bottomMessage" | null
  isMergeTarget?: boolean
  mergeZone?: "top" | "bottom" | null
  playbooks?: VfPlaybook[]
  onOpenPlaybookModal?: (playbookId?: string, nodeId?: string) => void
  onMouseDownNode: (e: React.MouseEvent, nodeId: string) => void
  onSelectNode: (
    nodeId: string,
    subStep?: "listen" | "topMessage" | "bottomMessage" | null
  ) => void
  onStartConnect: (e: React.MouseEvent, nodeId: string, portId: string) => void
  onCompleteConnect: (nodeId: string) => void
}

export default function VfCanvasNode({
  node,
  isSelected,
  selectedSubStep,
  isMergeTarget,
  mergeZone,
  playbooks = [],
  onOpenPlaybookModal,
  onMouseDownNode,
  onSelectNode,
  onStartConnect,
  onCompleteConnect,
}: VfCanvasNodeProps) {
  if (node.type === "start") {
    return (
      <div
        style={{
          left: node.position.x,
          top: node.position.y,
          width: VF_START_WIDTH,
          height: VF_START_HEIGHT,
        }}
        onMouseDown={(e) => onMouseDownNode(e, node.id)}
        onClick={(e) => {
          e.stopPropagation()
          onSelectNode(node.id)
        }}
        className={`absolute flex items-center justify-between rounded-full bg-[#1B6B46] px-4 text-white shadow-md cursor-grab active:cursor-grabbing select-none transition-shadow ${
          isSelected ? "ring-2 ring-blue-500 ring-offset-2 ring-offset-[#F4F4F5]" : "hover:shadow-lg"
        }`}
      >
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Flag className="h-3.5 w-3.5" />
          <span>Start</span>
        </div>

        {/* Output handle */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.stopPropagation()
            onStartConnect(e, node.id, "default")
          }}
          title="Drag to connect"
          className="absolute -right-2 top-1/2 -translate-y-1/2 h-4 w-4 rounded-full bg-white border-2 border-[#1B6B46] hover:scale-125 transition-transform cursor-crosshair"
        />
      </div>
    )
  }

  const Icon = NODE_ICONS[node.type] ?? MessageSquare
  const ports = getNodeOutputPorts(node)
  const singleDefault = isSingleDefaultPort(node)
  const preview = getPreviewText(node)

  // Dedicated Voiceflow-style Playbook pill card
  if (node.type === "playbook") {
    const linkedPb = playbooks.find((p) => p.id === node.data?.playbookId)
    return (
      <div
        style={{ left: node.position.x, top: node.position.y, width: 224 }}
        onMouseDown={(e) => onMouseDownNode(e, node.id)}
        onMouseUp={() => {
          onCompleteConnect(node.id)
        }}
        onClick={(e) => {
          e.stopPropagation()
          onSelectNode(node.id, null)
        }}
        className={`absolute rounded-xl bg-white border shadow-sm select-none cursor-grab active:cursor-grabbing transition-shadow ${
          isSelected
            ? "border-blue-500 ring-2 ring-blue-500/20 shadow-md"
            : "border-zinc-200 hover:border-zinc-300 hover:shadow-md"
        }`}
      >
        <button
          type="button"
          onMouseUp={() => {
            onCompleteConnect(node.id)
          }}
          className="absolute -left-2 top-[16px] h-4 w-4 rounded-full bg-white border-2 border-zinc-400 hover:border-blue-500"
        />
        <div className="flex items-center justify-between px-3 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
            <span className="truncate text-xs font-medium text-zinc-800">
              {linkedPb ? linkedPb.name : "Select playbook"}
            </span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onOpenPlaybookModal?.(linkedPb?.id, node.id)
            }}
            title={linkedPb ? "Edit playbook" : "Create new playbook"}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
        {singleDefault ? (
          <button
            type="button"
            onMouseDown={(e) => {
              e.stopPropagation()
              onStartConnect(e, node.id, "default")
            }}
            className="absolute -right-2 top-[16px] h-4 w-4 rounded-full bg-white border-2 border-zinc-400 hover:border-blue-500 cursor-crosshair"
          />
        ) : (
          <div className="border-t border-zinc-100">
            {ports.map((port) => (
              <div
                key={port.id}
                style={{ height: VF_PORT_ROW_H }}
                className="relative flex items-center justify-between px-3 text-[11px] text-zinc-600 border-b last:border-b-0 border-zinc-50"
              >
                <span className="truncate">{port.label}</span>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.stopPropagation()
                    onStartConnect(e, node.id, port.id)
                  }}
                  className="absolute -right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-white border-2 border-zinc-400 hover:border-blue-500 cursor-crosshair"
                />
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  // Dedicated Voiceflow-style Crew container card
  if (node.type === "crew") {
    const rootPb = playbooks.find((p) => p.id === node.data?.crewRootPlaybookId)
    const subPbs = (node.data?.crewSubPlaybookIds ?? [])
      .map((id) => playbooks.find((p) => p.id === id))
      .filter(Boolean) as VfPlaybook[]
    return (
      <div
        style={{ left: node.position.x, top: node.position.y, width: 256 }}
        onMouseDown={(e) => onMouseDownNode(e, node.id)}
        onMouseUp={() => {
          onCompleteConnect(node.id)
        }}
        onClick={(e) => {
          e.stopPropagation()
          onSelectNode(node.id, null)
        }}
        className={`absolute rounded-xl bg-white border shadow-sm select-none cursor-grab active:cursor-grabbing transition-shadow ${
          isSelected
            ? "border-blue-500 ring-2 ring-blue-500/20 shadow-md"
            : "border-zinc-200 hover:border-zinc-300 hover:shadow-md"
        }`}
      >
        <button
          type="button"
          onMouseUp={() => {
            onCompleteConnect(node.id)
          }}
          className="absolute -left-2 top-[16px] h-4 w-4 rounded-full bg-white border-2 border-zinc-400 hover:border-blue-500"
        />
        {/* Crew Top Header Bar */}
        <div className="flex items-center justify-between rounded-t-xl bg-zinc-100 px-3 py-2 border-b border-zinc-200">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
            <Users className="h-3.5 w-3.5 text-zinc-500" />
            <span>{node.label || "Crew"}</span>
          </div>
          {singleDefault && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.stopPropagation()
                onStartConnect(e, node.id, "default")
              }}
              className="absolute -right-2 top-[16px] h-4 w-4 rounded-full bg-white border-2 border-zinc-400 hover:border-blue-500 cursor-crosshair"
            />
          )}
        </div>
        {/* Crew Body */}
        {!rootPb ? (
          <div className="p-4 text-center space-y-1.5">
            <div className="mx-auto flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600">
              <Cpu className="h-4 w-4" />
            </div>
            <div className="text-xs font-semibold text-zinc-900">Build your crew</div>
            <p className="text-[11px] leading-snug text-zinc-500">
              Crews let multiple playbooks collaborate under one framework to complete tasks.
            </p>
          </div>
        ) : (
          <div className="p-3 space-y-2">
            <div className="rounded-lg border border-blue-200 bg-blue-50/50 px-2.5 py-1.5 text-xs">
              <div className="text-[10px] font-semibold uppercase text-blue-600">Root Playbook</div>
              <div className="font-medium text-zinc-900 truncate">{rootPb.name}</div>
            </div>
            {subPbs.length > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase text-zinc-400">
                  Sub-playbooks ({subPbs.length})
                </div>
                {subPbs.map((sp) => (
                  <div
                    key={sp.id}
                    className="rounded border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] text-zinc-700 truncate"
                  >
                    {sp.name}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {!singleDefault && ports.length > 0 && (
          <div className="border-t border-zinc-100">
            {ports.map((port) => (
              <div
                key={port.id}
                style={{ height: VF_PORT_ROW_H }}
                className="relative flex items-center justify-between px-3 text-[11px] text-zinc-600 border-b last:border-b-0 border-zinc-50"
              >
                <span className="truncate">{port.label}</span>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.stopPropagation()
                    onStartConnect(e, node.id, port.id)
                  }}
                  className="absolute -right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-white border-2 border-zinc-400 hover:border-blue-500 cursor-crosshair"
                />
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  // Dedicated Voiceflow-style Cards / Carousel block (Screenshot 3)
  if (node.type === "cards" || node.type === "carousel") {
    const d = node.data ?? {}
    const cardsList =
      node.type === "cards"
        ? [
            d.cards?.[0] ?? {
              id: "card_1",
              title: "Untitled card",
              description: "",
              imageUrl: "",
              imageSourceType: "upload" as const,
              buttons: [],
            },
          ]
        : d.cards ?? []
    const hasButtonOrExtraPorts = !(ports.length === 1 && ports[0].id === "default")

    return (
      <div
        style={{ left: node.position.x, top: node.position.y, width: VF_CARD_NODE_WIDTH }}
        onMouseDown={(e) => onMouseDownNode(e, node.id)}
        onMouseUp={() => {
          onCompleteConnect(node.id)
        }}
        onClick={(e) => {
          e.stopPropagation()
          onSelectNode(node.id, null)
        }}
        className={`absolute rounded-xl bg-[#F4F5F7] border shadow-sm select-none cursor-grab active:cursor-grabbing transition-shadow ${
          isSelected
            ? "border-blue-500 ring-2 ring-blue-500/20 shadow-md"
            : "border-zinc-200 hover:border-zinc-300 hover:shadow-md"
        }`}
      >
        {/* Left input port */}
        <button
          type="button"
          onMouseUp={() => {
            onCompleteConnect(node.id)
          }}
          title="Connect here"
          className="absolute -left-2 top-[12px] h-4 w-4 rounded-full bg-white border-2 border-zinc-400 hover:border-blue-500 hover:scale-110 transition-transform"
        />

        {/* Block Header */}
        <div
          style={{ height: VF_NODE_HEADER_H }}
          className="relative flex items-center justify-between px-3 text-xs font-semibold text-zinc-700"
        >
          <span className="truncate">
            {node.label || (node.type === "carousel" ? "Carousel" : "Card")}
          </span>
          {!hasButtonOrExtraPorts && !d.bottomMessage && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.stopPropagation()
                onStartConnect(e, node.id, "default")
              }}
              title="Drag to connect"
              className="absolute -right-2 top-[10px] h-4 w-4 rounded-full bg-white border-2 border-zinc-400 hover:border-blue-500 hover:scale-125 transition-transform cursor-crosshair"
            />
          )}
        </div>

        {/* Top Drop-Zone Preview when dragging Message onto top half */}
        {isMergeTarget && mergeZone === "top" && !d.topMessage && (
          <div className="mx-2 mb-1.5 flex items-center justify-center rounded-lg border-2 border-dashed border-blue-400 bg-blue-50/70 py-2">
            <div className="flex items-center gap-1.5 rounded-full bg-zinc-800 px-3 py-0.5 text-[11px] font-semibold text-white shadow">
              <MessageSquare className="h-3 w-3" />
              <span>Message</span>
            </div>
          </div>
        )}

        {/* Merged Top Message (Screenshot 1 & 2) */}
        {d.topMessage && (
          <div
            onClick={(e) => {
              e.stopPropagation()
              onSelectNode(node.id, "topMessage")
            }}
            className={`mx-2 mb-1.5 h-[42px] rounded-lg border bg-white px-2.5 flex items-center justify-between gap-2 cursor-pointer transition ${
              isSelected && selectedSubStep === "topMessage"
                ? "border-blue-500 ring-1 ring-blue-500"
                : "border-zinc-200 hover:border-zinc-300"
            }`}
          >
            <span
              className={`truncate text-xs ${
                (d.topMessage.messageMode === "prompt"
                  ? d.topMessage.promptText
                  : d.topMessage.text)?.trim()
                  ? "text-zinc-800"
                  : "text-zinc-400"
              }`}
            >
              {(d.topMessage.messageMode === "prompt"
                ? d.topMessage.promptText?.trim()
                : d.topMessage.text?.trim()) || "Enter message"}
            </span>
          </div>
        )}

        {/* Inner White Cards Container */}
        <div className="mx-2 mb-2 rounded-xl border border-zinc-200/90 bg-white divide-y divide-zinc-100">
          {cardsList.map((card, cIdx) => (
            <div key={card.id || cIdx} className="p-[10px]">
              {/* Thumbnail + Title + Description */}
              <div className="flex items-center gap-2.5 h-[40px]">
                <div className="h-10 w-10 shrink-0 rounded-lg border border-zinc-200 bg-zinc-50 overflow-hidden flex items-center justify-center">
                  {card.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={card.imageUrl}
                      alt={card.title || "Card"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="h-4 w-4 text-zinc-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-zinc-900 truncate leading-tight">
                    {card.title?.trim() || "Untitled card"}
                  </div>
                  <div className="text-[11px] text-zinc-500 truncate mt-0.5 leading-tight">
                    {stripRichText(card.description) || "Add description"}
                  </div>
                </div>
              </div>

              {/* Card Buttons */}
              {(card.buttons ?? []).length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {(card.buttons ?? []).map((btn) => {
                    const openUrl = getButtonOpenUrl(btn)
                    return (
                      <div key={btn.id} className="relative h-[30px] flex items-center">
                        <div className="w-full h-full rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-800 flex items-center justify-center truncate shadow-2xs">
                          <span className="truncate">{btn.label || "Button"}</span>
                        </div>
                        {/* Port Handle aligned with node right edge */}
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.stopPropagation()
                            onStartConnect(e, node.id, `btn:${btn.id}`)
                          }}
                          title={`Connect from ${btn.label || "Button"}`}
                          className="absolute -right-[26px] top-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-white border-2 border-zinc-400 hover:border-blue-500 hover:scale-125 transition-transform cursor-crosshair z-10"
                        />
                        {/* Attached Open URL badge (Screenshot 3) */}
                        {openUrl && (
                          <div className="pointer-events-none absolute left-[calc(100%+26px)] top-1/2 -translate-y-1/2 flex items-center">
                            <div className="h-px w-4 bg-zinc-300" />
                            <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] text-zinc-600 shadow-xs max-w-[175px]">
                              <Link2 className="h-3 w-3 text-zinc-400 shrink-0" />
                              <span className="truncate">{openUrl}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Merged Bottom Message (Screenshot 1 & 2) */}
        {d.bottomMessage && (
          <div
            onClick={(e) => {
              e.stopPropagation()
              onSelectNode(node.id, "bottomMessage")
            }}
            className={`relative mx-2 mb-2 h-[42px] rounded-lg border bg-white px-2.5 flex items-center justify-between gap-2 cursor-pointer transition ${
              isSelected && selectedSubStep === "bottomMessage"
                ? "border-blue-500 ring-1 ring-blue-500"
                : "border-zinc-200 hover:border-zinc-300"
            }`}
          >
            <span
              className={`truncate text-xs ${
                (d.bottomMessage.messageMode === "prompt"
                  ? d.bottomMessage.promptText
                  : d.bottomMessage.text)?.trim()
                  ? "text-zinc-800"
                  : "text-zinc-400"
              }`}
            >
              {(d.bottomMessage.messageMode === "prompt"
                ? d.bottomMessage.promptText?.trim()
                : d.bottomMessage.text?.trim()) || "Enter message"}
            </span>
            <button
              type="button"
              onMouseDown={(e) => {
                e.stopPropagation()
                onStartConnect(e, node.id, "default")
              }}
              title="Drag to connect"
              className="absolute -right-[16px] top-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-white border-2 border-zinc-400 hover:border-blue-500 hover:scale-125 transition-transform cursor-crosshair z-10"
            />
          </div>
        )}

        {/* Bottom Drop-Zone Preview when dragging Message onto bottom half */}
        {isMergeTarget && mergeZone === "bottom" && !d.bottomMessage && (
          <div className="mx-2 mb-2 flex items-center justify-center rounded-lg border-2 border-dashed border-blue-400 bg-blue-50/70 py-2">
            <div className="flex items-center gap-1.5 rounded-full bg-zinc-800 px-3 py-0.5 text-[11px] font-semibold text-white shadow">
              <MessageSquare className="h-3 w-3" />
              <span>Message</span>
            </div>
          </div>
        )}

        {/* Optional No match / No reply rows */}
        {(d.noMatchEnabled || d.noReplyEnabled) && (
          <div className="border-t border-zinc-200/80 bg-white/70 rounded-b-xl">
            {d.noMatchEnabled && (
              <div
                style={{ height: VF_PORT_ROW_H }}
                className="relative flex items-center justify-between px-3 text-[11px] text-amber-600 font-medium border-b last:border-b-0 border-zinc-100"
              >
                <span>No match</span>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.stopPropagation()
                    onStartConnect(e, node.id, "no_match")
                  }}
                  className="absolute -right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-white border-2 border-zinc-400 hover:border-blue-500 cursor-crosshair"
                />
              </div>
            )}
            {d.noReplyEnabled && (
              <div
                style={{ height: VF_PORT_ROW_H }}
                className="relative flex items-center justify-between px-3 text-[11px] text-amber-600 font-medium"
              >
                <span>No reply</span>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.stopPropagation()
                    onStartConnect(e, node.id, "no_reply")
                  }}
                  className="absolute -right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-white border-2 border-zinc-400 hover:border-blue-500 cursor-crosshair"
                />
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      style={{
        left: node.position.x,
        top: node.position.y,
        width: VF_NODE_WIDTH,
      }}
      onMouseDown={(e) => onMouseDownNode(e, node.id)}
      onMouseUp={() => {
        onCompleteConnect(node.id)
      }}
      onClick={(e) => {
        e.stopPropagation()
        onSelectNode(node.id, null)
      }}
      className={`absolute rounded-xl bg-white border shadow-sm select-none cursor-grab active:cursor-grabbing transition-shadow ${
        isSelected && !selectedSubStep
          ? "border-blue-500 ring-2 ring-blue-500/20 shadow-md"
          : isSelected
          ? "border-blue-400 shadow-md"
          : isMergeTarget
          ? "border-blue-400 ring-2 ring-blue-400/20 shadow-md"
          : "border-zinc-200 hover:border-zinc-300 hover:shadow-md"
      }`}
    >
      {/* Left input port */}
      <button
        type="button"
        onMouseUp={() => {
          onCompleteConnect(node.id)
        }}
        title="Connect here"
        className="absolute -left-2 top-[12px] h-4 w-4 rounded-full bg-white border-2 border-zinc-400 hover:border-blue-500 hover:scale-110 transition-transform"
      />

      {/* Header */}
      <div
        style={{ height: VF_NODE_HEADER_H }}
        className="flex items-center justify-between px-3 border-b border-zinc-100"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Icon className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
          <span className="truncate text-xs font-semibold text-zinc-800">{node.label}</span>
        </div>

        {/* Single default output port */}
        {singleDefault && (
          <button
            type="button"
            onMouseDown={(e) => {
              e.stopPropagation()
              onStartConnect(e, node.id, "default")
            }}
            title="Drag to connect"
            className="absolute -right-2 top-[12px] h-4 w-4 rounded-full bg-white border-2 border-zinc-400 hover:border-blue-500 hover:scale-125 transition-transform cursor-crosshair"
          />
        )}
      </div>

      {/* Body preview */}
      <div
        style={{ height: VF_NODE_BODY_H }}
        className="flex items-center px-3 text-xs text-zinc-500 truncate"
      >
        <span className="truncate">{preview}</span>
      </div>

      {/* Merged Listen Sub-Step inside Message Block */}
      {node.type === "message" && node.data?.attachedListen && (
        <div
          style={{ minHeight: VF_ATTACHED_LISTEN_H }}
          onClick={(e) => {
            e.stopPropagation()
            onSelectNode(node.id, "listen")
          }}
          className={`relative flex items-center gap-2.5 border-t px-3 py-2 rounded-b-xl cursor-pointer transition ${
            isSelected && selectedSubStep === "listen"
              ? "border-blue-500 bg-blue-50/40 ring-2 ring-inset ring-blue-500"
              : "border-zinc-100 bg-zinc-50/60 hover:bg-zinc-100/70"
          }`}
        >
          <Ear className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
          <div className="min-w-0 flex-1 text-[11px] leading-snug text-zinc-700">
            <div className="text-zinc-500">Listen and save reply to:</div>
            <span className="inline-block mt-0.5 rounded bg-zinc-200/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-800">
              {`{${node.data.attachedListen.saveVariable || "last_utterance"}}`}
            </span>
          </div>
          <button
            type="button"
            onMouseDown={(e) => {
              e.stopPropagation()
              onStartConnect(e, node.id, "default")
            }}
            title="Drag to connect"
            className="absolute -right-2 top-1/2 -translate-y-1/2 h-4 w-4 rounded-full bg-white border-2 border-zinc-400 hover:border-blue-500 hover:scale-125 transition-transform cursor-crosshair"
          />
        </div>
      )}

      {/* Drop-zone preview when dragging Listen onto Message block */}
      {node.type === "message" && isMergeTarget && !node.data?.attachedListen && (
        <div className="flex items-center justify-center rounded-b-xl border-t border-zinc-200 bg-zinc-200/90 py-2.5 px-3">
          <div className="flex items-center gap-1.5 rounded-full bg-zinc-800 px-3 py-1 text-[11px] font-semibold text-white shadow">
            <Ear className="h-3 w-3" />
            <span>Listen</span>
          </div>
        </div>
      )}

      {/* Multi-port rows (for other multi-port nodes or Message+Listen No-reply) */}
      {!singleDefault &&
        !(node.type === "message" && node.data?.attachedListen && !node.data.attachedListen.noReplyEnabled) &&
        ports.length > 0 && (
          <div className="border-t border-zinc-100">
            {ports
              .filter((p) => !(node.type === "message" && node.data?.attachedListen && p.id === "default"))
              .map((port) => (
                <div
                  key={port.id}
                  style={{ height: VF_PORT_ROW_H }}
                  className="relative flex items-center justify-between px-3 text-[11px] text-zinc-600 border-b last:border-b-0 border-zinc-50"
                >
                  <span
                    className={`truncate font-medium ${
                      port.kind === "failure"
                        ? "text-red-500"
                        : port.kind === "else" || port.kind === "no_match" || port.kind === "no_reply"
                        ? "text-amber-600"
                        : "text-zinc-700"
                    }`}
                  >
                    {port.label}
                  </span>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.stopPropagation()
                      onStartConnect(e, node.id, port.id)
                    }}
                    title={`Connect from ${port.label}`}
                    className="absolute -right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-white border-2 border-zinc-400 hover:border-blue-500 hover:scale-125 transition-transform cursor-crosshair"
                  />
                </div>
              ))}
          </div>
        )}
    </div>
  )
}
