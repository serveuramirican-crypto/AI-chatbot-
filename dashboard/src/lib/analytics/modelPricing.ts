/**
 * Approximate per-1M token pricing (USD) for common OpenAI & OpenRouter models.
 * Used to compute live LLM cost estimates in `usage_costs`.
 */
const MODEL_PRICING_PER_1M: Record<string, { input: number; output: number }> = {
  "gpt-4o": { input: 2.5, output: 10.0 },
  "gpt-4o-mini": { input: 0.15, output: 0.6 },
  "gpt-4.1": { input: 2.0, output: 8.0 },
  "gpt-4.1-mini": { input: 0.4, output: 1.6 },
  "gpt-4.1-nano": { input: 0.1, output: 0.4 },
  "o3-mini": { input: 1.1, output: 4.4 },
  "claude-3.5-sonnet": { input: 3.0, output: 15.0 },
  "claude-3.7-sonnet": { input: 3.0, output: 15.0 },
  "claude-3.5-haiku": { input: 0.8, output: 4.0 },
  "gemini-2.0-flash": { input: 0.1, output: 0.4 },
  "gemini-2.5-flash": { input: 0.15, output: 0.6 },
  "gemini-2.5-pro": { input: 1.25, output: 10.0 },
}

export function estimateLlmCostUsd(
  modelId: string,
  promptTokens: number,
  completionTokens: number
): number {
  const normalized = modelId.toLowerCase().split("/").pop() || modelId.toLowerCase()
  let pricing = MODEL_PRICING_PER_1M[normalized]
  if (!pricing) {
    const matchedKey = Object.keys(MODEL_PRICING_PER_1M).find((k) =>
      normalized.includes(k)
    )
    pricing = matchedKey
      ? MODEL_PRICING_PER_1M[matchedKey]
      : { input: 0.25, output: 1.0 }
  }

  const inputCost = (Math.max(0, promptTokens) / 1_000_000) * pricing.input
  const outputCost = (Math.max(0, completionTokens) / 1_000_000) * pricing.output
  return Number((inputCost + outputCost).toFixed(6))
}
