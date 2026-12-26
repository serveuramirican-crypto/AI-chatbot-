"use client"

import { useState, useEffect } from 'react';
import { Conversation, ConversationStatus } from './types';
import {
  X,
  User,
  Clock,
  Tag,
  Plus,
  Check,
  Shield,
  Bot,
  MessageSquare,
  Globe,
  Save,
} from 'lucide-react';

interface ChatDetailsPanelProps {
  conversation: Conversation;
  onClose: () => void;
  onStatusChange: (status: ConversationStatus) => void;
  onTakeOverToggle: () => void;
  onSaveNotes: (notes: string) => Promise<void>;
  onUpdateTags: (tags: string[]) => Promise<void>;
}

const STATUS_OPTIONS: { value: ConversationStatus; label: string; color: string }[] = [
  { value: 'active', label: 'Active', color: 'text-blue-400 bg-blue-500/10 border-blue-500/30' },
  { value: 'escalated', label: 'Escalated', color: 'text-orange-400 bg-orange-500/10 border-orange-500/30' },
  { value: 'resolved', label: 'Resolved', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' },
  { value: 'closed', label: 'Closed', color: 'text-zinc-400 bg-zinc-500/10 border-zinc-500/30' },
];

export function ChatDetailsPanel({
  conversation,
  onClose,
  onStatusChange,
  onTakeOverToggle,
  onSaveNotes,
  onUpdateTags,
}: ChatDetailsPanelProps) {
  const [notes, setNotes] = useState(conversation.notes || '');
  const [savingNotes, setSavingNotes] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [newTag, setNewTag] = useState('');

  useEffect(() => {
    setNotes(conversation.notes || '');
  }, [conversation.id, conversation.notes]);

  const handleSaveNotes = async () => {
    setSavingNotes(true);
    await onSaveNotes(notes);
    setSavingNotes(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleAddTag = async () => {
    const clean = newTag.trim();
    if (!clean) return;
    const current = conversation.tags || [];
    if (!current.includes(clean)) {
      await onUpdateTags([...current, clean]);
    }
    setNewTag('');
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    const current = conversation.tags || [];
    await onUpdateTags(current.filter((t) => t !== tagToRemove));
  };

  const metaEntries = Object.entries(conversation.metadata || {}).filter(
    ([k]) => !['status', 'notes', 'tags'].includes(k)
  );

  const flaggedCount = (conversation.chat_messages || []).filter(
    (m) => m.feedback?.rating === 'bad'
  ).length;

  return (
    <div className="w-80 shrink-0 bg-[#07080a] border-l border-zinc-800/80 flex flex-col h-full text-zinc-300 overflow-y-auto">
      {/* Header */}
      <div className="h-14 px-4 border-b border-zinc-800/80 flex items-center justify-between shrink-0">
        <span className="text-sm font-semibold text-white">Conversation Details</span>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800/70 rounded-md transition-colors"
          title="Close panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-6 text-xs">
        {/* Assignment & Status */}
        <div className="space-y-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Assignment & Status
          </div>
          <button
            type="button"
            onClick={onTakeOverToggle}
            className={`w-full px-3 py-2 rounded-lg border text-xs font-medium flex items-center justify-between transition-colors ${
              conversation.is_taken_over
                ? 'bg-orange-500/10 border-orange-500/30 text-orange-300 hover:bg-orange-500/20'
                : 'bg-blue-500/10 border-blue-500/30 text-blue-300 hover:bg-blue-500/20'
            }`}
          >
            <span className="flex items-center gap-2">
              {conversation.is_taken_over ? (
                <>
                  <Shield className="w-3.5 h-3.5" />
                  Assigned to Human
                </>
              ) : (
                <>
                  <Bot className="w-3.5 h-3.5" />
                  Assigned to AI
                </>
              )}
            </span>
            <span className="underline text-[11px]">
              {conversation.is_taken_over ? 'Hand to AI' : 'Take over'}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            {STATUS_OPTIONS.map((opt) => {
              const active = (conversation.status || 'active') === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onStatusChange(opt.value)}
                  className={`px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors ${
                    active
                      ? opt.color
                      : 'border-zinc-800 bg-[#111216] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Session Info */}
        <div className="space-y-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Customer & Session
          </div>
          <div className="bg-[#111216] border border-zinc-800/80 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" /> Visitor
              </span>
              <span className="text-zinc-200 font-mono truncate max-w-[150px]">
                {conversation.user_name || conversation.id}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" /> Interactions
              </span>
              <span className="text-zinc-200">{conversation.chat_messages?.length || 0}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Started
              </span>
              <span className="text-zinc-300">
                {conversation.created_at
                  ? new Date(conversation.created_at).toLocaleDateString()
                  : '—'}
              </span>
            </div>
            {conversation.shop_domain && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5" /> Store
                </span>
                <span className="text-zinc-300 truncate max-w-[150px]">
                  {conversation.shop_domain}
                </span>
              </div>
            )}
            {flaggedCount > 0 && (
              <div className="flex items-center justify-between gap-2 text-red-400 pt-1 border-t border-zinc-800">
                <span>Flagged AI responses</span>
                <span className="font-semibold">{flaggedCount}</span>
              </div>
            )}
          </div>
        </div>

        {/* Topics & Tags */}
        <div className="space-y-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
            <Tag className="w-3.5 h-3.5" /> Topics & Tags
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(conversation.tags || []).map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-blue-500/10 border border-blue-500/30 text-blue-300 text-[11px]"
              >
                {tag}
                <button
                  type="button"
                  onClick={() => handleRemoveTag(tag)}
                  className="hover:text-white"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddTag();
                }
              }}
              placeholder="Add tag (e.g. Refund)..."
              className="flex-1 bg-[#111216] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-600 outline-none focus:border-blue-500/60"
            />
            <button
              type="button"
              onClick={handleAddTag}
              className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-lg transition-colors"
              title="Add tag"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Captured Variables / Metadata */}
        {metaEntries.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Captured Variables
            </div>
            <div className="bg-[#111216] border border-zinc-800/80 rounded-xl p-3 space-y-1.5">
              {metaEntries.map(([key, val]) => (
                <div key={key} className="flex items-start justify-between gap-2">
                  <span className="text-zinc-500 font-mono text-[11px]">{key}</span>
                  <span className="text-zinc-200 text-right break-all text-[11px]">
                    {typeof val === 'object' ? JSON.stringify(val) : String(val)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Internal Notes */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Internal Notes
            </span>
            {savedNotice && (
              <span className="text-[11px] text-emerald-400 flex items-center gap-1">
                <Check className="w-3 h-3" /> Saved
              </span>
            )}
          </div>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={4}
            placeholder="Add notes about customer issue or AI improvement..."
            className="w-full bg-[#111216] border border-zinc-800 rounded-xl p-2.5 text-xs text-white placeholder:text-zinc-600 outline-none focus:border-blue-500/60 resize-none"
          />
          <button
            type="button"
            onClick={handleSaveNotes}
            disabled={savingNotes}
            className="w-full py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {savingNotes ? 'Saving...' : 'Save Notes'}
          </button>
        </div>
      </div>
    </div>
  );
}
