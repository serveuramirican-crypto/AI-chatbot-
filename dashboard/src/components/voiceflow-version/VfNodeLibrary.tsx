"use client"

import React, { useState } from "react"
import {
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
  ChevronDown,
  ShoppingCart,
} from "lucide-react"
import type { VfNodeType } from "@/types/voiceflow"

export interface VfLibraryItem {
  type: VfNodeType
  label: string
  icon: React.ComponentType<{ className?: string }>
  description: string
}

const SCRIPTED_ITEMS: VfLibraryItem[] = [
  { type: "message", label: "Message", icon: MessageSquare, description: "Send a message or AI prompt" },
  { type: "cards", label: "Cards", icon: CreditCard, description: "Display a rich card with buttons" },
  { type: "carousel", label: "Carousel", icon: GalleryHorizontalEnd, description: "Horizontal scrollable cards" },
  { type: "buttons", label: "Buttons", icon: MousePointerClick, description: "Offer clickable choices" },
  { type: "listen", label: "Listen", icon: Ear, description: "Capture user reply into a variable" },
]

const AGENTIC_ITEMS: VfLibraryItem[] = [
  { type: "playbook", label: "Playbook", icon: BookOpen, description: "Run a structured AI playbook" },
  { type: "crew", label: "Crew", icon: Users, description: "Multi-agent collaboration step" },
]

const TOOLS_ITEMS: VfLibraryItem[] = [
  { type: "api", label: "API", icon: Globe, description: "Make an HTTP API request" },
  { type: "function", label: "Function", icon: Code2, description: "Execute a reusable function" },
  { type: "integration", label: "Integration", icon: Plug, description: "Connect external CRM/store tools" },
  { type: "mcp", label: "MCP", icon: Cpu, description: "Call an MCP server tool" },
  { type: "add_to_cart", label: "Add to Cart", icon: ShoppingCart, description: "Confirm & add Shopify product to cart" },
]

const LOGIC_ITEMS: VfLibraryItem[] = [
  { type: "set", label: "Set", icon: Sliders, description: "Set variables & transcript properties" },
  { type: "condition", label: "Condition", icon: GitBranch, description: "Branch on variable rules" },
  { type: "operator", label: "Operator", icon: Bot, description: "AI operator with tools & exits" },
  { type: "code", label: "Code", icon: FileCode2, description: "Run custom JavaScript paths" },
  { type: "workflow", label: "Workflow", icon: Workflow, description: "Invoke another workflow" },
  { type: "handoff", label: "Handoff", icon: Headset, description: "Transfer to a live human agent" },
  { type: "end", label: "End", icon: LogOut, description: "End the conversation" },
]

interface VfNodeLibraryProps {
  onAddNode?: (type: VfNodeType) => void
}

export default function VfNodeLibrary({ onAddNode }: VfNodeLibraryProps) {
  const [topMode, setTopMode] = useState<"scripted" | "agentic">("scripted")
  const [dropdownOpen, setDropdownOpen] = useState(false)

  const topItems = topMode === "scripted" ? SCRIPTED_ITEMS : AGENTIC_ITEMS

  const handleDragStart = (e: React.DragEvent, type: VfNodeType) => {
    e.dataTransfer.setData("application/vf-node-type", type)
    e.dataTransfer.effectAllowed = "copy"
  }

  const renderItem = (item: VfLibraryItem) => {
    const Icon = item.icon
    return (
      <div
        key={item.type}
        draggable
        onDragStart={(e) => handleDragStart(e, item.type)}
        onDoubleClick={() => onAddNode?.(item.type)}
        title={`${item.description} (Drag onto canvas or double-click)`}
        className="flex cursor-grab active:cursor-grabbing items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 transition"
      >
        <Icon className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
        <span className="truncate">{item.label}</span>
      </div>
    )
  }

  return (
    <div className="w-36 rounded-xl bg-white/95 backdrop-blur-md border border-zinc-200/90 shadow-lg p-1.5 select-none">
      {/* Top Category Switcher: Scripted v / Agentic v */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setDropdownOpen((o) => !o)}
          className="flex w-full items-center justify-between rounded-md px-2 py-1 text-[11px] font-semibold text-zinc-600 hover:bg-zinc-100 transition"
        >
          <span>{topMode === "scripted" ? "Scripted" : "Agentic"}</span>
          <ChevronDown className="h-3 w-3 text-zinc-400" />
        </button>
        {dropdownOpen && (
          <div className="absolute left-0 top-7 z-30 w-full rounded-lg bg-white border border-zinc-200 py-1 shadow-lg">
            <button
              type="button"
              onClick={() => {
                setTopMode("scripted")
                setDropdownOpen(false)
              }}
              className={`block w-full px-2.5 py-1 text-left text-xs hover:bg-zinc-100 ${
                topMode === "scripted" ? "font-semibold text-blue-600" : "text-zinc-700"
              }`}
            >
              Scripted
            </button>
            <button
              type="button"
              onClick={() => {
                setTopMode("agentic")
                setDropdownOpen(false)
              }}
              className={`block w-full px-2.5 py-1 text-left text-xs hover:bg-zinc-100 ${
                topMode === "agentic" ? "font-semibold text-blue-600" : "text-zinc-700"
              }`}
            >
              Agentic
            </button>
          </div>
        )}
      </div>

      <div className="mt-0.5 space-y-0.5">{topItems.map(renderItem)}</div>

      <div className="my-1.5 border-t border-zinc-100" />
      <div className="px-2 py-0.5 text-[11px] font-semibold text-zinc-400">Tools</div>
      <div className="space-y-0.5">{TOOLS_ITEMS.map(renderItem)}</div>

      <div className="my-1.5 border-t border-zinc-100" />
      <div className="px-2 py-0.5 text-[11px] font-semibold text-zinc-400">Logic</div>
      <div className="space-y-0.5">{LOGIC_ITEMS.map(renderItem)}</div>
    </div>
  )
}
