"use client"

import { useState } from 'react';
import { Conversation } from './types';
import { Sparkles, X, Send, Copy, Check, Loader2 } from 'lucide-react';

interface AskAiDrawerProps {
  conversation: Conversation;
  onClose: () => void;
}

const QUICK_PROMPTS = [
  'Summarize what the customer needed and how it went.',
  'Did the AI make any mistakes or miss important info?',
  'Suggest prompt instructions or FAQ entries to improve the AI.',
];

export function AskAiDrawer({ conversation, onClose }: AskAiDrawerProps) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const runAnalysis = async (promptText: string) => {
    setLoading(true);
    setAnswer(null);
    try {
      const res = await fetch('/api/chats/ask-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: conversation.id,
          userName: conversation.user_name,
          question: promptText,
          transcript: (conversation.chat_messages || []).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });
      const data = await res.json();
      setAnswer(data.answer || data.error || 'No analysis returned.');
    } catch {
      setAnswer('Failed to analyze conversation. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!answer) return;
    navigator.clipboard.writeText(answer);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="w-96 shrink-0 bg-[#07080a] border-l border-zinc-800/80 flex flex-col h-full text-zinc-200">
      {/* Header */}
      <div className="h-14 px-4 border-b border-zinc-800/80 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-blue-400" />
          <span className="text-sm font-semibold text-white">Ask AI</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800/70 rounded-md transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="text-xs text-zinc-400 leading-relaxed">
          Analyze <span className="text-zinc-200 font-medium">{conversation.user_name || conversation.id}</span> to spot AI mistakes, review customer issues, and generate prompt or Knowledge Base improvements.
        </div>

        {/* Quick prompts */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Quick Analysis
          </div>
          {QUICK_PROMPTS.map((q, idx) => (
            <button
              key={idx}
              type="button"
              disabled={loading}
              onClick={() => runAnalysis(q)}
              className="w-full text-left px-3 py-2 rounded-lg bg-[#111216] hover:bg-zinc-800/80 border border-zinc-800 text-xs text-zinc-300 transition-colors disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Result */}
        {loading && (
          <div className="flex items-center gap-2 text-xs text-blue-400 py-4">
            <Loader2 className="w-4 h-4 animate-spin" />
            Analyzing transcript...
          </div>
        )}

        {answer && (
          <div className="bg-[#111216] border border-zinc-800 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-blue-400 uppercase tracking-wider">
                AI QA Report
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="text-[11px] text-zinc-400 hover:text-white flex items-center gap-1"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div dir="auto" className="text-xs text-zinc-200 whitespace-pre-wrap leading-relaxed">
              {answer}
            </div>
          </div>
        )}
      </div>

      {/* Custom question input */}
      <div className="p-3 border-t border-zinc-800/80">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim() && !loading) {
              runAnalysis(question.trim());
              setQuestion('');
            }
          }}
          className="flex items-center gap-2 bg-[#111216] border border-zinc-800 rounded-xl px-3 py-2 focus-within:border-blue-500/60"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask anything about this chat..."
            className="flex-1 bg-transparent text-xs text-white placeholder:text-zinc-500 outline-none"
          />
          <button
            type="submit"
            disabled={!question.trim() || loading}
            className="p-1.5 bg-[#1a6be0] disabled:bg-zinc-800 disabled:text-zinc-600 text-white rounded-lg transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}
