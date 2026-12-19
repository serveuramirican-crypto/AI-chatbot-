import { NextResponse } from "next/server"
import { supabaseServer } from "@/lib/supabase-server"

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const {
      playbookId,
      playbookName: reqPlaybookName,
      provider: reqProvider,
      model: reqModel,
      customModel: reqCustomModel,
      apiKey: reqApiKey,
      trigger,
      instructions,
      userMessage,
      variables,
      exitConditions,
      systemTools,
      systemToolConfigs,
      subPlaybooks,
    } = body

    let provider: "openai" | "openrouter" =
      reqProvider === "openrouter" ? "openrouter" : "openai"
    let model: string =
      reqModel === "custom" && reqCustomModel?.trim()
        ? reqCustomModel.trim()
        : reqModel || "gpt-4o-mini"
    let apiKey: string = (reqApiKey || "").trim()
    let finalInstructions: string = instructions || ""
    let finalTrigger: string = trigger || ""
    let finalName: string = reqPlaybookName || ""

    // Look up persisted playbook in Supabase `agents` if needed
    if (playbookId) {
      const { data: row } = await supabaseServer
        .from("agents")
        .select("*")
        .eq("id", playbookId)
        .maybeSingle()

      if (row) {
        if (!finalName && row.title) finalName = row.title
        if (!finalInstructions) finalInstructions = row.instructions || ""
        const kb = (row.knowledge_base && typeof row.knowledge_base === "object"
          ? row.knowledge_base
          : {}) as Record<string, any>
        if (!finalTrigger && kb.trigger) finalTrigger = kb.trigger
        if (!apiKey && row.api_key) apiKey = row.api_key
        if (!reqProvider && kb.provider) {
          provider = kb.provider === "openrouter" ? "openrouter" : "openai"
        }
        if (!reqModel && row.model_id) {
          const [, ...rest] = String(row.model_id).split(":")
          const parsedModel = rest.join(":")
          model =
            parsedModel === "custom" && row.custom_model_id
              ? row.custom_model_id
              : parsedModel || model
        }
      }
    }

    // Fallback to environment variables if no key was pasted on the playbook
    if (!apiKey) {
      apiKey =
        provider === "openai"
          ? process.env.OPENAI_API_KEY || ""
          : process.env.OPENROUTER_API_KEY || ""
    }

    if (!apiKey) {
      return NextResponse.json(
        {
          error: `No ${provider === "openai" ? "OpenAI" : "OpenRouter"} API key configured. Open the Playbook's Model Settings and paste your API key.`,
        },
        { status: 400 }
      )
    }

    const varSummary =
      variables && Object.keys(variables).length > 0
        ? Object.entries(variables)
            .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`)
            .join("\n")
        : "(none)"

    const exitDesc =
      Array.isArray(exitConditions) && exitConditions.length > 0
        ? `\n\nAvailable exit conditions:\n${exitConditions
            .map((e: any, i: number) => {
              const title = e.name?.trim() || `Exit ${i + 1}`
              const cond = e.description?.trim() || e.label || ""
              const req =
                Array.isArray(e.requiredVariables) && e.requiredVariables.length > 0
                  ? ` (Required variables: ${e.requiredVariables.join(", ")})`
                  : ""
              return `${i + 1}. ${title}: ${cond}${req}`
            })
            .join("\n")}`
        : ""

    const enabledToolsDesc =
      systemTools && typeof systemTools === "object"
        ? Object.entries(systemTools)
            .filter(([, enabled]) => Boolean(enabled))
            .map(([key]) => {
              const trig = systemToolConfigs?.[key]?.trigger
              return trig ? `- ${key}: ${trig}` : `- ${key}`
            })
            .join("\n")
        : ""

    const crewSection =
      Array.isArray(subPlaybooks) && subPlaybooks.length > 0
        ? [
            "### CREW ORCHESTRATION MODE",
            `You are the Root Playbook ("${finalName || "Root"}").`,
            "If the user's message matches a Sub-Playbook's Trigger below, seamlessly adopt that Sub-Playbook's instructions to respond. Otherwise, handle the conversation with the Root Playbook's instructions.",
            "Available Sub-Playbooks:",
            ...subPlaybooks.map(
              (sp: any, i: number) =>
                `${i + 1}. Name: "${sp.name}"\n   Trigger (use when): ${sp.trigger || "(general)"}\n   Instructions: ${sp.instructions || "(none)"}`
            ),
          ].join("\n")
        : ""

    const systemPrompt = [
      finalName ? `Playbook name / role: ${finalName}` : "",
      finalTrigger ? `Trigger context: ${finalTrigger}` : "",
      finalInstructions || "You are a helpful AI assistant.",
      crewSection,
      enabledToolsDesc ? `Enabled system tools:\n${enabledToolsDesc}` : "",
      `Current workflow variables:\n${varSummary}`,
      exitDesc,
    ]
      .filter(Boolean)
      .join("\n\n")

    const endpoint =
      provider === "openai"
        ? "https://api.openai.com/v1/chat/completions"
        : "https://openrouter.ai/api/v1/chat/completions"

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    }
    if (provider === "openrouter") {
      headers["HTTP-Referer"] = "https://ai-chatbot.app"
      headers["X-Title"] = "Voiceflow Version Playbook"
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage || "Begin." },
        ],
        temperature: 0.3,
        max_tokens: 700,
      }),
    })

    if (!response.ok) {
      const errText = await response.text()
      return NextResponse.json(
        { error: `${provider.toUpperCase()} error (${response.status}): ${errText.slice(0, 200)}` },
        { status: response.status }
      )
    }

    const data = await response.json()
    const reply = data?.choices?.[0]?.message?.content?.trim() || ""
    return NextResponse.json({ reply, model, provider })
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to execute playbook" },
      { status: 500 }
    )
  }
}
