"use client"

import React, { useState } from "react"
import {
  ChevronRight,
  Zap,
  Bot,
  MessageCircle,
  Wrench,
  GitFork,
  ArrowRightCircle,
  Sliders,
  Plug,
  Cpu,
  Globe,
  Code2,
  FileCode2,
  Workflow,
  Headset,
  LogOut,
  BookOpen,
  Users,
  MessageSquare,
  CreditCard,
  GalleryHorizontalEnd,
  MousePointerClick,
  Ear,
  GitBranch,
  ShoppingCart,
} from "lucide-react"
import type { VfNode, VfNodeType } from "@/types/voiceflow"

type MenuCategory = "actions" | "agentic" | "scripted" | "tools" | "logic"

interface SubMenuItem {
  label: string
  icon: React.ComponentType<{ className?: string }>
  nodeType?: VfNodeType
  isGoToBlock?: boolean
}

const CATEGORY_ITEMS: {
  id: MenuCategory
  label: string
  icon: React.ComponentType<{ className?: string }>
  items: SubMenuItem[]
}[] = [
  {
    id: "actions",
    label: "Actions",
    icon: Zap,
    items: [
      { label: "Go to block", icon: ArrowRightCircle, isGoToBlock: true },
      { label: "Set variable", icon: Sliders, nodeType: "set" },
      { label: "Integration", icon: Plug, nodeType: "integration" },
      { label: "MCP", icon: Cpu, nodeType: "mcp" },
      { label: "Add to Cart", icon: ShoppingCart, nodeType: "add_to_cart" },
      { label: "API", icon: Globe, nodeType: "api" },
      { label: "Function", icon: Code2, nodeType: "function" },
      { label: "Code", icon: FileCode2, nodeType: "code" },
      { label: "Workflow", icon: Workflow, nodeType: "workflow" },
      { label: "Handoff", icon: Headset, nodeType: "handoff" },
      { label: "End", icon: LogOut, nodeType: "end" },
    ],
  },
  {
    id: "agentic",
    label: "Agentic",
    icon: Bot,
    items: [
      { label: "Playbook", icon: BookOpen, nodeType: "playbook" },
      { label: "Crew", icon: Users, nodeType: "crew" },
    ],
  },
  {
    id: "scripted",
    label: "Scripted",
    icon: MessageCircle,
    items: [
      { label: "Message", icon: MessageSquare, nodeType: "message" },
      { label: "Cards", icon: CreditCard, nodeType: "cards" },
      { label: "Carousel", icon: GalleryHorizontalEnd, nodeType: "carousel" },
      { label: "Buttons", icon: MousePointerClick, nodeType: "buttons" },
      { label: "Listen", icon: Ear, nodeType: "listen" },
    ],
  },
  {
    id: "tools",
    label: "Tools",
    icon: Wrench,
    items: [
      { label: "API", icon: Globe, nodeType: "api" },
      { label: "Function", icon: Code2, nodeType: "function" },
      { label: "Integration", icon: Plug, nodeType: "integration" },
      { label: "MCP", icon: Cpu, nodeType: "mcp" },
      { label: "Add to Cart", icon: ShoppingCart, nodeType: "add_to_cart" },
    ],
  },
  {
    id: "logic",
    label: "Logic",
    icon: GitFork,
    items: [
      { label: "Set", icon: Sliders, nodeType: "set" },
      { label: "Condition", icon: GitBranch, nodeType: "condition" },
      { label: "Operator", icon: Bot, nodeType: "operator" },
      { label: "Code", icon: FileCode2, nodeType: "code" },
      { label: "Workflow", icon: Workflow, nodeType: "workflow" },
      { label: "Handoff", icon: Headset, nodeType: "handoff" },
      { label: "End", icon: LogOut, nodeType: "end" },
    ],
  },
]

interface VfConnectorMenuProps {
  position: { x: number; y: number }
  existingNodes: VfNode[]
  sourceNodeId: string
  onSelectNewNode: (type: VfNodeType) => void
  onSelectExistingNode: (targetNodeId: string) => void
  onClose: () => void
}

export default function VfConnectorMenu({
  position,
  existingNodes,
  sourceNodeId,
  onSelectNewNode,
  onSelectExistingNode,
  onClose,
}: VfConnectorMenuProps) {
  const [activeCategory, setActiveCategory] = useState<MenuCategory>("actions")
  const [showGoToList, setShowGoToList] = useState(false)

  const activeCatObj = CATEGORY_ITEMS.find((c) => c.id === activeCategory)!
  const targetCandidates = existingNodes.filter(
    (n) => n.id !== sourceNodeId && n.type !== "start"
  )

  return (
    <div
      style={{ left: position.x, top: position.y }}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="absolute z-40 flex items-start gap-1.5 select-none"
    >
      {/* Left Primary Category Menu */}
      <div className="w-40 rounded-xl border border-zinc-200 bg-white py-1.5 shadow-xl">
        {CATEGORY_ITEMS.map((cat) => {
          const Icon = cat.icon
          const active = activeCategory === cat.id
          return (
            <button
              key={cat.id}
              type="button"
              onMouseEnter={() => {
                setActiveCategory(cat.id)
                setShowGoToList(false)
              }}
              onClick={() => {
                setActiveCategory(cat.id)
                setShowGoToList(false)
              }}
              className={`flex w-full items-center justify-between px-3 py-2 text-xs font-medium transition ${
                active
                  ? "bg-zinc-100 text-zinc-950"
                  : "text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950"
              }`}
            >
              <span className="flex items-center gap-2">
                <Icon className="h-3.5 w-3.5 text-zinc-500" />
                <span>{cat.label}</span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
            </button>
          )
        })}
      </div>

      {/* Right Submenu */}
      <div className="w-44 rounded-xl border border-zinc-200 bg-white py-1.5 shadow-xl max-h-80 overflow-y-auto">
        {showGoToList ? (
          <>
            <button
              type="button"
              onClick={() => setShowGoToList(false)}
              className="w-full px-3 py-1.5 text-left text-[11px] font-semibold text-blue-600 hover:bg-zinc-50 border-b border-zinc-100"
            >
              ← Back to Actions
            </button>
            {targetCandidates.length === 0 ? (
              <div className="px-3 py-2 text-xs text-zinc-400">
                No other blocks on canvas
              </div>
            ) : (
              targetCandidates.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    onSelectExistingNode(n.id)
                    onClose()
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-zinc-700 hover:bg-zinc-100"
                >
                  <ArrowRightCircle className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                  <span className="truncate">{n.label}</span>
                </button>
              ))
            )}
          </>
        ) : (
          activeCatObj.items.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  if (item.isGoToBlock) {
                    setShowGoToList(true)
                  } else if (item.nodeType) {
                    onSelectNewNode(item.nodeType)
                    onClose()
                  }
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 transition"
              >
                <Icon className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
