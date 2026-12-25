"use client"

import React, { useRef, useState } from "react"
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Code2,
  Component,
  CornerDownRight,
  ExternalLink,
  Link2,
  LogOut,
  PhoneForwarded,
  Plus,
  Radio,
  SlidersHorizontal,
  Trash2,
  Variable,
  Zap,
  Headset,
  X,
} from "lucide-react"
import type {
  VfButtonActionType,
  VfCardButton,
  VfCardButtonAction,
  VfCardItem,
  VfWorkflowMeta,
} from "@/types/voiceflow"

interface VfCardCarouselEditorProps {
  nodeType: "cards" | "carousel"
  cards: VfCardItem[]
  noMatchEnabled: boolean
  noReplyEnabled: boolean
  availableVariables: string[]
  workflows: VfWorkflowMeta[]
  onChangeCards: (cards: VfCardItem[]) => void
  onToggleNoMatch: (v: boolean) => void
  onToggleNoReply: (v: boolean) => void
}

const uid = () => `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`

const ACTION_GROUP_1: {
  type: VfButtonActionType
  label: string
  icon: React.ComponentType<{ className?: string }>
}[] = [
  { type: "go_to_block", label: "Go to Block", icon: CornerDownRight },
  { type: "go_to_intent", label: "Go to Intent", icon: Radio },
  { type: "call_forward", label: "Call forward", icon: PhoneForwarded },
  { type: "handoff", label: "Handoff", icon: Headset },
  { type: "end", label: "End", icon: LogOut },
]

const ACTION_GROUP_2: {
  type: VfButtonActionType
  label: string
  icon: React.ComponentType<{ className?: string }>
}[] = [
  { type: "set_variable", label: "Set variable", icon: Variable },
  { type: "open_url", label: "Open URL", icon: ExternalLink },
  { type: "tool", label: "Tool", icon: Zap },
  { type: "code", label: "Code", icon: Code2 },
  { type: "component", label: "Component", icon: Component },
]

const ALL_ACTION_META = [...ACTION_GROUP_1, ...ACTION_GROUP_2]

function syncButtonUrlFields(btn: VfCardButton): VfCardButton {
  const openUrl = btn.actions?.find((a) => a.type === "open_url")
  if (openUrl) {
    return { ...btn, action: "url", url: openUrl.url || "" }
  }
  return { ...btn, action: "path", url: undefined }
}

export default function VfCardCarouselEditor({
  nodeType,
  cards,
  noMatchEnabled,
  noReplyEnabled,
  availableVariables,
  workflows,
  onChangeCards,
  onToggleNoMatch,
  onToggleNoReply,
}: VfCardCarouselEditorProps) {
  const [expandedCardIdx, setExpandedCardIdx] = useState<number | null>(0)
  const [editingBtn, setEditingBtn] = useState<{ cardIdx: number; buttonId: string } | null>(null)
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showHowItWorks, setShowHowItWorks] = useState(false)
  const [dragOverCardIdx, setDragOverCardIdx] = useState<number | null>(null)

  const descRefs = useRef<Record<number, HTMLTextAreaElement | null>>({})

  const safeCards: VfCardItem[] =
    cards.length > 0
      ? cards
      : [
          {
            id: "card_1",
            title: "",
            description: "",
            imageUrl: "",
            imageSourceType: "upload",
            buttons: [],
          },
        ]

  const updateCard = (idx: number, updater: (prev: VfCardItem) => VfCardItem) => {
    const next = [...safeCards]
    next[idx] = updater(next[idx])
    onChangeCards(next)
  }

  const handleFileUpload = (idx: number, file: File) => {
    if (!file.type.startsWith("image/")) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string") {
        updateCard(idx, (c) => ({ ...c, imageUrl: reader.result as string, imageSourceType: "upload" }))
      }
    }
    reader.readAsDataURL(file)
  }

  const applyFormat = (idx: number, format: "b" | "i" | "u" | "s" | "link") => {
    const el = descRefs.current[idx]
    const current = safeCards[idx]?.description || ""
    if (!el) return
    const start = el.selectionStart ?? current.length
    const end = el.selectionEnd ?? current.length
    const selected = current.slice(start, end) || "text"
    let wrapped = selected
    if (format === "b") wrapped = `**${selected}**`
    else if (format === "i") wrapped = `*${selected}*`
    else if (format === "u") wrapped = `<u>${selected}</u>`
    else if (format === "s") wrapped = `~~${selected}~~`
    else if (format === "link") wrapped = `[${selected}](https://)`

    const updated = current.slice(0, start) + wrapped + current.slice(end)
    updateCard(idx, (c) => ({ ...c, description: updated }))
  }

  // Sub-view: Button & Actions Editor (Screenshot 5)
  if (editingBtn) {
    const card = safeCards[editingBtn.cardIdx]
    const btn = card?.buttons?.find((b) => b.id === editingBtn.buttonId)
    if (!card || !btn) {
      setEditingBtn(null)
      return null
    }

    const updateButton = (updater: (prev: VfCardButton) => VfCardButton) => {
      updateCard(editingBtn.cardIdx, (c) => ({
        ...c,
        buttons: (c.buttons ?? []).map((b) =>
          b.id === btn.id ? syncButtonUrlFields(updater(b)) : b
        ),
      }))
    }

    const actions = btn.actions ?? (btn.action === "url" && btn.url ? [{ id: "legacy_url", type: "open_url" as const, url: btn.url }] : [])

    const addAction = (type: VfButtonActionType) => {
      const newAction: VfCardButtonAction = {
        id: uid(),
        type,
        url: type === "open_url" ? "https://" : undefined,
        variable: type === "set_variable" ? availableVariables[0] || "last_utterance" : undefined,
        value: type === "set_variable" ? "" : undefined,
      }
      updateButton((prev) => ({
        ...prev,
        actions: [...actions, newAction],
      }))
      setActionsMenuOpen(false)
    }

    const updateAction = (actionId: string, patch: Partial<VfCardButtonAction>) => {
      updateButton((prev) => ({
        ...prev,
        actions: actions.map((a) => (a.id === actionId ? { ...a, ...patch } : a)),
      }))
    }

    const removeAction = (actionId: string) => {
      updateButton((prev) => ({
        ...prev,
        actions: actions.filter((a) => a.id !== actionId),
      }))
    }

    return (
      <div className="flex flex-col h-full">
        {/* Sub-view Header */}
        <div className="flex items-center gap-2 border-b border-zinc-100 pb-3 mb-4">
          <button
            type="button"
            onClick={() => {
              setActionsMenuOpen(false)
              setEditingBtn(null)
            }}
            className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 transition"
            title="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <span className="text-sm font-semibold text-zinc-900">
            {nodeType === "carousel" ? "Carousel" : "Card"}
          </span>
        </div>

        {/* Button Label Input */}
        <div className="mb-4">
          <input
            type="text"
            value={btn.label}
            onChange={(e) => updateButton((prev) => ({ ...prev, label: e.target.value }))}
            placeholder="Enter button label, { to add variable"
            className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none"
          />
        </div>

        {/* Actions Section */}
        <div className="relative border-t border-zinc-100 pt-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-zinc-800">Actions</span>
            <button
              type="button"
              onClick={() => setActionsMenuOpen((o) => !o)}
              className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 transition"
              title="Add action"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          {/* Actions Dropdown (Screenshot 5) */}
          {actionsMenuOpen && (
            <div className="absolute right-0 top-10 z-30 w-52 rounded-xl border border-zinc-200 bg-white py-1.5 shadow-xl">
              {ACTION_GROUP_1.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => addAction(item.type)}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs text-zinc-700 hover:bg-zinc-50 transition"
                  >
                    <Icon className="h-3.5 w-3.5 text-zinc-500" />
                    <span>{item.label}</span>
                  </button>
                )
              })}
              <div className="my-1 border-t border-zinc-100" />
              {ACTION_GROUP_2.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => addAction(item.type)}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs text-zinc-700 hover:bg-zinc-50 transition"
                  >
                    <Icon className="h-3.5 w-3.5 text-zinc-500" />
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>
          )}

          {/* Configured Actions List */}
          {actions.length === 0 ? (
            <p className="text-[11px] text-zinc-400">
              No actions yet. Click + to add an action (e.g. Open URL, Set variable).
            </p>
          ) : (
            <div className="space-y-2">
              {actions.map((act) => {
                const meta = ALL_ACTION_META.find((m) => m.type === act.type)
                const Icon = meta?.icon ?? Zap
                return (
                  <div
                    key={act.id}
                    className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-800">
                        <Icon className="h-3.5 w-3.5 text-zinc-500" />
                        <span>{meta?.label ?? act.type}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeAction(act.id)}
                        className="text-zinc-400 hover:text-red-500 p-0.5"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {act.type === "open_url" && (
                      <input
                        type="url"
                        value={act.url || ""}
                        onChange={(e) => updateAction(act.id, { url: e.target.value })}
                        placeholder="https://example.com/product"
                        className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none"
                      />
                    )}

                    {act.type === "set_variable" && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={act.variable || ""}
                          onChange={(e) => updateAction(act.id, { variable: e.target.value })}
                          placeholder="Variable"
                          className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs"
                        />
                        <input
                          type="text"
                          value={act.value || ""}
                          onChange={(e) => updateAction(act.id, { value: e.target.value })}
                          placeholder="Value"
                          className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs"
                        />
                      </div>
                    )}

                    {act.type === "go_to_intent" && (
                      <input
                        type="text"
                        value={act.intent || ""}
                        onChange={(e) => updateAction(act.id, { intent: e.target.value })}
                        placeholder="Intent name"
                        className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                    )}

                    {act.type === "call_forward" && (
                      <input
                        type="text"
                        value={act.phone || ""}
                        onChange={(e) => updateAction(act.id, { phone: e.target.value })}
                        placeholder="+1 555 0100"
                        className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                    )}

                    {act.type === "handoff" && (
                      <input
                        type="text"
                        value={act.handoffMessage || ""}
                        onChange={(e) => updateAction(act.id, { handoffMessage: e.target.value })}
                        placeholder="Transferring to a live agent..."
                        className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                    )}

                    {act.type === "tool" && (
                      <input
                        type="text"
                        value={act.toolName || ""}
                        onChange={(e) => updateAction(act.id, { toolName: e.target.value })}
                        placeholder="Tool name"
                        className="w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                    )}

                    {act.type === "code" && (
                      <textarea
                        rows={2}
                        value={act.code || ""}
                        onChange={(e) => updateAction(act.id, { code: e.target.value })}
                        placeholder="// JS snippet"
                        className="w-full rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-mono"
                      />
                    )}

                    {act.type === "component" && (
                      <select
                        value={act.workflowId || ""}
                        onChange={(e) => updateAction(act.id, { workflowId: e.target.value })}
                        className="w-full rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="">Select workflow component...</option>
                        {workflows.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    )
  }

  // Main View: Accordion Cards + Footer (Screenshots 4 & 6)
  return (
    <div className="flex flex-col">
      <div className="divide-y divide-zinc-100">
        {safeCards.map((card, idx) => {
          const isExpanded = expandedCardIdx === idx
          return (
            <div key={card.id || idx} className="py-3 first:pt-0">
              {/* Accordion Header */}
              <div
                onClick={() => setExpandedCardIdx(isExpanded ? null : idx)}
                className="flex items-center justify-between cursor-pointer py-1 group"
              >
                <span className="text-xs font-semibold text-zinc-900">
                  Card {idx + 1}
                </span>
                <div className="flex items-center gap-1.5">
                  {nodeType === "carousel" && safeCards.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        const filtered = safeCards.filter((_, i) => i !== idx)
                        onChangeCards(filtered)
                        setExpandedCardIdx(Math.max(0, idx - 1))
                      }}
                      className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-red-500 p-0.5 transition"
                      title="Delete card"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4 text-zinc-400" />
                  ) : (
                    <ChevronUp className="h-4 w-4 text-zinc-400" />
                  )}
                </div>
              </div>

              {/* Expanded Card Form */}
              {isExpanded && (
                <div className="mt-3 space-y-3">
                  {/* Segmented Tab: Upload | Link */}
                  <div className="flex rounded-lg bg-[#F1F3F5] p-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateCard(idx, (c) => ({ ...c, imageSourceType: "upload" }))
                      }
                      className={`flex-1 rounded-md py-1.5 text-xs font-medium transition ${
                        card.imageSourceType !== "link"
                          ? "bg-white text-zinc-900 shadow-2xs"
                          : "text-zinc-600 hover:text-zinc-900"
                      }`}
                    >
                      Upload
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateCard(idx, (c) => ({ ...c, imageSourceType: "link" }))
                      }
                      className={`flex-1 rounded-md py-1.5 text-xs font-medium transition ${
                        card.imageSourceType === "link"
                          ? "bg-white text-zinc-900 shadow-2xs"
                          : "text-zinc-600 hover:text-zinc-900"
                      }`}
                    >
                      Link
                    </button>
                  </div>

                  {/* Image Input */}
                  {card.imageSourceType === "link" ? (
                    <div className="space-y-2">
                      <input
                        type="url"
                        value={card.imageUrl || ""}
                        onChange={(e) =>
                          updateCard(idx, (c) => ({ ...c, imageUrl: e.target.value }))
                        }
                        placeholder="https://example.com/product.jpg"
                        className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none"
                      />
                      {card.imageUrl && (
                        <div className="relative h-28 w-full overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={card.imageUrl}
                            alt={card.title || "Preview"}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault()
                        setDragOverCardIdx(idx)
                      }}
                      onDragLeave={() => setDragOverCardIdx(null)}
                      onDrop={(e) => {
                        e.preventDefault()
                        setDragOverCardIdx(null)
                        const file = e.dataTransfer.files?.[0]
                        if (file) handleFileUpload(idx, file)
                      }}
                      className={`relative rounded-xl border border-dashed p-5 text-center transition ${
                        dragOverCardIdx === idx
                          ? "border-blue-500 bg-blue-50/40"
                          : "border-zinc-300 bg-white hover:border-zinc-400"
                      }`}
                    >
                      {card.imageUrl ? (
                        <div className="space-y-2">
                          <div className="relative mx-auto h-28 w-full overflow-hidden rounded-lg border border-zinc-200">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={card.imageUrl}
                              alt={card.title || "Uploaded"}
                              className="h-full w-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => updateCard(idx, (c) => ({ ...c, imageUrl: "" }))}
                              className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"
                              title="Remove image"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                          <label className="inline-block cursor-pointer rounded-lg bg-[#2E75F6] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition">
                            Replace
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0]
                                if (file) handleFileUpload(idx, file)
                              }}
                            />
                          </label>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-xs text-zinc-500">
                            Drag &amp; drop image/GIF here. Or,
                          </p>
                          <label className="inline-block cursor-pointer rounded-lg bg-[#2E75F6] px-4 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 transition">
                            Browse
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0]
                                if (file) handleFileUpload(idx, file)
                              }}
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Card Title */}
                  <input
                    type="text"
                    value={card.title}
                    onChange={(e) =>
                      updateCard(idx, (c) => ({ ...c, title: e.target.value }))
                    }
                    placeholder="Enter card title, { to add variable"
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none"
                  />

                  {/* Card Description with Formatting Toolbar */}
                  <div className="rounded-lg border border-zinc-200 bg-white overflow-hidden focus-within:border-blue-500">
                    <textarea
                      ref={(el) => {
                        descRefs.current[idx] = el
                      }}
                      rows={3}
                      value={card.description}
                      onChange={(e) =>
                        updateCard(idx, (c) => ({ ...c, description: e.target.value }))
                      }
                      placeholder="Enter card description, { to add variable"
                      className="w-full px-3 py-2 text-xs text-zinc-800 placeholder:text-zinc-400 focus:outline-none resize-none"
                    />
                    <div className="flex items-center gap-1 border-t border-zinc-100 px-2.5 py-1.5 text-zinc-500">
                      <button
                        type="button"
                        onClick={() => applyFormat(idx, "b")}
                        className="rounded px-1.5 py-0.5 text-xs font-bold hover:bg-zinc-100 hover:text-zinc-900"
                        title="Bold"
                      >
                        B
                      </button>
                      <button
                        type="button"
                        onClick={() => applyFormat(idx, "i")}
                        className="rounded px-1.5 py-0.5 text-xs italic font-serif hover:bg-zinc-100 hover:text-zinc-900"
                        title="Italic"
                      >
                        I
                      </button>
                      <button
                        type="button"
                        onClick={() => applyFormat(idx, "u")}
                        className="rounded px-1.5 py-0.5 text-xs underline hover:bg-zinc-100 hover:text-zinc-900"
                        title="Underline"
                      >
                        U
                      </button>
                      <button
                        type="button"
                        onClick={() => applyFormat(idx, "s")}
                        className="rounded px-1.5 py-0.5 text-xs line-through hover:bg-zinc-100 hover:text-zinc-900"
                        title="Strikethrough"
                      >
                        S
                      </button>
                      <span className="mx-1 h-3.5 w-px bg-zinc-200" />
                      <button
                        type="button"
                        onClick={() => applyFormat(idx, "link")}
                        className="rounded p-1 hover:bg-zinc-100 hover:text-zinc-900"
                        title="Insert link"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Buttons Section */}
                  <div className="border-t border-zinc-100 pt-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-zinc-800">Buttons</span>
                      <button
                        type="button"
                        onClick={() => {
                          const newBtn: VfCardButton = {
                            id: uid(),
                            label: "See Product",
                            actions: [],
                          }
                          updateCard(idx, (c) => ({
                            ...c,
                            buttons: [...(c.buttons ?? []), newBtn],
                          }))
                          setEditingBtn({ cardIdx: idx, buttonId: newBtn.id })
                        }}
                        className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 transition"
                        title="Add button"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    {(card.buttons ?? []).length > 0 && (
                      <div className="space-y-1.5">
                        {(card.buttons ?? []).map((b) => {
                          const hasOpenUrl =
                            b.actions?.some((a) => a.type === "open_url") ||
                            b.action === "url"
                          return (
                            <div
                              key={b.id}
                              onClick={() =>
                                setEditingBtn({ cardIdx: idx, buttonId: b.id })
                              }
                              className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs cursor-pointer hover:border-blue-400 transition group"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-medium text-zinc-800 truncate">
                                  {b.label || "Untitled button"}
                                </span>
                                {hasOpenUrl && (
                                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-500 shrink-0">
                                    URL
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  updateCard(idx, (c) => ({
                                    ...c,
                                    buttons: (c.buttons ?? []).filter(
                                      (item) => item.id !== b.id
                                    ),
                                  }))
                                }}
                                className="text-zinc-400 hover:text-red-500 p-0.5"
                                title="Remove button"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Optional Settings Popover (No match / No reply) */}
      {showSettings && (
        <div className="mt-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 space-y-2">
          <div className="text-[11px] font-semibold text-zinc-600 uppercase">
            Step Settings
          </div>
          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-xs text-zinc-700">No match</span>
            <button
              type="button"
              role="switch"
              aria-checked={noMatchEnabled}
              onClick={() => onToggleNoMatch(!noMatchEnabled)}
              className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                noMatchEnabled ? "bg-blue-600" : "bg-zinc-200"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                  noMatchEnabled ? "translate-x-4.5 ml-0.5" : "translate-x-0.5"
                }`}
              />
            </button>
          </label>
          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-xs text-zinc-700">No reply</span>
            <button
              type="button"
              role="switch"
              aria-checked={noReplyEnabled}
              onClick={() => onToggleNoReply(!noReplyEnabled)}
              className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                noReplyEnabled ? "bg-blue-600" : "bg-zinc-200"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                  noReplyEnabled ? "translate-x-4.5 ml-0.5" : "translate-x-0.5"
                }`}
              />
            </button>
          </label>
        </div>
      )}

      {showHowItWorks && (
        <div className="mt-2 rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-[11px] leading-relaxed text-blue-900">
          Add an image (upload or URL), title, description, and buttons (e.g.{" "}
          <strong>See Product</strong> with an <strong>Open URL</strong> action).
          In Carousel mode, click <strong>Add Card</strong> to add multiple swipeable cards.
        </div>
      )}

      {/* Footer Bar (Screenshots 4 & 6) */}
      <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3">
        <button
          type="button"
          onClick={() => setShowHowItWorks((v) => !v)}
          className="text-xs font-medium text-[#2E75F6] hover:underline"
        >
          How it works?
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSettings((s) => !s)}
            title="Step settings"
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
              showSettings
                ? "border-blue-500 bg-blue-50 text-blue-600"
                : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>

          {nodeType === "carousel" && (
            <button
              type="button"
              onClick={() => {
                const nextCards: VfCardItem[] = [
                  ...safeCards,
                  {
                    id: uid(),
                    title: "",
                    description: "",
                    imageUrl: "",
                    imageSourceType: "upload",
                    buttons: [],
                  },
                ]
                onChangeCards(nextCards)
                setExpandedCardIdx(nextCards.length - 1)
              }}
              className="rounded-lg bg-[#2E75F6] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 transition"
            >
              Add Card
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
