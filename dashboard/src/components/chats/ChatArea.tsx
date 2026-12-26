"use client"

import { useEffect, useRef } from 'react';
import { Conversation, ChatMessage, ProductRecommendation, MessageFeedback } from './types';
import {
  Bot,
  ShieldAlert,
  ExternalLink,
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
} from 'lucide-react';

interface ChatAreaProps {
  conversation: Conversation;
  onRateMessage?: (messageId: string, feedback: MessageFeedback) => void;
}

export function ChatArea({ conversation, onRateMessage }: ChatAreaProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  const messages = [...(conversation.chat_messages || [])].sort((a, b) => {
    const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
    const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
    return (isNaN(timeA) ? 0 : timeA) - (isNaN(timeB) ? 0 : timeB);
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversation.id, messages.length]);

  if (messages.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-[#0c0d10] text-zinc-400 p-8">
        <MessageSquare className="w-8 h-8 text-zinc-500 mb-3" />
        <p className="text-sm font-semibold text-zinc-200">No messages in this conversation yet</p>
        <p className="text-xs text-zinc-500 mt-1">New interactions will appear here in real time.</p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6 bg-[#0c0d10] text-zinc-200">
      <div className="max-w-4xl mx-auto space-y-5">
        {messages.map((msg, index) => (
          <MessageBubble
            key={msg.id || `msg-${index}`}
            message={msg}
            onRateMessage={onRateMessage}
          />
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}

function parseMessageContent(content: string): { cleanText: string; options: string[] } {
  if (!content) return { cleanText: '', options: [] };

  let text = content;
  const options: string[] = [];

  const optionsMatch = text.match(/<options>\s*(\[[\s\S]*?\])\s*<\/options>/);
  if (optionsMatch) {
    try {
      const parsed = JSON.parse(optionsMatch[1]);
      if (Array.isArray(parsed)) {
        parsed.forEach((opt: any) => {
          if (typeof opt === 'string' && opt.trim()) options.push(opt.trim());
        });
      }
    } catch {}
    text = text.replace(/\s*<options>\s*\[[\s\S]*?\]\s*<\/options>/g, '').trimEnd();
  }

  const btnRegex = /\[BUTTON\](.*?)\[\/BUTTON\]/g;
  let match;
  while ((match = btnRegex.exec(text)) !== null) {
    if (match[1]?.trim()) options.push(match[1].trim());
  }
  text = text.replace(/\[BUTTON\](.*?)\[\/BUTTON\]/g, '').trim();

  return { cleanText: text, options };
}

function formatProductPrice(price: number | string | undefined | null): string {
  if (price === undefined || price === null) return '';
  if (typeof price === 'number') return `$${price.toFixed(2)}`;
  return String(price);
}

function getNormalizedProducts(
  products: ProductRecommendation[] | string | undefined | null
): ProductRecommendation[] {
  if (!products) return [];
  if (Array.isArray(products)) return products;
  if (typeof products === 'string') {
    try {
      const parsed = JSON.parse(products);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return [];
}

function MessageBubble({
  message,
  onRateMessage,
}: {
  message: ChatMessage;
  onRateMessage?: (messageId: string, feedback: MessageFeedback) => void;
}) {
  const isUser = message.role === 'user';
  const isAdmin = message.role === 'admin';
  const isAi = !isUser && !isAdmin;

  const { cleanText, options } = parseMessageContent(message.content || '');
  const productsList = getNormalizedProducts(message.products);

  const timestampString = (() => {
    if (!message.created_at) return '';
    const d = new Date(message.created_at);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  })();

  const currentRating = message.feedback?.rating;

  return (
    <div className={`group flex gap-3 ${isUser ? 'justify-end' : 'justify-start items-end'}`}>
      {/* Avatar for AI / Admin */}
      {!isUser && (
        <div
          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mb-1 ${
            isAdmin
              ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30'
              : 'bg-amber-600/20 text-amber-400 border border-amber-500/30'
          }`}
        >
          {isAdmin ? <ShieldAlert className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
        </div>
      )}

      <div className={`flex flex-col gap-2 max-w-[78%] ${isUser ? 'items-end' : 'items-start'}`}>
        {/* Message Bubble */}
        {(cleanText || message.content) && (
          <div className="flex items-end gap-2">
            <div
              dir="auto"
              className={`px-4 py-3 rounded-2xl text-[13.5px] leading-relaxed whitespace-pre-wrap ${
                isUser
                  ? 'bg-[#1a6be0] text-white rounded-br-sm shadow-sm'
                  : isAdmin
                  ? 'bg-orange-500/15 border border-orange-500/30 text-orange-50 rounded-bl-sm'
                  : 'bg-[#1e1f24] text-zinc-100 rounded-bl-sm'
              }`}
            >
              {cleanText || message.content}
            </div>

            {/* AI Response Quality Rating */}
            {isAi && onRateMessage && (
              <div
                className={`flex items-center gap-1 transition-opacity ${
                  currentRating ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onRateMessage(message.id, { rating: 'good' })}
                  className={`p-1 rounded hover:bg-zinc-800 transition-colors ${
                    currentRating === 'good' ? 'text-emerald-400' : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                  title="Good AI response"
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRateMessage(message.id, { rating: 'bad' })}
                  className={`p-1 rounded hover:bg-zinc-800 transition-colors ${
                    currentRating === 'bad' ? 'text-red-400' : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                  title="Flag incorrect or incomplete AI response"
                >
                  <ThumbsDown className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Quick Reply / Suggested Option Chips matching Screenshot 2 */}
        {!isUser && options.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-0.5">
            {options.map((opt, idx) => (
              <span
                key={idx}
                dir="auto"
                className="px-3.5 py-2 text-xs rounded-xl border border-[#1d4f91] bg-[#081629] text-zinc-100 font-medium"
              >
                {opt}
              </span>
            ))}
          </div>
        )}

        {/* Product Recommendations */}
        {productsList.length > 0 && (
          <div className="flex gap-3 overflow-x-auto pb-2 pt-1 max-w-full">
            {productsList.map((product, idx) => {
              const imgUrl =
                product.image_url || product.image || 'https://placehold.co/400x300?text=Product';
              const formattedPrice = formatProductPrice(product.price);

              return (
                <a
                  key={idx}
                  href={product.link || '#'}
                  target={product.link ? '_blank' : undefined}
                  rel="noopener noreferrer"
                  className="min-w-[180px] max-w-[210px] bg-[#17181c] rounded-xl overflow-hidden border border-zinc-800 hover:border-zinc-600 transition-colors flex flex-col shrink-0"
                >
                  <div className="relative h-32 w-full bg-zinc-900 overflow-hidden">
                    <img
                      src={imgUrl}
                      alt={product.name || 'Product'}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src =
                          'https://placehold.co/400x300/18181b/71717a?text=Product';
                      }}
                    />
                  </div>
                  <div className="p-2.5 flex flex-col gap-1">
                    <div className="text-xs font-medium text-zinc-100 line-clamp-1">
                      {product.name || 'Product'}
                    </div>
                    {formattedPrice && (
                      <div className="text-xs font-semibold text-blue-400">{formattedPrice}</div>
                    )}
                    {product.link && (
                      <div className="flex items-center gap-1 text-[10px] text-zinc-400 mt-0.5">
                        <span>View product</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </div>
                    )}
                  </div>
                </a>
              );
            })}
          </div>
        )}

        {/* Timestamp & Status */}
        {(timestampString || isAdmin || currentRating === 'bad') && (
          <div
            className={`flex items-center gap-1.5 text-[10px] text-zinc-500 px-1 ${
              isUser ? 'justify-end' : 'justify-start'
            }`}
          >
            {timestampString && <span>{timestampString}</span>}
            {isAdmin && <span className="text-orange-400 font-medium">• Human Agent</span>}
            {currentRating === 'bad' && (
              <span className="text-red-400 font-medium">• Flagged for review</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
