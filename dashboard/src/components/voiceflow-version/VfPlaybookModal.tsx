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
  RotateCcw,
} from "lucide-react"
import type {
  VfModelProvider,
  VfPlaybook,
  VfPlaybookExitCondition,
  VfSystemToolKey,
} from "@/types/voiceflow"
import type { ShopifyCapabilityId } from "@/lib/shopify-agent-tools"
import {
  DEFAULT_SHOPIFY_CAPABILITIES,
  DEFAULT_SYSTEM_TOOL_CONFIGS,
  PROVIDER_MODELS,
  saveVfPlaybook,
} from "@/lib/voiceflow/vfPlaybookStore"
import { parseCartProposal } from "@/lib/workflowHelpers"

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

const SYSTEM_TOOL_LABELS: { key: VfSystemToolKey; label: string }[] = [
  { key: "knowledge_base", label: "Knowledge base" },
  { key: "buttons", label: "Buttons" },
  { key: "cards", label: "Cards" },
  { key: "carousels", label: "Carousels" },
  { key: "web_search", label: "Web search" },
  { key: "end", label: "End" },
]

const SHOPIFY_CAPABILITY_LABELS: {
  id: ShopifyCapabilityId
  label: string
  templateTrigger: string
  templateInstructions: string
}[] = [
  {
    id: "shopify_product_search",
    label: "Shopify Product Search & Compare",
    templateTrigger:
      "User wants to search for products, view product details, or compare two or more items",
    templateInstructions:
      "You are a Shopify Product Search & Comparison specialist.\n1. Use `search_shopify_products` to find matching items by keyword, category, color, or max price.\n2. Use `get_shopify_product_details` when the user asks about a specific product.\n3. Use `compare_shopify_products` when comparing 2–4 products (prices, variants, features).\nAlways present real store data only and never invent prices or variants.",
  },
  {
    id: "shopify_inventory",
    label: "Shopify Live Inventory",
    templateTrigger:
      "User asks if a product or variant (size/color) is currently in stock or available",
    templateInstructions:
      "You are a Shopify Live Inventory specialist.\n1. Identify the product/variant the user is asking about (use `search_shopify_products` or `get_shopify_product_details` first if you need the `variant_id`).\n2. Call `check_shopify_inventory` with the exact `variant_id` to verify live stock count and availability.\n3. Report exact stock availability clearly and suggest available alternatives if out of stock.",
  },
  {
    id: "shopify_cart_checkout",
    label: "Shopify Cart & Checkout",
    templateTrigger:
      "User wants to add, update, remove items in their cart, or proceed to checkout",
    templateInstructions:
      "You are a Shopify Cart & Checkout assistant.\n1. Confirm the exact product, variant (size/color), and quantity the user wants.\n2. Call `propose_cart_action` with `cart:add`, `cart:update`, `cart:remove`, `cart:clear`, or `checkout:redirect`.\n3. Include the returned `<cart_proposal>...</cart_proposal>` tag verbatim in your response so the user can confirm and proceed to checkout.",
  },
  {
    id: "shopify_order_tracking",
    label: "Shopify Order Tracking",
    templateTrigger:
      "User asks about their order status, shipping progress, or tracking number",
    templateInstructions:
      "You are a Shopify Order Tracking specialist.\n1. Ask for the customer's order number (e.g. #1001) and email address if not already provided.\n2. Call `lookup_verified_order` to retrieve verified order status, fulfillment, and tracking details.\n3. Summarize the status clearly and politely without exposing sensitive details.",
  },
  {
    id: "shopify_return_requests",
    label: "Shopify Return Requests",
    templateTrigger:
      "User wants to return a product, exchange an item, or request a refund for an order",
    templateInstructions:
      "You are a Shopify Return Requests specialist.\n1. Ask for the order number, item(s) to return, and reason for the return.\n2. Verify the order if needed and call `create_return_request` to log the return in the system.\n3. Confirm the return request reference and explain the next steps clearly.",
  },
  {
    id: "shopify_support_tickets",
    label: "Shopify Support Tickets",
    templateTrigger:
      "User reports an issue or inquiry that needs a formal support ticket for follow-up",
    templateInstructions:
      "You are a Shopify Support Ticket specialist.\n1. Gather the customer's name/email, order number (if applicable), and a clear summary of their issue.\n2. Call `create_support_ticket` to log the ticket.\n3. Share the confirmation with the customer and let them know when to expect a reply.",
  },
  {
    id: "shopify_human_handoff",
    label: "Human Support Escalation",
    templateTrigger:
      "User explicitly asks to speak to a human agent or has a complex issue requiring human review",
    templateInstructions:
      "You are a Human Support Escalation assistant.\n1. Briefly summarize the user's request and collect any missing contact details.\n2. Call `escalate_to_human` with a clear reason and summary.\n3. Inform the customer politely that a live support specialist will take over shortly.",
  },
]

const QUICKSTARTS: {
  label: string
  trigger: string
  instructions: string
  enableShopify?: ShopifyCapabilityId[]
}[] = [
  {
    label: "Shopify Shopping & Cart",
    trigger:
      "User wants to search products, compare items, check stock/prices, add to cart, or go to checkout",
    instructions:
      "You are a helpful Shopify shopping assistant.\n1. Use `search_shopify_products` and `compare_shopify_products` to find and compare real store products.\n2. Use `check_shopify_inventory` to confirm live stock and pricing.\n3. When the user wants to buy or add an item, use `propose_cart_action` (`cart:add` or `checkout:redirect`) so they can confirm and proceed to checkout.",
    enableShopify: [
      "shopify_product_search",
      "shopify_inventory",
      "shopify_cart_checkout",
    ],
  },
  {
    label: "Shopify Orders & Returns",
    trigger: "User wants to track an order or request a return/refund",
    instructions:
      "You are a Shopify order & returns specialist.\n1. Ask for the order number and email/verification if needed, then call `lookup_verified_order`.\n2. If the user wants to return an item, collect the reason and call `create_return_request`.",
    enableShopify: ["shopify_order_tracking", "shopify_return_requests"],
  },
  {
    label: "Shopify Support",
    trigger: "User needs customer support, a ticket created, or a live human agent",
    instructions:
      "You are a Shopify customer support specialist.\n1. Help resolve the customer's question.\n2. Create a support ticket with `create_support_ticket` when follow-up is needed.\n3. Use `escalate_to_human` when the user asks for a live agent.",
    enableShopify: ["shopify_support_tickets", "shopify_human_handoff"],
  },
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

  // Popover state for System Tools & Exit Conditions (Screenshots 1-6)
  const [activeToolKey, setActiveToolKey] = useState<VfSystemToolKey | null>(null)
  const [activeExitId, setActiveExitId] = useState<string | null>(null)
  const [advQueryOpen, setAdvQueryOpen] = useState(false)
  const [reqVarsOpen, setReqVarsOpen] = useState(false)
  const [exitMsgsOpen, setExitMsgsOpen] = useState(false)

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
          systemTools: pb.systemTools,
          systemToolConfigs: pb.systemToolConfigs,
          tools: pb.tools,
          shopifyCapabilities: pb.shopifyCapabilities,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setTestError(data.error || "Failed to run playbook")
      } else {
        const { text: cleanReply, cartProposal } = parseCartProposal(data.reply || "")
        const toolBadge =
          Array.isArray(data.toolCallsExecuted) && data.toolCallsExecuted.length > 0
            ? `[Tools used: ${data.toolCallsExecuted.join(", ")}]\n\n`
            : ""
        const cartLine = cartProposal
          ? `\n\n[Cart Action: ${cartProposal.action} · ${cartProposal.productTitle}${cartProposal.price ? ` (${cartProposal.price} ${cartProposal.currencyCode || ""})` : ""}]`
          : ""
        setTestOutput(`${toolBadge}${cleanReply || "(Empty response)"}${cartLine}`)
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

  const activeExit = activeExitId
    ? pb.exitConditions.find((ec) => ec.id === activeExitId) ?? null
    : null

  const updateExit = (id: string, patch: Partial<VfPlaybookExitCondition>) => {
    setPb((prev) => ({
      ...prev,
      exitConditions: prev.exitConditions.map((ec) =>
        ec.id === id ? { ...ec, ...patch } : ec
      ),
    }))
  }

  const activeToolConfig = activeToolKey
    ? pb.systemToolConfigs?.[activeToolKey] ?? DEFAULT_SYSTEM_TOOL_CONFIGS[activeToolKey]
    : null

  const updateToolConfig = (
    key: VfSystemToolKey,
    patch: Partial<(typeof DEFAULT_SYSTEM_TOOL_CONFIGS)[VfSystemToolKey]>
  ) => {
    setPb((prev) => ({
      ...prev,
      systemToolConfigs: {
        ...(prev.systemToolConfigs ?? DEFAULT_SYSTEM_TOOL_CONFIGS),
        [key]: {
          ...(prev.systemToolConfigs?.[key] ?? DEFAULT_SYSTEM_TOOL_CONFIGS[key]),
          ...patch,
        },
      },
    }))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="relative flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-zinc-200">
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
        <div className="relative flex flex-1 overflow-hidden">
          {/* Left Main Editor */}
          <div
            onClick={() => {
              setActiveToolKey(null)
              setActiveExitId(null)
            }}
            className="flex-1 flex flex-col overflow-y-auto p-6 space-y-5 bg-white"
          >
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
                        tools: q.enableShopify
                          ? Array.from(new Set([...prev.tools, "Shopify"]))
                          : prev.tools,
                        shopifyCapabilities: q.enableShopify
                          ? q.enableShopify
                          : prev.shopifyCapabilities,
                      }))
                    }
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      q.enableShopify
                        ? "border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100"
                        : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 hover:border-zinc-300"
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Floating Popover for Active System Tool (Screenshots 2-6) */}
          {activeToolKey && activeToolConfig && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-[19rem] top-28 z-40 w-80 rounded-2xl border border-zinc-200 bg-white shadow-2xl overflow-hidden"
            >
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-800">Trigger</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateToolConfig(activeToolKey, {
                          trigger: DEFAULT_SYSTEM_TOOL_CONFIGS[activeToolKey].trigger,
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveToolKey(null)}
                      className="text-zinc-400 hover:text-zinc-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <textarea
                  rows={activeToolKey === "end" ? 6 : 4}
                  value={activeToolConfig.trigger}
                  onChange={(e) =>
                    updateToolConfig(activeToolKey, { trigger: e.target.value })
                  }
                  className="w-full rounded-xl border border-zinc-200 p-2.5 text-xs leading-relaxed text-zinc-800 focus:border-blue-500 focus:outline-none resize-none"
                />
              </div>

              {activeToolKey === "knowledge_base" && (
                <div className="border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={() => setAdvQueryOpen((o) => !o)}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    <span>Advanced query settings</span>
                    {advQueryOpen ? (
                      <ChevronUp className="h-3.5 w-3.5 text-zinc-400" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                    )}
                  </button>
                  {advQueryOpen && (
                    <div className="px-4 pb-3 space-y-2">
                      <label className="block text-[11px] text-zinc-500">
                        Max knowledge chunks
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={activeToolConfig.maxChunks ?? 5}
                        onChange={(e) =>
                          updateToolConfig("knowledge_base", {
                            maxChunks: Number(e.target.value) || 5,
                          })
                        }
                        className="w-full rounded-lg border border-zinc-200 px-2.5 py-1 text-xs"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Messages section */}
              <div className="border-t border-zinc-100 px-4 py-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-700">Messages</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateToolConfig(activeToolKey, {
                        messages: [...(activeToolConfig.messages ?? []), ""],
                      })
                    }
                    className="text-zinc-500 hover:text-blue-600 p-0.5"
                    title="Add message"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                {(activeToolConfig.messages ?? []).length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {(activeToolConfig.messages ?? []).map((msg, i) => (
                      <div key={i} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={msg}
                          onChange={(e) => {
                            const next = [...(activeToolConfig.messages ?? [])]
                            next[i] = e.target.value
                            updateToolConfig(activeToolKey, { messages: next })
                          }}
                          placeholder="Optional tool message..."
                          className="flex-1 rounded-md border border-zinc-200 px-2 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateToolConfig(activeToolKey, {
                              messages: (activeToolConfig.messages ?? []).filter(
                                (_, idx) => idx !== i
                              ),
                            })
                          }
                          className="text-zinc-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {activeToolKey === "knowledge_base" && (
                <div className="border-t border-zinc-100 px-4 py-2.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-700">Show source URL(s)</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!!activeToolConfig.showSourceUrls}
                    onClick={() =>
                      updateToolConfig("knowledge_base", {
                        showSourceUrls: !activeToolConfig.showSourceUrls,
                      })
                    }
                    className={`relative inline-flex h-4.5 w-8 shrink-0 rounded-full transition-colors ${
                      activeToolConfig.showSourceUrls ? "bg-blue-600" : "bg-zinc-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                        activeToolConfig.showSourceUrls ? "translate-x-4" : "translate-x-0.5"
                      }`}
                    />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Floating Popover for Active Exit Condition (Screenshot 1) */}
          {activeExit && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-[19rem] bottom-6 z-40 w-80 rounded-2xl border border-zinc-200 bg-white shadow-2xl overflow-hidden"
            >
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-zinc-800">Name</label>
                  <button
                    type="button"
                    onClick={() => setActiveExitId(null)}
                    className="text-zinc-400 hover:text-zinc-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={activeExit.name ?? ""}
                  onChange={(e) => updateExit(activeExit.id, { name: e.target.value })}
                  placeholder="Enter exit condition name"
                  className="w-full rounded-xl border border-blue-500 px-3 py-2 text-xs text-zinc-800 focus:outline-none ring-2 ring-blue-500/15"
                />

                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1.5">
                    Exit when
                  </label>
                  <textarea
                    rows={4}
                    value={activeExit.description}
                    onChange={(e) =>
                      updateExit(activeExit.id, { description: e.target.value })
                    }
                    placeholder="Describe the conditions under which to take this exit..."
                    className="w-full rounded-xl border border-zinc-200 p-2.5 text-xs leading-relaxed text-zinc-800 focus:border-blue-500 focus:outline-none resize-none"
                  />
                </div>
              </div>

              {/* Required variables */}
              <div className="border-t border-zinc-100 px-4 py-2.5">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setReqVarsOpen((o) => !o)}
                    className="text-xs font-medium text-zinc-700"
                  >
                    Required variables
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReqVarsOpen(true)
                      updateExit(activeExit.id, {
                        requiredVariables: [...(activeExit.requiredVariables ?? []), ""],
                      })
                    }}
                    className="text-zinc-500 hover:text-blue-600 p-0.5"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                {(reqVarsOpen || (activeExit.requiredVariables ?? []).length > 0) && (
                  <div className="mt-2 space-y-1.5">
                    {(activeExit.requiredVariables ?? []).map((rv, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={rv}
                          onChange={(e) => {
                            const next = [...(activeExit.requiredVariables ?? [])]
                            next[idx] = e.target.value
                            updateExit(activeExit.id, { requiredVariables: next })
                          }}
                          placeholder="variable_name"
                          className="flex-1 rounded-md border border-zinc-200 px-2 py-1 text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateExit(activeExit.id, {
                              requiredVariables: (activeExit.requiredVariables ?? []).filter(
                                (_, i) => i !== idx
                              ),
                            })
                          }
                          className="text-zinc-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Messages */}
              <div className="border-t border-zinc-100 px-4 py-2.5">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setExitMsgsOpen((o) => !o)}
                    className="text-xs font-medium text-zinc-700"
                  >
                    Messages
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExitMsgsOpen(true)
                      updateExit(activeExit.id, {
                        messages: [...(activeExit.messages ?? []), ""],
                      })
                    }}
                    className="text-zinc-500 hover:text-blue-600 p-0.5"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                {(exitMsgsOpen || (activeExit.messages ?? []).length > 0) && (
                  <div className="mt-2 space-y-1.5">
                    {(activeExit.messages ?? []).map((m, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={m}
                          onChange={(e) => {
                            const next = [...(activeExit.messages ?? [])]
                            next[idx] = e.target.value
                            updateExit(activeExit.id, { messages: next })
                          }}
                          placeholder="Message when exiting..."
                          className="flex-1 rounded-md border border-zinc-200 px-2 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateExit(activeExit.id, {
                              messages: (activeExit.messages ?? []).filter((_, i) => i !== idx),
                            })
                          }
                          className="text-zinc-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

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

              {/* Granular Shopify Capabilities when Shopify tool is active */}
              {pb.tools.includes("Shopify") && (
                <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5 space-y-1.5">
                  <div className="text-[11px] font-semibold text-emerald-900">
                    Shopify Capabilities
                  </div>
                  {SHOPIFY_CAPABILITY_LABELS.map((cap) => {
                    const activeCaps =
                      pb.shopifyCapabilities ?? DEFAULT_SHOPIFY_CAPABILITIES
                    const checked = activeCaps.includes(cap.id)
                    return (
                      <div
                        key={cap.id}
                        className="flex items-center justify-between gap-1.5 text-[11px] text-emerald-950"
                      >
                        <label className="flex items-center gap-2 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = checked
                                ? activeCaps.filter((c) => c !== cap.id)
                                : [...activeCaps, cap.id]
                              setPb((prev) => ({ ...prev, shopifyCapabilities: next }))
                            }}
                            className="rounded border-emerald-300 text-emerald-600 shrink-0"
                          />
                          <span className="truncate">{cap.label}</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const nextCaps = checked
                              ? activeCaps
                              : [...activeCaps, cap.id]
                            setPb((prev) => ({
                              ...prev,
                              name:
                                prev.name === "Untitled playbook" ? cap.label : prev.name,
                              trigger: cap.templateTrigger,
                              instructions: cap.templateInstructions,
                              shopifyCapabilities: nextCaps,
                            }))
                          }}
                          title="Fill Trigger & Instructions with this template"
                          className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800 hover:bg-emerald-200 transition"
                        >
                          Template
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* System Tools (clickable rows opening Screenshots 2-6 popover) */}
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
                <div className="space-y-1">
                  {SYSTEM_TOOL_LABELS.map(({ key, label }) => {
                    const checked = !!pb.systemTools[key]
                    const isRowActive = activeToolKey === key
                    return (
                      <div
                        key={key}
                        onClick={() => {
                          setActiveExitId(null)
                          setActiveToolKey(isRowActive ? null : key)
                        }}
                        className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-xs cursor-pointer transition ${
                          isRowActive
                            ? "bg-blue-600 text-white"
                            : "text-zinc-700 hover:bg-zinc-200/70"
                        }`}
                      >
                        <span className="font-medium">{label}</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          onClick={(e) => {
                            e.stopPropagation()
                            setPb((prev) => ({
                              ...prev,
                              systemTools: { ...prev.systemTools, [key]: !checked },
                            }))
                          }}
                          className={`relative inline-flex h-4.5 w-8 shrink-0 rounded-full transition-colors ${
                            checked
                              ? isRowActive
                                ? "bg-blue-400"
                                : "bg-blue-600"
                              : "bg-zinc-300"
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                              checked ? "translate-x-4" : "translate-x-0.5"
                            }`}
                          />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Exit Conditions (clickable rows opening Screenshot 1 popover) */}
            <div className="border-t border-zinc-200 pt-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-zinc-800">Exit conditions</span>
                <button
                  type="button"
                  onClick={() => {
                    const newId = `ec_${Date.now().toString(36)}`
                    const newEc: VfPlaybookExitCondition = {
                      id: newId,
                      name: "",
                      description: "",
                      requiredVariables: [],
                      messages: [],
                    }
                    setPb((prev) => ({
                      ...prev,
                      exitConditions: [...prev.exitConditions, newEc],
                    }))
                    setActiveToolKey(null)
                    setActiveExitId(newId)
                  }}
                  className="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium text-blue-600 hover:bg-blue-50"
                >
                  <Plus className="h-3 w-3" /> Add
                </button>
              </div>
              <div className="space-y-1">
                {pb.exitConditions.length === 0 ? (
                  <p className="text-[11px] text-zinc-400">
                    No exit conditions yet. Click + Add to create one.
                  </p>
                ) : (
                  pb.exitConditions.map((ec, idx) => {
                    const isRowActive = activeExitId === ec.id
                    const displayLabel =
                      ec.name?.trim() || ec.description?.trim() || `Exit condition ${idx + 1}`
                    return (
                      <div
                        key={ec.id}
                        onClick={() => {
                          setActiveToolKey(null)
                          setActiveExitId(isRowActive ? null : ec.id)
                        }}
                        className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-xs cursor-pointer transition ${
                          isRowActive
                            ? "bg-blue-600 text-white"
                            : "text-zinc-700 hover:bg-zinc-200/70"
                        }`}
                      >
                        <span className="truncate font-medium">{displayLabel}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            if (activeExitId === ec.id) setActiveExitId(null)
                            setPb((prev) => ({
                              ...prev,
                              exitConditions: prev.exitConditions.filter((x) => x.id !== ec.id),
                            }))
                          }}
                          className={`p-0.5 ${
                            isRowActive
                              ? "text-white/80 hover:text-white"
                              : "text-zinc-400 hover:text-red-500"
                          }`}
                          title="Delete exit condition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
