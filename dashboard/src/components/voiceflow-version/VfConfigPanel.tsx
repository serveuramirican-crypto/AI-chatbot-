"use client"

import React, { useState } from "react"
import {
  X,
  MoreHorizontal,
  Plus,
  Trash2,
  Copy,
  Braces,
  AlertCircle,
  Upload,
  Link2,
  Pencil,
} from "lucide-react"
import type { ConditionOperator } from "@/types/graphNode"
import type {
  VfConditionPath,
  VfNode,
  VfNodeData,
  VfPlaybook,
  VfWorkflowMeta,
} from "@/types/voiceflow"
import VfCardCarouselEditor from "./VfCardCarouselEditor"

const OPERATORS: { value: ConditionOperator; label: string }[] = [
  { value: "equals", label: "Equals" },
  { value: "not_equals", label: "Not equals" },
  { value: "contains", label: "Contains" },
  { value: "not_contains", label: "Not contains" },
  { value: "gt", label: ">" },
  { value: "gte", label: ">=" },
  { value: "lt", label: "<" },
  { value: "lte", label: "<=" },
  { value: "is_empty", label: "Is empty" },
  { value: "is_not_empty", label: "Is not empty" },
  { value: "matches_regex", label: "Matches regex" },
]

const INTEGRATION_PROVIDERS = [
  "Zendesk",
  "Salesforce",
  "Shopify",
  "Google Sheets",
  "Gmail",
  "Airtable",
  "Make",
  "Twilio",
  "HubSpot",
  "Kustomer",
]

interface VfConfigPanelProps {
  node: VfNode
  selectedSubStep?: "listen" | "topMessage" | "bottomMessage" | null
  onSelectSubStep?: (sub: "listen" | "topMessage" | "bottomMessage" | null) => void
  workflowName: string
  onRenameWorkflow: (name: string) => void
  availableVariables: string[]
  workflows: VfWorkflowMeta[]
  playbooks?: VfPlaybook[]
  currentWorkflowId: string | null
  onUpdateNode: (nodeId: string, updater: (prev: VfNode) => VfNode) => void
  onDuplicateNode: (nodeId: string) => void
  onDeleteNode: (nodeId: string) => void
  onClose: () => void
  onCreateSubWorkflow?: () => void
  onOpenPlaybookModal?: (playbookId?: string, nodeId?: string) => void
  onRenamePlaybook?: (playbookId: string, name: string) => void
}

const uid = () => `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`

export default function VfConfigPanel({
  node,
  selectedSubStep,
  onSelectSubStep,
  workflowName,
  onRenameWorkflow,
  availableVariables,
  workflows,
  playbooks = [],
  currentWorkflowId,
  onUpdateNode,
  onDuplicateNode,
  onDeleteNode,
  onClose,
  onCreateSubWorkflow,
  onOpenPlaybookModal,
  onRenamePlaybook,
}: VfConfigPanelProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeCardIdx, setActiveCardIdx] = useState(0)

  const d = node.data ?? {}

  const patchData = (partial: Partial<VfNodeData>) => {
    onUpdateNode(node.id, (prev) => ({
      ...prev,
      data: { ...prev.data, ...partial },
    }))
  }

  const renderToggle = (
    label: string,
    checked: boolean,
    onChange: (next: boolean) => void
  ) => (
    <label className="flex items-center justify-between py-1.5 cursor-pointer">
      <span className="text-xs font-medium text-zinc-700">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
          checked ? "bg-blue-600" : "bg-zinc-200"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
            checked ? "translate-x-4.5 ml-0.5" : "translate-x-0.5"
          }`}
        />
      </button>
    </label>
  )

  const renderVariableQuickInsert = (onInsert: (varToken: string) => void) => (
    <div className="flex items-center gap-1 flex-wrap mt-1">
      <span className="text-[10px] text-zinc-400 flex items-center gap-1">
        <Braces className="h-3 w-3" /> Insert:
      </span>
      {availableVariables.slice(0, 5).map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => onInsert(`{{${v}}}`)}
          className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-mono text-zinc-700 hover:bg-blue-50 hover:text-blue-700 transition"
        >
          {`{${v}}`}
        </button>
      ))}
    </div>
  )

  return (
    <aside className="flex h-full w-96 shrink-0 flex-col border-l border-zinc-200 bg-white shadow-xl z-20">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
        {node.type === "start" ? (
          <span className="text-sm font-semibold text-zinc-900 truncate">{workflowName}</span>
        ) : node.type === "message" && selectedSubStep === "listen" ? (
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-semibold text-zinc-900">Listen</span>
            <button
              type="button"
              onClick={() => onSelectSubStep?.(null)}
              className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 hover:bg-zinc-200"
            >
              Message
            </button>
          </div>
        ) : (node.type === "cards" || node.type === "carousel") &&
          (selectedSubStep === "topMessage" || selectedSubStep === "bottomMessage") ? (
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-semibold text-zinc-900">
              {selectedSubStep === "topMessage" ? "Top Message" : "Bottom Message"}
            </span>
            <button
              type="button"
              onClick={() => onSelectSubStep?.(null)}
              className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 hover:bg-zinc-200"
            >
              {node.type === "carousel" ? "Carousel" : "Card"}
            </button>
          </div>
        ) : (
          <input
            type="text"
            value={node.label}
            onChange={(e) =>
              onUpdateNode(node.id, (prev) => ({ ...prev, label: e.target.value }))
            }
            className="text-sm font-semibold text-zinc-900 bg-transparent border-b border-transparent focus:border-blue-500 focus:outline-none truncate mr-2"
          />
        )}

        <div className="flex items-center gap-1 relative">
          {node.type !== "start" && (
            <>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
                title="More actions"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
              {menuOpen && (
                <div className="absolute right-8 top-8 z-30 w-36 rounded-lg border border-zinc-200 bg-white py-1 shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false)
                      onDuplicateNode(node.id)
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-zinc-700 hover:bg-zinc-100"
                  >
                    <Copy className="h-3.5 w-3.5" /> Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false)
                      onDeleteNode(node.id)
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              )}
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* START */}
        {node.type === "start" && (
          <>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Name</label>
              <input
                type="text"
                value={workflowName}
                onChange={(e) => onRenameWorkflow(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Trigger</label>
              <textarea
                rows={4}
                value={d.triggerDescription || ""}
                onChange={(e) => patchData({ triggerDescription: e.target.value })}
                placeholder="Describe when this workflow should be used…"
                className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none resize-none"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-zinc-700">Events</span>
                <button
                  type="button"
                  onClick={() =>
                    patchData({ events: [...(d.events ?? []), "custom_event"] })
                  }
                  className="flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium text-blue-600 hover:bg-blue-50"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
              {(d.events ?? []).length === 0 ? (
                <p className="rounded-lg bg-zinc-50 border border-zinc-200 p-3 text-xs text-zinc-500">
                  No events configured. Add an event trigger if this workflow responds to external events.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {(d.events ?? []).map((ev, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={ev}
                        onChange={(e) => {
                          const next = [...(d.events ?? [])]
                          next[idx] = e.target.value
                          patchData({ events: next })
                        }}
                        className="flex-1 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          patchData({
                            events: (d.events ?? []).filter((_, i) => i !== idx),
                          })
                        }
                        className="text-zinc-400 hover:text-red-500 p-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* MESSAGE (or merged LISTEN sub-step) */}
        {node.type === "message" && selectedSubStep === "listen" && d.attachedListen && (
          <>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Save entire reply to...
              </label>
              <select
                value={d.attachedListen.saveVariable || "last_utterance"}
                onChange={(e) =>
                  patchData({
                    attachedListen: { ...d.attachedListen!, saveVariable: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs text-zinc-800"
              >
                {Array.from(new Set(["last_utterance", ...availableVariables])).map((v) => (
                  <option key={v} value={v}>
                    {`{${v}}`}
                  </option>
                ))}
              </select>
            </div>
            <div className="border-t border-zinc-100 pt-2 space-y-1">
              {renderToggle("No reply", !!d.attachedListen.noReplyEnabled, (v) =>
                patchData({
                  attachedListen: { ...d.attachedListen!, noReplyEnabled: v },
                })
              )}
              {renderToggle(
                "Listen for other triggers",
                d.attachedListen.listenForOtherTriggers ?? true,
                (v) =>
                  patchData({
                    attachedListen: { ...d.attachedListen!, listenForOtherTriggers: v },
                  })
              )}
            </div>
            <div className="border-t border-zinc-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  patchData({ attachedListen: undefined })
                  onSelectSubStep?.(null)
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50/50 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove Listen from block
              </button>
            </div>
          </>
        )}

        {node.type === "message" && selectedSubStep !== "listen" && (
          <>
            <div className="flex rounded-lg bg-zinc-100 p-1">
              {(["scripted", "prompt"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => patchData({ messageMode: mode })}
                  className={`flex-1 rounded-md py-1.5 text-xs font-medium capitalize transition ${
                    (d.messageMode ?? "scripted") === mode
                      ? "bg-white text-zinc-900 shadow-sm"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            {(d.messageMode ?? "scripted") === "scripted" ? (
              <>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Message
                  </label>
                  <textarea
                    rows={4}
                    value={d.text || ""}
                    onChange={(e) => patchData({ text: e.target.value })}
                    placeholder="Enter message"
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none"
                  />
                  {renderVariableQuickInsert((tok) =>
                    patchData({ text: `${d.text || ""}${tok}` })
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium text-zinc-700">Variants</span>
                    <button
                      type="button"
                      onClick={() =>
                        patchData({ variants: [...(d.variants ?? []), ""] })
                      }
                      className="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-xs font-medium text-blue-600 hover:bg-blue-50"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add
                    </button>
                  </div>
                  <div className="space-y-2">
                    {(d.variants ?? []).map((v, idx) => (
                      <div key={idx} className="flex items-start gap-1.5">
                        <textarea
                          rows={2}
                          value={v}
                          onChange={(e) => {
                            const next = [...(d.variants ?? [])]
                            next[idx] = e.target.value
                            patchData({ variants: next })
                          }}
                          placeholder={`Variant ${idx + 1}`}
                          className="flex-1 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            patchData({
                              variants: (d.variants ?? []).filter((_, i) => i !== idx),
                            })
                          }
                          className="text-zinc-400 hover:text-red-500 p-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Prompt
                </label>
                <textarea
                  rows={5}
                  value={d.promptText || ""}
                  onChange={(e) => patchData({ promptText: e.target.value })}
                  placeholder="Enter prompt"
                  className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none"
                />
                {renderVariableQuickInsert((tok) =>
                  patchData({ promptText: `${d.promptText || ""}${tok}` })
                )}
              </div>
            )}

            <div className="border-t border-zinc-100 pt-2 space-y-2">
              {renderToggle("Wait for user input", !!d.waitForUserInput, (v) =>
                patchData({ waitForUserInput: v })
              )}

              {d.attachedListen ? (
                <button
                  type="button"
                  onClick={() => onSelectSubStep?.("listen")}
                  className="flex w-full items-center justify-between rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs text-blue-700 hover:bg-blue-50 transition"
                >
                  <span>
                    Merged Listen →{" "}
                    <code className="font-mono font-semibold">
                      {`{${d.attachedListen.saveVariable || "last_utterance"}}`}
                    </code>
                  </span>
                  <span className="font-medium">Edit</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    patchData({
                      attachedListen: {
                        saveVariable: "last_utterance",
                        noReplyEnabled: false,
                        listenForOtherTriggers: true,
                      },
                    })
                    onSelectSubStep?.("listen")
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-zinc-300 py-1.5 text-xs font-medium text-zinc-600 hover:border-blue-400 hover:text-blue-600 transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Merge Listen step into this block
                </button>
              )}
            </div>
          </>
        )}

        {/* CARDS / CAROUSEL: Attached Top/Bottom Message Sub-Step */}
        {(node.type === "cards" || node.type === "carousel") &&
          (selectedSubStep === "topMessage" || selectedSubStep === "bottomMessage") &&
          d[selectedSubStep] && (() => {
            const msgKey = selectedSubStep
            const msgData = d[msgKey]!
            const patchMsg = (partial: Partial<typeof msgData>) =>
              patchData({ [msgKey]: { ...msgData, ...partial } })
            return (
              <>
                <div className="flex rounded-lg bg-zinc-100 p-1">
                  {(["scripted", "prompt"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => patchMsg({ messageMode: mode })}
                      className={`flex-1 rounded-md py-1.5 text-xs font-medium capitalize transition ${
                        (msgData.messageMode ?? "scripted") === mode
                          ? "bg-white text-zinc-900 shadow-sm"
                          : "text-zinc-600 hover:text-zinc-900"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                {(msgData.messageMode ?? "scripted") === "scripted" ? (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Message
                      </label>
                      <textarea
                        rows={4}
                        value={msgData.text || ""}
                        onChange={(e) => patchMsg({ text: e.target.value })}
                        placeholder="Enter message"
                        className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none"
                      />
                      {renderVariableQuickInsert((tok) =>
                        patchMsg({ text: `${msgData.text || ""}${tok}` })
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-medium text-zinc-700">Variants</span>
                        <button
                          type="button"
                          onClick={() =>
                            patchMsg({ variants: [...(msgData.variants ?? []), ""] })
                          }
                          className="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-xs font-medium text-blue-600 hover:bg-blue-50"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add
                        </button>
                      </div>
                      <div className="space-y-2">
                        {(msgData.variants ?? []).map((v, idx) => (
                          <div key={idx} className="flex items-start gap-1.5">
                            <textarea
                              rows={2}
                              value={v}
                              onChange={(e) => {
                                const next = [...(msgData.variants ?? [])]
                                next[idx] = e.target.value
                                patchMsg({ variants: next })
                              }}
                              placeholder={`Variant ${idx + 1}`}
                              className="flex-1 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                patchMsg({
                                  variants: (msgData.variants ?? []).filter((_, i) => i !== idx),
                                })
                              }
                              className="text-zinc-400 hover:text-red-500 p-1"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Prompt
                    </label>
                    <textarea
                      rows={5}
                      value={msgData.promptText || ""}
                      onChange={(e) => patchMsg({ promptText: e.target.value })}
                      placeholder="Enter prompt"
                      className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none"
                    />
                    {renderVariableQuickInsert((tok) =>
                      patchMsg({ promptText: `${msgData.promptText || ""}${tok}` })
                    )}
                  </div>
                )}

                <div className="border-t border-zinc-100 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      patchData({ [msgKey]: undefined })
                      onSelectSubStep?.(null)
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50/50 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove Message from block
                  </button>
                </div>
              </>
            )
          })()}

        {/* CARDS / CAROUSEL */}
        {(node.type === "cards" || node.type === "carousel") &&
          selectedSubStep !== "topMessage" &&
          selectedSubStep !== "bottomMessage" && (
            <>
              {d.topMessage && (
                <button
                  type="button"
                  onClick={() => onSelectSubStep?.("topMessage")}
                  className="flex w-full items-center justify-between rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs text-blue-700 hover:bg-blue-50 transition"
                >
                  <span className="truncate">
                    Top Message: {d.topMessage.text?.trim() || "Enter message"}
                  </span>
                  <span className="font-medium shrink-0 ml-2">Edit</span>
                </button>
              )}
              <VfCardCarouselEditor
                key={node.id}
                nodeType={node.type}
                cards={d.cards ?? []}
                noMatchEnabled={!!d.noMatchEnabled}
                noReplyEnabled={!!d.noReplyEnabled}
                availableVariables={availableVariables}
                workflows={workflows}
                onChangeCards={(nextCards) => patchData({ cards: nextCards })}
                onToggleNoMatch={(v) => patchData({ noMatchEnabled: v })}
                onToggleNoReply={(v) => patchData({ noReplyEnabled: v })}
              />
              {d.bottomMessage && (
                <button
                  type="button"
                  onClick={() => onSelectSubStep?.("bottomMessage")}
                  className="flex w-full items-center justify-between rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs text-blue-700 hover:bg-blue-50 transition"
                >
                  <span className="truncate">
                    Bottom Message: {d.bottomMessage.text?.trim() || "Enter message"}
                  </span>
                  <span className="font-medium shrink-0 ml-2">Edit</span>
                </button>
              )}
            </>
          )}

        {/* BUTTONS */}
        {node.type === "buttons" && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-700">Buttons</span>
              <button
                type="button"
                onClick={() =>
                  patchData({
                    buttons: [
                      ...(d.buttons ?? []),
                      { id: uid(), label: `Option ${(d.buttons?.length ?? 0) + 1}` },
                    ],
                  })
                }
                className="flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium text-blue-600 hover:bg-blue-50"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
            <div className="space-y-2">
              {(d.buttons ?? []).map((b, idx) => (
                <div key={b.id} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={b.label}
                    onChange={(e) => {
                      const next = [...(d.buttons ?? [])]
                      next[idx] = { ...b, label: e.target.value }
                      patchData({ buttons: next })
                    }}
                    placeholder="Button label"
                    className="flex-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      patchData({
                        buttons: (d.buttons ?? []).filter((item) => item.id !== b.id),
                      })
                    }
                    className="text-zinc-400 hover:text-red-500 p-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="border-t border-zinc-100 pt-2 space-y-1">
              {renderToggle("No match", !!d.noMatchEnabled, (v) =>
                patchData({ noMatchEnabled: v })
              )}
              {renderToggle("No reply", !!d.noReplyEnabled, (v) =>
                patchData({ noReplyEnabled: v })
              )}
              {renderToggle(
                "Listen for other triggers",
                d.listenForOtherTriggers ?? true,
                (v) => patchData({ listenForOtherTriggers: v })
              )}
            </div>
          </>
        )}

        {/* LISTEN */}
        {node.type === "listen" && (
          <>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Save entire reply to...
              </label>
              <select
                value={d.saveVariable || "last_utterance"}
                onChange={(e) => patchData({ saveVariable: e.target.value })}
                className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs text-zinc-800"
              >
                {Array.from(new Set(["last_utterance", ...availableVariables])).map((v) => (
                  <option key={v} value={v}>
                    {`{${v}}`}
                  </option>
                ))}
              </select>
            </div>
            <div className="border-t border-zinc-100 pt-2 space-y-1">
              {renderToggle("No reply", !!d.noReplyEnabled, (v) =>
                patchData({ noReplyEnabled: v })
              )}
              {renderToggle(
                "Listen for other triggers",
                d.listenForOtherTriggers ?? true,
                (v) => patchData({ listenForOtherTriggers: v })
              )}
            </div>
          </>
        )}

        {/* ADD TO CART (SHOPIFY) */}
        {node.type === "add_to_cart" && (
          <>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2.5 text-[11px] text-emerald-900">
              Collects product &amp; variant variables, resolves the Shopify variant ID, and asks the customer to{" "}
              <strong>Confirm</strong> or <strong>Cancel</strong> before adding to the storefront cart.
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Product Name / Search Query
              </label>
              <input
                type="text"
                value={d.cartProductQuery || ""}
                onChange={(e) => patchData({ cartProductQuery: e.target.value })}
                placeholder="{{selected_product}} or Black T-shirt"
                className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none"
              />
              {renderVariableQuickInsert((tok) =>
                patchData({ cartProductQuery: `${d.cartProductQuery || ""}${tok}` })
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Size</label>
                <input
                  type="text"
                  value={d.cartSize || ""}
                  onChange={(e) => patchData({ cartSize: e.target.value })}
                  placeholder="{{selected_size}}"
                  className="w-full rounded-lg border border-zinc-200 px-2.5 py-2 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Color</label>
                <input
                  type="text"
                  value={d.cartColor || ""}
                  onChange={(e) => patchData({ cartColor: e.target.value })}
                  placeholder="{{selected_color}}"
                  className="w-full rounded-lg border border-zinc-200 px-2.5 py-2 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Other Variant (Optional)
                </label>
                <input
                  type="text"
                  value={d.cartVariantQuery || ""}
                  onChange={(e) => patchData({ cartVariantQuery: e.target.value })}
                  placeholder="e.g. Cotton"
                  className="w-full rounded-lg border border-zinc-200 px-2.5 py-2 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Quantity</label>
                <input
                  type="text"
                  value={d.cartQuantity || "1"}
                  onChange={(e) => patchData({ cartQuantity: e.target.value })}
                  placeholder="1 or {{quantity}}"
                  className="w-full rounded-lg border border-zinc-200 px-2.5 py-2 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none"
                />
                {renderVariableQuickInsert((tok) =>
                  patchData({ cartQuantity: tok })
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Direct Shopify Variant ID (Optional)
              </label>
              <input
                type="text"
                value={d.cartVariantId || ""}
                onChange={(e) => patchData({ cartVariantId: e.target.value })}
                placeholder="Numeric ID (auto-resolved if empty)"
                className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs font-mono text-zinc-800 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Confirmation Message
              </label>
              <textarea
                rows={2}
                value={d.cartConfirmationPrompt ?? "Shall I confirm adding this to your cart?"}
                onChange={(e) => patchData({ cartConfirmationPrompt: e.target.value })}
                placeholder="Shall I confirm adding this to your cart?"
                className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none resize-none"
              />
            </div>
          </>
        )}

        {/* API */}
        {node.type === "api" && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Method</label>
                <select
                  value={d.apiMethod || "GET"}
                  onChange={(e) => patchData({ apiMethod: e.target.value as any })}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-2 py-2 text-xs"
                >
                  {["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-zinc-700 mb-1">Endpoint URL</label>
                <input
                  type="url"
                  value={d.apiUrl || ""}
                  onChange={(e) => patchData({ apiUrl: e.target.value })}
                  placeholder="https://api.example.com/v1/..."
                  className="w-full rounded-lg border border-zinc-200 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            {!d.apiUrl?.trim() && (
              <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-800">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>Enter an API URL to execute this request during Run.</span>
              </div>
            )}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-zinc-700">Headers</span>
                <button
                  type="button"
                  onClick={() =>
                    patchData({
                      apiHeaders: [...(d.apiHeaders ?? []), { id: uid(), key: "", value: "" }],
                    })
                  }
                  className="flex items-center gap-0.5 text-xs text-blue-600 hover:underline"
                >
                  <Plus className="h-3 w-3" /> Add
                </button>
              </div>
              <div className="space-y-1.5">
                {(d.apiHeaders ?? []).map((h, idx) => (
                  <div key={h.id} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={h.key}
                      onChange={(e) => {
                        const next = [...(d.apiHeaders ?? [])]
                        next[idx] = { ...h, key: e.target.value }
                        patchData({ apiHeaders: next })
                      }}
                      placeholder="Key"
                      className="w-1/2 rounded border border-zinc-200 px-2 py-1 text-xs"
                    />
                    <input
                      type="text"
                      value={h.value}
                      onChange={(e) => {
                        const next = [...(d.apiHeaders ?? [])]
                        next[idx] = { ...h, value: e.target.value }
                        patchData({ apiHeaders: next })
                      }}
                      placeholder="Value"
                      className="w-1/2 rounded border border-zinc-200 px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        patchData({
                          apiHeaders: (d.apiHeaders ?? []).filter((item) => item.id !== h.id),
                        })
                      }
                      className="text-zinc-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
            {(d.apiMethod || "GET") !== "GET" && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">JSON Body</label>
                <textarea
                  rows={3}
                  value={d.apiBody || ""}
                  onChange={(e) => patchData({ apiBody: e.target.value })}
                  placeholder='{"query": "{{last_utterance}}"}'
                  className="w-full rounded-lg border border-zinc-200 px-2.5 py-2 font-mono text-[11px]"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Save response to variable
              </label>
              <input
                type="text"
                value={d.apiResponseVariable || "api_response"}
                onChange={(e) => patchData({ apiResponseVariable: e.target.value })}
                className="w-full rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
          </>
        )}

        {/* FUNCTION */}
        {node.type === "function" && (
          <>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Function name</label>
              <input
                type="text"
                value={d.functionName || ""}
                onChange={(e) => patchData({ functionName: e.target.value })}
                placeholder="formatOrderSummary"
                className="w-full rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                JavaScript Body
              </label>
              <textarea
                rows={6}
                value={d.functionCode || ""}
                onChange={(e) => patchData({ functionCode: e.target.value })}
                placeholder="return `Hello ${variables.customer_name || 'Guest'}`;"
                className="w-full rounded-lg border border-zinc-200 bg-zinc-950 text-zinc-100 p-2.5 font-mono text-[11px]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Output variable
              </label>
              <input
                type="text"
                value={d.functionOutputVariable || ""}
                onChange={(e) => patchData({ functionOutputVariable: e.target.value })}
                placeholder="function_result"
                className="w-full rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
          </>
        )}

        {/* INTEGRATION */}
        {node.type === "integration" && (
          <>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Provider</label>
              <div className="grid grid-cols-2 gap-1.5">
                {INTEGRATION_PROVIDERS.map((prov) => (
                  <button
                    key={prov}
                    type="button"
                    onClick={() => patchData({ integrationProvider: prov })}
                    className={`rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition ${
                      d.integrationProvider === prov
                        ? "border-blue-500 bg-blue-50 text-blue-700"
                        : "border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    {prov}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Action</label>
              <input
                type="text"
                value={d.integrationAction || ""}
                onChange={(e) => patchData({ integrationAction: e.target.value })}
                placeholder="e.g. Create ticket / Lookup order"
                className="w-full rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-800">
              External integration execution requires provider credentials configured in your workspace environment.
            </div>
          </>
        )}

        {/* MCP */}
        {node.type === "mcp" && (
          <>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">MCP Server URL</label>
              <input
                type="url"
                value={d.mcpServerUrl || ""}
                onChange={(e) => patchData({ mcpServerUrl: e.target.value })}
                placeholder="https://mcp.example.com/sse"
                className="w-full rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Tool Name</label>
              <input
                type="text"
                value={d.mcpToolName || ""}
                onChange={(e) => patchData({ mcpToolName: e.target.value })}
                placeholder="search_catalog"
                className="w-full rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Arguments (JSON)</label>
              <textarea
                rows={3}
                value={d.mcpArgsJson || "{}"}
                onChange={(e) => patchData({ mcpArgsJson: e.target.value })}
                className="w-full rounded-lg border border-zinc-200 px-2.5 py-1.5 font-mono text-[11px]"
              />
            </div>
          </>
        )}

        {/* SET */}
        {node.type === "set" && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-700">Variables to set</span>
              <button
                type="button"
                onClick={() =>
                  patchData({
                    assignments: [
                      ...(d.assignments ?? []),
                      { id: uid(), variable: availableVariables[0] || "customer_name", mode: "value", value: "" },
                    ],
                  })
                }
                className="flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium text-blue-600 hover:bg-blue-50"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>

            <div className="space-y-2">
              {(d.assignments ?? []).map((a, idx) => (
                <div key={a.id} className="rounded-lg border border-zinc-200 p-2.5 space-y-2 bg-zinc-50/50">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={a.variable}
                      onChange={(e) => {
                        const next = [...(d.assignments ?? [])]
                        next[idx] = { ...a, variable: e.target.value }
                        patchData({ assignments: next })
                      }}
                      placeholder="variable_name"
                      className="flex-1 rounded border border-zinc-200 bg-white px-2 py-1 text-xs font-mono"
                    />
                    <select
                      value={a.mode}
                      onChange={(e) => {
                        const next = [...(d.assignments ?? [])]
                        next[idx] = { ...a, mode: e.target.value as any }
                        patchData({ assignments: next })
                      }}
                      className="rounded border border-zinc-200 bg-white px-1.5 py-1 text-xs"
                    >
                      <option value="value">Value</option>
                      <option value="expression">Expr</option>
                      <option value="prompt">Prompt</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        patchData({
                          assignments: (d.assignments ?? []).filter((item) => item.id !== a.id),
                        })
                      }
                      className="text-zinc-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={a.value}
                    onChange={(e) => {
                      const next = [...(d.assignments ?? [])]
                      next[idx] = { ...a, value: e.target.value }
                      patchData({ assignments: next })
                    }}
                    placeholder="Value or {{other_var}}"
                    className="w-full rounded border border-zinc-200 bg-white px-2 py-1 text-xs"
                  />
                </div>
              ))}
            </div>
          </>
        )}

        {/* CONDITION */}
        {node.type === "condition" && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-700">Paths</span>
              <button
                type="button"
                onClick={() => {
                  const newPath: VfConditionPath = {
                    id: uid(),
                    label: `Path ${(d.paths?.length ?? 0) + 1}`,
                    logic: "AND",
                    rules: [
                      {
                        id: uid(),
                        variable: availableVariables[0] || "last_utterance",
                        operator: "equals",
                        value: "",
                      },
                    ],
                  }
                  patchData({ paths: [...(d.paths ?? []), newPath] })
                }}
                className="flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium text-blue-600 hover:bg-blue-50"
              >
                <Plus className="h-3.5 w-3.5" /> Add path
              </button>
            </div>

            <div className="space-y-3">
              {(d.paths ?? []).map((p, pIdx) => (
                <div key={p.id} className="rounded-lg border border-zinc-200 p-2.5 space-y-2 bg-zinc-50/50">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={p.label}
                      onChange={(e) => {
                        const next = [...(d.paths ?? [])]
                        next[pIdx] = { ...p, label: e.target.value }
                        patchData({ paths: next })
                      }}
                      className="flex-1 rounded border border-zinc-200 bg-white px-2 py-1 text-xs font-medium"
                    />
                    <select
                      value={p.logic}
                      onChange={(e) => {
                        const next = [...(d.paths ?? [])]
                        next[pIdx] = { ...p, logic: e.target.value as "AND" | "OR" }
                        patchData({ paths: next })
                      }}
                      className="rounded border border-zinc-200 bg-white px-1.5 py-1 text-xs"
                    >
                      <option value="AND">AND</option>
                      <option value="OR">OR</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        patchData({
                          paths: (d.paths ?? []).filter((item) => item.id !== p.id),
                        })
                      }
                      className="text-zinc-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {p.rules.map((r, rIdx) => (
                    <div key={r.id} className="space-y-1 rounded border border-zinc-200/80 bg-white p-2">
                      <input
                        type="text"
                        value={r.variable}
                        onChange={(e) => {
                          const next = [...(d.paths ?? [])]
                          const rules = [...p.rules]
                          rules[rIdx] = { ...r, variable: e.target.value }
                          next[pIdx] = { ...p, rules }
                          patchData({ paths: next })
                        }}
                        placeholder="variable"
                        className="w-full rounded border border-zinc-200 px-2 py-1 text-xs font-mono"
                      />
                      <div className="flex gap-1">
                        <select
                          value={r.operator}
                          onChange={(e) => {
                            const next = [...(d.paths ?? [])]
                            const rules = [...p.rules]
                            rules[rIdx] = { ...r, operator: e.target.value as ConditionOperator }
                            next[pIdx] = { ...p, rules }
                            patchData({ paths: next })
                          }}
                          className="w-1/2 rounded border border-zinc-200 px-1.5 py-1 text-xs"
                        >
                          {OPERATORS.map((op) => (
                            <option key={op.value} value={op.value}>
                              {op.label}
                            </option>
                          ))}
                        </select>
                        {r.operator !== "is_empty" && r.operator !== "is_not_empty" && (
                          <input
                            type="text"
                            value={r.value}
                            onChange={(e) => {
                              const next = [...(d.paths ?? [])]
                              const rules = [...p.rules]
                              rules[rIdx] = { ...r, value: e.target.value }
                              next[pIdx] = { ...p, rules }
                              patchData({ paths: next })
                            }}
                            placeholder="value"
                            className="w-1/2 rounded border border-zinc-200 px-2 py-1 text-xs"
                          />
                        )}
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => {
                      const next = [...(d.paths ?? [])]
                      next[pIdx] = {
                        ...p,
                        rules: [
                          ...p.rules,
                          { id: uid(), variable: "last_utterance", operator: "equals", value: "" },
                        ],
                      }
                      patchData({ paths: next })
                    }}
                    className="text-[11px] font-medium text-blue-600 hover:underline"
                  >
                    + Add rule
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        {/* OPERATOR */}
        {node.type === "operator" && (
          <>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Prompt</label>
              <textarea
                rows={4}
                value={d.operatorPrompt || ""}
                onChange={(e) => patchData({ operatorPrompt: e.target.value })}
                placeholder="Enter prompt"
                className="w-full rounded-lg border border-zinc-200 px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-zinc-700">Exit conditions</span>
                <button
                  type="button"
                  onClick={() =>
                    patchData({
                      exitConditions: [
                        ...(d.exitConditions ?? []),
                        { id: uid(), label: `Exit ${(d.exitConditions?.length ?? 0) + 1}` },
                      ],
                    })
                  }
                  className="flex items-center gap-0.5 text-xs text-blue-600 hover:underline"
                >
                  <Plus className="h-3 w-3" /> Add
                </button>
              </div>
              <div className="space-y-1.5">
                {(d.exitConditions ?? []).map((ec, idx) => (
                  <div key={ec.id} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={ec.label}
                      onChange={(e) => {
                        const next = [...(d.exitConditions ?? [])]
                        next[idx] = { ...ec, label: e.target.value }
                        patchData({ exitConditions: next })
                      }}
                      className="flex-1 rounded border border-zinc-200 px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        patchData({
                          exitConditions: (d.exitConditions ?? []).filter((x) => x.id !== ec.id),
                        })
                      }
                      className="text-zinc-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* CODE */}
        {node.type === "code" && (
          <>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                JavaScript
              </label>
              <textarea
                rows={7}
                value={d.code || ""}
                onChange={(e) => patchData({ code: e.target.value })}
                placeholder={`// Access variables via variables.name\nreturn "Success";`}
                className="w-full rounded-lg border border-zinc-200 bg-zinc-950 text-zinc-100 p-2.5 font-mono text-[11px]"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-zinc-700">Paths</span>
                <button
                  type="button"
                  onClick={() =>
                    patchData({
                      codePaths: [
                        ...(d.codePaths ?? []),
                        { id: uid(), label: `Path ${(d.codePaths?.length ?? 0) + 1}` },
                      ],
                    })
                  }
                  className="flex items-center gap-0.5 text-xs text-blue-600 hover:underline"
                >
                  <Plus className="h-3 w-3" /> Add
                </button>
              </div>
              <div className="space-y-1.5">
                {(d.codePaths ?? []).map((cp, idx) => (
                  <div key={cp.id} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={cp.label}
                      onChange={(e) => {
                        const next = [...(d.codePaths ?? [])]
                        next[idx] = { ...cp, label: e.target.value }
                        patchData({ codePaths: next })
                      }}
                      className="flex-1 rounded border border-zinc-200 px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        patchData({
                          codePaths: (d.codePaths ?? []).filter((x) => x.id !== cp.id),
                        })
                      }
                      className="text-zinc-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <div className="border-t border-zinc-100 pt-2">
              {renderToggle("Failure path", !!d.failurePathEnabled, (v) =>
                patchData({ failurePathEnabled: v })
              )}
            </div>
          </>
        )}

        {/* WORKFLOW */}
        {node.type === "workflow" && (
          <>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Select workflow
              </label>
              <select
                value={d.targetWorkflowId || ""}
                onChange={(e) => patchData({ targetWorkflowId: e.target.value })}
                className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs"
              >
                <option value="">-- Choose a workflow --</option>
                {workflows
                  .filter((w) => w.id !== currentWorkflowId)
                  .map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
              </select>
            </div>
            {onCreateSubWorkflow && (
              <button
                type="button"
                onClick={onCreateSubWorkflow}
                className="w-full rounded-lg border border-zinc-200 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                + New workflow
              </button>
            )}
          </>
        )}

        {/* HANDOFF */}
        {node.type === "handoff" && (
          <>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Handoff provider
              </label>
              <select
                value={d.handoffProvider || ""}
                onChange={(e) => patchData({ handoffProvider: e.target.value })}
                className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs"
              >
                <option value="">Select live agent integration</option>
                <option value="Live Chat">Built-in Live Chat</option>
                <option value="Zendesk">Zendesk</option>
                <option value="Intercom">Intercom</option>
                <option value="Freshdesk">Freshdesk</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Handoff message
              </label>
              <textarea
                rows={3}
                value={d.handoffMessage || ""}
                onChange={(e) => patchData({ handoffMessage: e.target.value })}
                placeholder="Transferring you to a live agent..."
                className="w-full rounded-lg border border-zinc-200 px-2.5 py-2 text-xs"
              />
            </div>
          </>
        )}

        {/* END */}
        {node.type === "end" && (
          <>
            {renderToggle("End message", !!d.endMessageEnabled, (v) =>
              patchData({ endMessageEnabled: v })
            )}
            {d.endMessageEnabled && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Closing message
                </label>
                <textarea
                  rows={3}
                  value={d.endMessage || ""}
                  onChange={(e) => patchData({ endMessage: e.target.value })}
                  placeholder="Thanks for chatting with us!"
                  className="w-full rounded-lg border border-zinc-200 px-2.5 py-2 text-xs"
                />
              </div>
            )}
          </>
        )}

        {/* PLAYBOOK (Screenshot 1) */}
        {node.type === "playbook" && (() => {
          const selectedPb = playbooks.find((p) => p.id === d.playbookId)
          return (
            <>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-zinc-700">
                    Playbook
                  </label>
                  {selectedPb && (
                    <button
                      type="button"
                      onClick={() => onOpenPlaybookModal?.(selectedPb.id, node.id)}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-blue-600 hover:bg-blue-50"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                  )}
                </div>
                <select
                  value={d.playbookId || ""}
                  onChange={(e) => {
                    const selectedId = e.target.value
                    const found = playbooks.find((p) => p.id === selectedId)
                    patchData({
                      playbookId: selectedId || undefined,
                      exitConditions: found
                        ? found.exitConditions.map((ec) => ({
                            id: ec.id,
                            label: ec.name?.trim() || ec.description,
                          }))
                        : [],
                    })
                  }}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs text-zinc-800"
                >
                  <option value="">Select existing playbook</option>
                  {playbooks.map((pb) => (
                    <option key={pb.id} value={pb.id}>
                      {pb.name} ({pb.provider === "openai" ? "OpenAI" : "OpenRouter"} ·{" "}
                      {pb.model === "custom" ? pb.customModel || "custom" : pb.model})
                    </option>
                  ))}
                </select>
              </div>

              {selectedPb && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Playbook name
                    </label>
                    <input
                      type="text"
                      value={selectedPb.name}
                      onChange={(e) => onRenamePlaybook?.(selectedPb.id, e.target.value)}
                      placeholder="Enter playbook name"
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenPlaybookModal?.(selectedPb.id, node.id)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-100 transition"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Playbook &amp; Model Settings
                  </button>
                </>
              )}

              <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                <div className="h-px flex-1 bg-zinc-200" />
                <span>Or</span>
                <div className="h-px flex-1 bg-zinc-200" />
              </div>

              <button
                type="button"
                onClick={() => onOpenPlaybookModal?.(undefined, node.id)}
                className="w-full rounded-lg bg-[#2563EB] py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition"
              >
                New playbook
              </button>
            </>
          )
        })()}

        {/* CREW (Screenshot 3 + Voiceflow Crew Docs) */}
        {node.type === "crew" && (
          <>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Root playbook
              </label>
              <select
                value={d.crewRootPlaybookId || ""}
                onChange={(e) => patchData({ crewRootPlaybookId: e.target.value || undefined })}
                className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs text-zinc-800"
              >
                <option value="">Select playbook</option>
                {playbooks.map((pb) => (
                  <option key={pb.id} value={pb.id}>
                    {pb.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-zinc-700">Sub-playbooks</span>
                <button
                  type="button"
                  onClick={() => onOpenPlaybookModal?.(undefined, undefined)}
                  className="text-[11px] font-medium text-blue-600 hover:underline"
                >
                  + New playbook
                </button>
              </div>
              <div className="space-y-1.5">
                {playbooks
                  .filter((pb) => pb.id !== d.crewRootPlaybookId)
                  .map((pb) => {
                    const included = (d.crewSubPlaybookIds ?? []).includes(pb.id)
                    return (
                      <label
                        key={pb.id}
                        className="flex items-center justify-between rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs cursor-pointer hover:bg-zinc-50"
                      >
                        <span className="truncate text-zinc-700">{pb.name}</span>
                        <input
                          type="checkbox"
                          checked={included}
                          onChange={() => {
                            const curr = d.crewSubPlaybookIds ?? []
                            patchData({
                              crewSubPlaybookIds: included
                                ? curr.filter((id) => id !== pb.id)
                                : [...curr, pb.id],
                            })
                          }}
                          className="rounded border-zinc-300 text-blue-600"
                        />
                      </label>
                    )
                  })}
              </div>
            </div>

            <div className="border-t border-zinc-100 pt-2">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-zinc-700">
                  Global exit conditions
                </span>
                <button
                  type="button"
                  onClick={() =>
                    patchData({
                      crewExitConditions: [
                        ...(d.crewExitConditions ?? []),
                        {
                          id: uid(),
                          description: `Exit ${(d.crewExitConditions?.length ?? 0) + 1}`,
                        },
                      ],
                    })
                  }
                  className="flex items-center gap-0.5 text-xs font-medium text-blue-600 hover:underline"
                >
                  <Plus className="h-3 w-3" /> Add
                </button>
              </div>
              <div className="space-y-1.5">
                {(d.crewExitConditions ?? []).map((ec, idx) => (
                  <div key={ec.id} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={ec.description}
                      onChange={(e) => {
                        const next = [...(d.crewExitConditions ?? [])]
                        next[idx] = { ...ec, description: e.target.value }
                        patchData({ crewExitConditions: next })
                      }}
                      className="flex-1 rounded border border-zinc-200 px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        patchData({
                          crewExitConditions: (d.crewExitConditions ?? []).filter(
                            (x) => x.id !== ec.id
                          ),
                        })
                      }
                      className="text-zinc-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-zinc-100 pt-2 space-y-1">
              {renderToggle("Talks first", d.crewTalksFirst ?? true, (v) =>
                patchData({ crewTalksFirst: v })
              )}
              {renderToggle(
                "Listen for other triggers",
                d.crewListenForOtherTriggers ?? true,
                (v) => patchData({ crewListenForOtherTriggers: v })
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  )
}
