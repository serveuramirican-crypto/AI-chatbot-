"use client"

import React, { useState } from "react"
import {
  ArrowLeft,
  Bot,
  BookOpen,
  Workflow,
  Wrench,
  Database,
  BarChart3,
  CheckCircle2,
  MessageSquareText,
  FlaskConical,
  LayoutTemplate,
  Smartphone,
  Layers,
  Plug,
  Braces,
  KeyRound,
  Settings,
  Plus,
  Search,
  MoreHorizontal,
  Pencil,
  Copy,
  Trash2,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  ChevronRight,
  Check,
  X,
  GitBranch,
} from "lucide-react"
import Link from "next/link"
import type { VfWorkflowMeta } from "@/types/voiceflow"

export type VfNavSection =
  | "workflows"
  | "agent"
  | "playbooks"
  | "tools"
  | "knowledge_base"
  | "analytics"
  | "evaluations"
  | "transcripts"
  | "tests"
  | "widget"
  | "sms"
  | "environments"
  | "integrations"
  | "variables"
  | "secrets"
  | "settings"

interface VfSidebarProps {
  activeSection: VfNavSection
  onSelectSection: (section: VfNavSection) => void
  workflows: VfWorkflowMeta[]
  activeWorkflowId: string | null
  onSelectWorkflow: (id: string) => void
  onCreateWorkflow: () => void
  onRenameWorkflow: (id: string, name: string) => void
  onDuplicateWorkflow: (id: string) => void
  onDeleteWorkflow: (id: string) => void
  isWorkflowsPanelOpen: boolean
  onToggleWorkflowsPanel: () => void
}

const NAV_GROUPS: {
  label: string
  items: { id: VfNavSection; label: string; icon: React.ComponentType<{ className?: string }>; indent?: boolean }[]
}[] = [
  {
    label: "Build",
    items: [
      { id: "agent", label: "Agent", icon: Bot },
      { id: "playbooks", label: "Playbooks", icon: BookOpen, indent: true },
      { id: "workflows", label: "Workflows", icon: Workflow, indent: true },
      { id: "tools", label: "Tools", icon: Wrench, indent: true },
      { id: "knowledge_base", label: "Knowledge base", icon: Database, indent: true },
    ],
  },
  {
    label: "Measure",
    items: [
      { id: "analytics", label: "Analytics", icon: BarChart3 },
      { id: "evaluations", label: "Evaluations", icon: CheckCircle2 },
      { id: "transcripts", label: "Transcripts", icon: MessageSquareText },
      { id: "tests", label: "Tests", icon: FlaskConical },
    ],
  },
  {
    label: "Deploy",
    items: [
      { id: "widget", label: "Widget", icon: LayoutTemplate },
      { id: "sms", label: "SMS", icon: Smartphone },
    ],
  },
  {
    label: "More",
    items: [
      { id: "environments", label: "Environments", icon: Layers },
      { id: "integrations", label: "Integrations", icon: Plug },
      { id: "variables", label: "Variables", icon: Braces },
      { id: "secrets", label: "Secrets", icon: KeyRound },
      { id: "settings", label: "Settings", icon: Settings },
    ],
  },
]

export default function VfSidebar({
  activeSection,
  onSelectSection,
  workflows,
  activeWorkflowId,
  onSelectWorkflow,
  onCreateWorkflow,
  onRenameWorkflow,
  onDuplicateWorkflow,
  onDeleteWorkflow,
  isWorkflowsPanelOpen,
  onToggleWorkflowsPanel,
}: VfSidebarProps) {
  const [search, setSearch] = useState("")
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState("")
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  const filteredWorkflows = workflows.filter((w) =>
    w.name.toLowerCase().includes(search.trim().toLowerCase())
  )

  const toggleGroup = (label: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [label]: !prev[label] }))
  }

  const startRename = (wf: VfWorkflowMeta) => {
    setRenamingId(wf.id)
    setRenameValue(wf.name)
    setMenuOpenId(null)
  }

  const commitRename = () => {
    if (renamingId && renameValue.trim()) {
      onRenameWorkflow(renamingId, renameValue.trim())
    }
    setRenamingId(null)
  }

  return (
    <div className="flex h-full shrink-0 select-none">
      {/* ── Primary Dark Navigation Column (#1C1E21) ───────────────────────────── */}
      <aside className="flex w-52 flex-col bg-[#1C1E21] text-[#D4D4D8] border-r border-white/10">
        {/* Top Context Header */}
        <div className="px-3 pt-3 pb-2 space-y-2 border-b border-white/10">
          <Link
            href="/overview"
            className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to agent</span>
          </Link>

          <div className="flex items-center justify-between rounded-md bg-white/5 px-2.5 py-1.5 text-xs font-medium text-white">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-blue-600 text-[10px] font-bold text-white">
                Y
              </span>
              <span className="truncate">Your agent</span>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
          </div>

          <div className="flex items-center justify-between rounded-md bg-white/5 px-2.5 py-1.5 text-xs text-zinc-300">
            <div className="flex items-center gap-2">
              <GitBranch className="h-3.5 w-3.5 text-zinc-400" />
              <span>Main</span>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
          </div>
        </div>

        {/* Navigation Groups */}
        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-3">
          {NAV_GROUPS.map((group) => {
            const isCollapsed = !!collapsedGroups[group.label]
            return (
              <div key={group.label}>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.label)}
                  className="flex w-full items-center justify-between px-2 py-1 text-[11px] font-medium uppercase tracking-wider text-zinc-500 hover:text-zinc-300"
                >
                  <span>{group.label}</span>
                  {isCollapsed ? (
                    <ChevronRight className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                </button>
                {!isCollapsed && (
                  <div className="mt-0.5 space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon
                      const active = activeSection === item.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onSelectSection(item.id)}
                          className={`flex w-full items-center gap-2.5 rounded-md py-1.5 text-xs font-medium transition ${
                            item.indent ? "pl-6 pr-2.5" : "px-2.5"
                          } ${
                            active
                              ? "bg-white/10 text-white"
                              : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* Bottom Workspace Toggle */}
        <div className="border-t border-white/10 p-2.5">
          <button
            type="button"
            onClick={onToggleWorkflowsPanel}
            className="flex w-full items-center justify-between rounded-md bg-white/5 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-white/10 transition"
          >
            <span>{isWorkflowsPanelOpen ? "Close panel" : "Open workflows"}</span>
            {isWorkflowsPanelOpen ? (
              <PanelLeftClose className="h-3.5 w-3.5" />
            ) : (
              <PanelLeftOpen className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </aside>

      {/* ── Secondary Workflows Panel (#232529) ──────────────────────────────── */}
      {isWorkflowsPanelOpen && activeSection === "workflows" && (
        <aside className="flex w-56 flex-col bg-[#232529] text-zinc-200 border-r border-white/10">
          <div className="flex items-center justify-between px-3 pt-3 pb-2">
            <span className="text-xs font-semibold text-white">Workflows</span>
            <button
              type="button"
              onClick={onCreateWorkflow}
              title="Create new workflow"
              className="flex h-6 w-6 items-center justify-center rounded hover:bg-white/10 text-zinc-300 hover:text-white transition"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <div className="px-3 pb-2">
            <div className="flex items-center gap-1.5 rounded-md bg-[#1C1E21] border border-white/10 px-2 py-1.5">
              <Search className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search"
                className="w-full bg-transparent text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
            {filteredWorkflows.length === 0 ? (
              <div className="px-2 py-4 text-center text-xs text-zinc-500">
                No workflows found.
              </div>
            ) : (
              filteredWorkflows.map((wf) => {
                const isActive = wf.id === activeWorkflowId
                const isRenaming = renamingId === wf.id
                return (
                  <div
                    key={wf.id}
                    className={`group relative flex items-center justify-between rounded-md px-2 py-1.5 text-xs transition ${
                      isActive
                        ? "bg-white/10 text-white"
                        : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
                    }`}
                  >
                    {isRenaming ? (
                      <div className="flex w-full items-center gap-1">
                        <input
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") commitRename()
                            if (e.key === "Escape") setRenamingId(null)
                          }}
                          autoFocus
                          className="w-full rounded bg-[#1C1E21] px-1.5 py-0.5 text-xs text-white border border-blue-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={commitRename}
                          className="text-emerald-400 hover:text-emerald-300"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingId(null)}
                          className="text-zinc-400 hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onSelectWorkflow(wf.id)}
                          className="flex flex-1 items-center gap-2 min-w-0 text-left"
                        >
                          <Workflow className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                          <span className="truncate">{wf.name}</span>
                          {wf.isPublished && (
                            <span
                              title="Published"
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
                            />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setMenuOpenId(menuOpenId === wf.id ? null : wf.id)
                          }}
                          className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-zinc-400 hover:bg-white/10 hover:text-white transition"
                          title="Workflow actions"
                        >
                          <MoreHorizontal className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}

                    {menuOpenId === wf.id && (
                      <div className="absolute right-2 top-8 z-50 w-36 rounded-lg bg-[#1C1E21] border border-white/10 py-1 shadow-xl">
                        <button
                          type="button"
                          onClick={() => startRename(wf)}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10"
                        >
                          <Pencil className="h-3 w-3" />
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpenId(null)
                            onDuplicateWorkflow(wf.id)
                          }}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10"
                        >
                          <Copy className="h-3 w-3" />
                          Duplicate
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpenId(null)
                            setConfirmDeleteId(wf.id)
                          }}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/10"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </aside>
      )}

      {/* Delete confirmation modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-2xl text-zinc-900">
            <h3 className="text-sm font-semibold">Delete workflow?</h3>
            <p className="mt-1.5 text-xs text-zinc-600">
              This will permanently delete this workflow and its published snapshot. This action cannot be undone.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteWorkflow(confirmDeleteId)
                  setConfirmDeleteId(null)
                }}
                className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
