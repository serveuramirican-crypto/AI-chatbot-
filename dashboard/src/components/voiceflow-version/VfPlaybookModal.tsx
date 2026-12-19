"use client"

import React, { useState } from "react"
import {
  X,
  Play,
  Plus,
  Trash2,
  Cpu,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  Loader2,
  Check,
  Sparkles,
  BookOpen,
} from "lucide-react"
import type { VfModelProvider, VfPlaybook } from "@/types/voiceflow"
import { PROVIDER_MODELS, saveVfPlaybook } from "@/lib/voiceflow/vfPlaybookStore"

const TOOL_CHIPS = [
  "API",
  "Function",
  "MCP",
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

const SYSTEM_TOOL_LABELS: { key: keyof VfPlaybook["systemTools"]; label: string }[] = [
  { key: "knowledge_base", label: "Knowledge base" },
  { key: "buttons", label: "Buttons" },
  { key: "cards", label: "Cards" },
  { key: "carousels", label: "Carousels" },
  { key: "web_search", label: "Web search" },
  { key: "end", label: "End" },
]

const QUICKSTARTS: { label: string; trigger: string; instructions: string }[] = [
  {
    label: "Refund request",
    trigger: "User wants to return an item or request a refund",
    instructions:
      "You are a helpful support specialist handling refund requests.\n1. Ask for the order number and reason for return.\n2. Confirm eligibility within 30 days.\n3. Offer an exchange or full refund clearly and politely.",
  },
  {
    label: "Account inquiry",
    trigger: "User has questions about their account, profile, or login",
    instructions:
      "Help the user with account settings, email updates, or login troubleshooting. Never ask for their password.",
  },
  {
    label: "Troubleshooting",
    trigger: "User reports a technical issue or bug",
    instructions:
      "Diagnose the issue step by step. Ask one clarifying question at a time and provide clear resolution steps.",
  },
  {
    label: "Order status",
    trigger: "User asks where their order is or requests tracking details",
    instructions:
      "Ask for the user's order ID or email address, then summarize the shipping status and estimated delivery date.",
  },
  {
    label: "Booking",
    trigger: "User wants to schedule, reschedule, or cancel an appointment",
    instructions:
      "Collect preferred date, time, and contact details, then confirm the booking clearly.",
  },
  {
    label: "Subscription",
    trigger: "User asks about upgrading, downgrading, or cancelling a subscription",
    instructions:
      "Explain plan options clearly and assist with subscription changes without pressure.",
  },
  {
    label: "Pricing",
    trigger: "User asks about product pricing, discounts, or plans",
    instructions:
      "Provide accurate pricing tiers, highlight key value differences, and answer billing questions concisely.",
  },
]

interface VfPlaybookModalProps {
  playbook: VfPlaybook
  onSaved: (updated: VfPlaybook) => void
  onClose: () => void
}

export default function VfPlaybookModal({
  playbook: initialPlaybook,
  onSaved,
  onClose,
}: VfPlaybookModalProps) {
  const [pb, setPb] = useState<VfPlaybook>(initialPlaybook)
  const [modelPopoverOpen, setModelPopoverOpen] = useState(false)
  const [showApiKey, setShowApiKey] = useState(false)
  const [systemToolsOpen, setSystemToolsOpen] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedNotice, setSavedNotice] = useState(false)

  // Quick inline Run tester inside the Playbook modal
  const [testOpen, setTestOpen] = useState(false)
  const [testInput, setTestInput] = useState("Hi, I need help with my order")
  const [testOutput, setTestOutput] = useState<string | null>(null)
  const [testError, setTestError] = useState<string | null>(null)
  const [testing, setTesting] = useState(false)

  const handleSave = async (closeAfter = false) => {
    setSaving(true)
    await saveVfPlaybook(pb)
    onSaved(pb)
    setSaving(false)
    setSavedNotice(true)
    setTimeout(() => setSavedNotice(false), 1800)
    if (closeAfter) onClose()
  }

  const handleProviderChange = (nextProv: VfModelProvider) => {
    const defaultModel = PROVIDER_MODELS[nextProv][0].id
    setPb((prev) => ({ ...prev, provider: nextProv, model: defaultModel }))
  }

  const toggleTool = (tool: string) => {
    setPb((prev) => ({
      ...prev,
      tools: prev.tools.includes(tool)
        ? prev.tools.filter((t) => t !== tool)
        : [...prev.tools, tool],
    }))
  }

  const handleTestRun = async () => {
    setTesting(true)
    setTestError(null)
    setTestOutput(null)
    await saveVfPlaybook(pb)
    onSaved(pb)
    try {
      const res = await fetch("/api/voiceflow/playbook-run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playbookId: pb.id,
          playbookName: pb.name,
          provider: pb.provider,
          model: pb.model,
          customModel: pb.customModel,
          apiKey: pb.apiKey,
          trigger: pb.trigger,
          instructions: pb.instructions,
          userMessage: testInput,
          exitConditions: pb.exitConditions,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setTestError(data.error || "Failed to run playbook")
      } else {
        setTestOutput(data.reply || "(Empty response)")
      }
    } catch (err: any) {
      setTestError(err?.message || "Network error")
    } finally {
      setTesting(false)
    }
  }

  const activeModelLabel =
    pb.model === "custom" && pb.customModel?.trim()
      ? pb.customModel.trim()
      : PROVIDER_MODELS[pb.provider].find((m) => m.id === pb.model)?.label || pb.model

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-zinc-200">
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3 bg-white">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <BookOpen className="h-4 w-4 text-zinc-500 shrink-0" />
            <input
              type="text"
              value={pb.name}
              onChange={(e) => setPb((prev) => ({ ...prev, name: e.target.value }))}
              className="text-sm font-semibold text-zinc-900 bg-transparent border-b border-transparent focus:border-blue-500 focus:outline-none truncate max-w-xs"
            />
            {savedNotice && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                <Check className="h-3 w-3" /> Saved to Supabase
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 relative">
            {/* Model Settings Trigger */}
            <button
              type="button"
              onClick={() => setModelPopoverOpen((o) => !o)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                pb.apiKey
                  ? "border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100"
                  : "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>
                {pb.provider === "openai" ? "OpenAI" : "OpenRouter"} · {activeModelLabel}
              </span>
              <ChevronDown className="h-3.5 w-3.5 opacity-60" />
            </button>

            {/* Model Settings Popover */}
            {modelPopoverOpen && (
              <div className="absolute right-24 top-11 z-50 w-80 rounded-xl border border-zinc-200 bg-white p-4 shadow-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-900">Model Settings</span>
                  <button
                    type="button"
                    onClick={() => setModelPopoverOpen(false)}
                    className="text-zinc-400 hover:text-zinc-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Provider Selector */}
                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                    API Provider
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-zinc-100 p-1">
                    {(["openai", "openrouter"] as const).map((prov) => (
                      <button
                        key={prov}
                        type="button"
                        onClick={() => handleProviderChange(prov)}
                        className={`rounded-md py-1.5 text-xs font-medium transition ${
                          pb.provider === prov
                            ? "bg-white text-zinc-900 shadow-sm"
                            : "text-zinc-600 hover:text-zinc-900"
                        }`}
                      >
                        {prov === "openai" ? "OpenAI API" : "OpenRouter"}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Model Selector */}
                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                    Model
                  </label>
                  <select
                    value={pb.model}
                    onChange={(e) => setPb((prev) => ({ ...prev, model: e.target.value }))}
                    className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none"
                  >
                    {PROVIDER_MODELS[pb.provider].map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                {pb.model === "custom" && (
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                      Custom Model ID
                    </label>
                    <input
                      type="text"
                      value={pb.customModel || ""}
                      onChange={(e) =>
                        setPb((prev) => ({ ...prev, customModel: e.target.value }))
                      }
                      placeholder={
                        pb.provider === "openai"
                          ? "e.g. gpt-4-turbo"
                          : "e.g. anthropic/claude-3.7-sonnet"
                      }
                      className="w-full rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                )}

                {/* API Key Input (Copy & Paste) */}
                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                    {pb.provider === "openai" ? "OpenAI API Key" : "OpenRouter API Key"}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type={showApiKey ? "text" : "password"}
                      value={pb.apiKey || ""}
                      onChange={(e) => setPb((prev) => ({ ...prev, apiKey: e.target.value }))}
                      placeholder={
                        pb.provider === "openai" ? "Paste sk-... key" : "Paste sk-or-... key"
                      }
                      className="flex-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-mono focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey((s) => !s)}
                      className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 hover:bg-zinc-50"
                      title={showApiKey ? "Hide key" : "Show key"}
                    >
                      {showApiKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <p className="mt-1 text-[10px] text-zinc-400">
                    Saved with this playbook in Supabase for live execution.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setModelPopoverOpen(false)
                    handleSave(false)
                  }}
                  className="w-full rounded-lg bg-blue-600 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Apply & Save
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setTestOpen((t) => !t)}
              className="flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Run</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(true)}
              className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              {saving ? "Saving..." : "Save & Close"}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left Main Editor */}
          <div className="flex-1 flex flex-col overflow-y-auto p-6 space-y-5 bg-white">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Trigger
              </label>
              <input
                type="text"
                value={pb.trigger}
                onChange={(e) => setPb((prev) => ({ ...prev, trigger: e.target.value }))}
                placeholder="Describe when this playbook should be used..."
                className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-800 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="flex-1 flex flex-col">
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Instructions
              </label>
              <textarea
                value={pb.instructions}
                onChange={(e) => setPb((prev) => ({ ...prev, instructions: e.target.value }))}
                placeholder="Enter playbook instructions"
                className="flex-1 min-h-[220px] w-full rounded-lg border border-zinc-200 p-3 text-xs leading-relaxed text-zinc-800 focus:border-blue-500 focus:outline-none resize-none"
              />
            </div>

            {/* Inline Quick Run Tester */}
            {testOpen && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-blue-900 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                    Test Playbook ({pb.provider === "openai" ? "OpenAI" : "OpenRouter"})
                  </span>
                  <button
                    type="button"
                    onClick={() => setTestOpen(false)}
                    className="text-zinc-400 hover:text-zinc-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={testInput}
                    onChange={(e) => setTestInput(e.target.value)}
                    placeholder="Enter a sample user message..."
                    className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={testing}
                    onClick={handleTestRun}
                    className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Test
                  </button>
                </div>
                {testError && (
                  <div className="rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs text-red-700">
                    {testError}
                  </div>
                )}
                {testOutput && (
                  <div className="rounded-lg bg-white border border-zinc-200 p-3 text-xs text-zinc-800 whitespace-pre-wrap">
                    {testOutput}
                  </div>
                )}
              </div>
            )}

            {/* Quickstart Templates */}
            <div className="pt-2 border-t border-zinc-100">
              <div className="text-[11px] font-medium text-zinc-500 mb-2">Quickstart</div>
              <div className="flex flex-wrap gap-1.5">
                {QUICKSTARTS.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() =>
                      setPb((prev) => ({
                        ...prev,
                        name: prev.name === "Untitled playbook" ? q.label : prev.name,
                        trigger: q.trigger,
                        instructions: q.instructions,
                      }))
                    }
                    className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 hover:border-zinc-300 transition"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Sidebar: Tools, System tools, Exit conditions */}
          <div className="w-72 shrink-0 border-l border-zinc-200 bg-zinc-50/50 overflow-y-auto p-4 space-y-5">
            {/* Tools */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-zinc-800">Tools</span>
                <span className="text-[11px] text-zinc-400">{pb.tools.length} active</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TOOL_CHIPS.map((tool) => {
                  const active = pb.tools.includes(tool)
                  return (
                    <button
                      key={tool}
                      type="button"
                      onClick={() => toggleTool(tool)}
                      className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                        active
                          ? "border-blue-500 bg-blue-50 text-blue-700"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
                      }`}
                    >
                      {tool}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* System Tools */}
            <div className="border-t border-zinc-200 pt-3">
              <button
                type="button"
                onClick={() => setSystemToolsOpen((o) => !o)}
                className="flex w-full items-center justify-between text-xs font-semibold text-zinc-800 mb-2"
              >
                <span>System tools</span>
                {systemToolsOpen ? (
                  <ChevronUp className="h-3.5 w-3.5 text-zinc-400" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                )}
              </button>
              {systemToolsOpen && (
                <div className="space-y-2">
                  {SYSTEM_TOOL_LABELS.map(({ key, label }) => {
                    const checked = !!pb.systemTools[key]
                    return (
                      <label
                        key={key}
                        className="flex items-center justify-between cursor-pointer text-xs text-zinc-700"
                      >
                        <span>{label}</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          onClick={() =>
                            setPb((prev) => ({
                              ...prev,
                              systemTools: { ...prev.systemTools, [key]: !checked },
                            }))
                          }
                          className={`relative inline-flex h-4.5 w-8 shrink-0 rounded-full transition-colors ${
                            checked ? "bg-blue-600" : "bg-zinc-300"
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                              checked ? "translate-x-4" : "translate-x-0.5"
                            }`}
                          />
                        </button>
                      </label>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Exit Conditions */}
            <div className="border-t border-zinc-200 pt-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-zinc-800">Exit conditions</span>
                <button
                  type="button"
                  onClick={() =>
                    setPb((prev) => ({
                      ...prev,
                      exitConditions: [
                        ...prev.exitConditions,
                        {
                          id: `ec_${Date.now().toString(36)}`,
                          description: `Condition ${prev.exitConditions.length + 1}`,
                        },
                      ],
                    }))
                  }
                  className="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium text-blue-600 hover:bg-blue-50"
                >
                  <Plus className="h-3 w-3" /> Add
                </button>
              </div>
              <div className="space-y-1.5">
                {pb.exitConditions.length === 0 ? (
                  <p className="text-[11px] text-zinc-400">
                    No exit conditions yet. Add one to create a branching port.
                  </p>
                ) : (
                  pb.exitConditions.map((ec, idx) => (
                    <div key={ec.id} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={ec.description}
                        onChange={(e) => {
                          const next = [...pb.exitConditions]
                          next[idx] = { ...ec, description: e.target.value }
                          setPb((prev) => ({ ...prev, exitConditions: next }))
                        }}
                        className="flex-1 rounded border border-zinc-200 bg-white px-2 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPb((prev) => ({
                            ...prev,
                            exitConditions: prev.exitConditions.filter((x) => x.id !== ec.id),
                          }))
                        }
                        className="text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
