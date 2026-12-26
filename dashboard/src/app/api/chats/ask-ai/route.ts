import { NextRequest, NextResponse } from 'next/server'
import { generateText } from 'ai'
import { createOpenAI } from '@ai-sdk/openai'
import { createAnthropic } from '@ai-sdk/anthropic'
import { createOpenRouter } from '@openrouter/ai-sdk-provider'
import { getSupabaseAdmin, supabaseServer } from '@/lib/supabase-server'

export async function POST(req: NextRequest) {
  try {
    const { question, transcript, userName } = await req.json()

    if (!Array.isArray(transcript) || transcript.length === 0) {
      return NextResponse.json(
        { error: 'A conversation transcript is required.' },
        { status: 400 }
      )
    }

    const db = getSupabaseAdmin() || supabaseServer
    const { data: settings } = await db
      .from('widget_settings')
      .select('api_provider, api_key, openrouter_api_key, ai_model')
      .limit(1)
      .maybeSingle()

    const provider = settings?.api_provider || 'openrouter'
    let apiKey =
      settings?.api_key ||
      settings?.openrouter_api_key ||
      process.env.OPENROUTER_API_KEY ||
      process.env.OPENAI_API_KEY ||
      process.env.ANTHROPIC_API_KEY

    if (!apiKey) {
      return NextResponse.json(
        {
          answer:
            'No LLM API key is configured in widget settings or environment variables. Add an OpenRouter, OpenAI, or Anthropic API key to enable Ask AI analysis.',
        },
        { status: 200 }
      )
    }

    const modelName = settings?.ai_model || 'openai/gpt-4o-mini'
    let modelProvider: any
    if (provider === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
      modelProvider = createAnthropic({ apiKey })(modelName)
    } else if (provider === 'openai' && process.env.OPENAI_API_KEY) {
      modelProvider = createOpenAI({ apiKey })(modelName)
    } else {
      modelProvider = createOpenRouter({ apiKey })(modelName)
    }

    const formattedTranscript = transcript
      .map((m: any) => `[${m.role?.toUpperCase() || 'MSG'}]: ${m.content || ''}`)
      .join('\n')

    const userPrompt =
      question?.trim() ||
      'Summarize the customer issue, evaluate whether the AI agent answered accurately, and suggest any instruction or Knowledge Base improvements.'

    const { text } = await generateText({
      model: modelProvider,
      system: `You are an expert AI Support QA Analyst reviewing a customer-support chat transcript for "${userName || 'Visitor'}".
Be concise, actionable, and structured with clear headings:
- **Summary**: What the customer wanted.
- **AI Performance**: Did the AI answer accurately and helpfully? Note any mistakes, hallucinations, or missed options.
- **Suggested Improvements**: Concrete prompt instruction or Knowledge Base / FAQ additions if needed.
Respond in the same language as the user's question (English, French, or Arabic).`,
      prompt: `TRANSCRIPT:\n${formattedTranscript}\n\nADMIN QUESTION:\n${userPrompt}`,
    })

    return NextResponse.json({ answer: text })
  } catch (err: any) {
    console.error('[POST /api/chats/ask-ai] error:', err)
    return NextResponse.json(
      { error: err?.message || 'Ask AI analysis failed' },
      { status: 500 }
    )
  }
}
