"use client"

import { useState } from 'react';
import { Send, Paperclip, Mic, Sparkles, Shield, Bot, CheckCircle2 } from 'lucide-react';
import { ConversationStatus } from './types';

interface ChatInputProps {
  isTakenOver: boolean;
  status?: ConversationStatus;
  onTakeOverToggle: () => void;
  onStatusChange?: (status: ConversationStatus) => void;
  onSendMessage: (content: string) => void;
}

export function ChatInput({
  isTakenOver,
  status,
  onTakeOverToggle,
  onStatusChange,
  onSendMessage,
}: ChatInputProps) {
  const [message, setMessage] = useState('');

  const handleSend = () => {
    if (message.trim()) {
      onSendMessage(message);
      setMessage('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const isResolved = status === 'resolved' || status === 'closed';

  return (
    <div className="bg-[#0c0d10] border-t border-zinc-800/80 px-6 py-4 shrink-0">
      <div className="max-w-4xl mx-auto">
        {!isTakenOver ? (
          <div className="flex items-center justify-between gap-3 bg-[#111216] border border-zinc-800 rounded-xl px-4 py-2.5">
            <div className="flex items-center gap-2.5 text-zinc-500 text-sm">
              <Bot className="w-4 h-4 text-blue-400/70 shrink-0" />
              <span>Chat is assigned to AI</span>
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden sm:flex items-center gap-1 text-zinc-600 mr-1">
                <span className="p-1.5"><Sparkles className="w-4 h-4" /></span>
                <span className="p-1.5"><Paperclip className="w-4 h-4" /></span>
                <span className="p-1.5"><Mic className="w-4 h-4" /></span>
              </div>
              <button
                type="button"
                onClick={onTakeOverToggle}
                className="px-3.5 py-1.5 bg-[#1a6be0] hover:bg-blue-600 text-white text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
              >
                <Shield className="w-3.5 h-3.5" />
                Take over chat
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs text-orange-400 font-medium flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                Human takeover active — AI responses are paused
              </span>
              <div className="flex items-center gap-3">
                {onStatusChange && !isResolved && (
                  <button
                    type="button"
                    onClick={() => onStatusChange('resolved')}
                    className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1 transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Mark resolved
                  </button>
                )}
                <button
                  type="button"
                  onClick={onTakeOverToggle}
                  className="text-xs text-zinc-400 hover:text-white underline transition-colors"
                >
                  Hand back to AI
                </button>
              </div>
            </div>

            <div className="flex items-end gap-2 bg-[#14161b] p-2 rounded-xl border border-zinc-800 focus-within:border-blue-500/60 transition-colors">
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                dir="auto"
                placeholder="Reply to customer as a human agent..."
                className="w-full max-h-32 min-h-[40px] bg-transparent text-white placeholder:text-zinc-500 resize-none outline-none py-2 px-2.5 text-sm leading-relaxed"
                rows={1}
              />
              <button
                type="button"
                onClick={handleSend}
                disabled={!message.trim()}
                className="p-2.5 bg-[#1a6be0] disabled:bg-zinc-800 disabled:text-zinc-600 hover:bg-blue-600 text-white rounded-lg transition-colors shrink-0 flex items-center justify-center"
                title="Send reply"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
