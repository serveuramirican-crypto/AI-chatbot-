"use client"

import { useState } from 'react';
import { Conversation, ConversationFilter } from './types';
import {
  User,
  MessageSquare,
  Clock,
  Trash2,
  Filter,
  Search,
  History,
  FileText,
  X,
  Check,
  CheckCircle2,
  Monitor,
} from 'lucide-react';

interface ChatSidebarProps {
  conversations: Conversation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  filter: ConversationFilter;
  onFilterChange: (filter: ConversationFilter) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortOrder: 'newest' | 'oldest';
  onToggleSort: () => void;
  checkedIds: string[];
  onToggleCheck: (id: string) => void;
  onClearChecked: () => void;
  onBulkDelete: (ids: string[]) => void;
  onBulkResolve?: (ids: string[]) => void;
  onDeleteAll?: () => void;
  newIds?: Set<string>;
  onExportCsv?: () => void;
}

const FILTER_OPTIONS: { value: ConversationFilter; label: string }[] = [
  { value: 'all', label: 'All conversations' },
  { value: 'ai', label: 'Assigned to AI' },
  { value: 'human', label: 'Taken over (Human)' },
  { value: 'escalated', label: 'Escalated' },
  { value: 'resolved', label: 'Resolved' },
];

function formatSidebarDate(rawTime: string | undefined): string {
  if (!rawTime) return 'Recent';
  const d = new Date(rawTime);
  if (isNaN(d.getTime())) return 'Recent';
  const monthDay = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const time = d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).toLowerCase();
  return `${monthDay}, ${time}`;
}

export function ChatSidebar({
  conversations,
  selectedId,
  onSelect,
  filter,
  onFilterChange,
  searchQuery,
  onSearchChange,
  sortOrder,
  onToggleSort,
  checkedIds,
  onToggleCheck,
  onClearChecked,
  onBulkDelete,
  onBulkResolve,
  onDeleteAll,
  newIds,
  onExportCsv,
}: ChatSidebarProps) {
  const [showSearch, setShowSearch] = useState(false);
  const [showFilterMenu, setShowFilterMenu] = useState(false);

  const sortedConversations = [...conversations].sort((a, b) => {
    const timeA = new Date(a.last_interaction || a.created_at || 0).getTime();
    const timeB = new Date(b.last_interaction || b.created_at || 0).getTime();
    const safeA = isNaN(timeA) ? 0 : timeA;
    const safeB = isNaN(timeB) ? 0 : timeB;
    return sortOrder === 'newest' ? safeB - safeA : safeA - safeB;
  });

  return (
    <div className="w-[340px] shrink-0 bg-[#07080a] border-r border-zinc-800/80 flex flex-col h-full text-zinc-300 select-none">
      {/* Header matching reference screenshots */}
      <div className="h-14 px-4 border-b border-zinc-800/80 flex items-center justify-between relative">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowFilterMenu((v) => !v)}
            className={`p-1.5 rounded-md transition-colors ${
              filter !== 'all'
                ? 'bg-blue-500/15 text-blue-400'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-800/70'
            }`}
            title="Filter conversations"
          >
            <Filter className="w-4 h-4" />
          </button>
          <span className="font-semibold text-sm text-white tracking-tight">Conversations</span>
          {filter !== 'all' && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400 font-medium capitalize">
              {filter}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {onExportCsv && (
            <button
              type="button"
              onClick={onExportCsv}
              className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800/70 rounded-md transition-colors"
              title="Export conversations CSV"
            >
              <FileText className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowSearch((v) => !v);
              if (showSearch && searchQuery) onSearchChange('');
            }}
            className={`p-1.5 rounded-md transition-colors ${
              showSearch || searchQuery
                ? 'bg-zinc-800 text-white'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-800/70'
            }`}
            title="Search conversations"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleSort}
            className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800/70 rounded-md transition-colors"
            title={sortOrder === 'newest' ? 'Sorted: Newest first' : 'Sorted: Oldest first'}
          >
            <History className="w-4 h-4" />
          </button>
          {onDeleteAll && conversations.length > 0 && (
            <button
              type="button"
              onClick={onDeleteAll}
              className="p-1.5 text-zinc-400 hover:text-red-400 hover:bg-red-500/10 rounded-md transition-colors"
              title="Delete all conversations"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Filter Popover */}
        {showFilterMenu && (
          <div className="absolute left-3 top-12 z-30 w-52 rounded-xl bg-[#111216] border border-zinc-800 shadow-2xl py-1.5">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onFilterChange(opt.value);
                  setShowFilterMenu(false);
                }}
                className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between hover:bg-zinc-800/70 transition-colors ${
                  filter === opt.value ? 'text-blue-400 font-medium' : 'text-zinc-300'
                }`}
              >
                <span>{opt.label}</span>
                {filter === opt.value && <Check className="w-3.5 h-3.5" />}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Expandable Search Bar */}
      {(showSearch || searchQuery) && (
        <div className="px-3 py-2.5 border-b border-zinc-800/80 bg-[#0b0c0f]">
          <div className="flex items-center gap-2 bg-[#14161b] border border-zinc-800 rounded-lg px-2.5 py-1.5 focus-within:border-blue-500/60">
            <Search className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search ID, message, or topic..."
              className="w-full bg-transparent text-xs text-white placeholder:text-zinc-500 outline-none"
              autoFocus
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="text-zinc-500 hover:text-zinc-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bulk Action Bar when checkboxes are selected */}
      {checkedIds.length > 0 && (
        <div className="px-3 py-2 border-b border-zinc-800 bg-blue-950/30 flex items-center justify-between text-xs">
          <span className="text-blue-300 font-medium">{checkedIds.length} selected</span>
          <div className="flex items-center gap-1.5">
            {onBulkResolve && (
              <button
                type="button"
                onClick={() => onBulkResolve(checkedIds)}
                className="px-2 py-1 rounded bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 flex items-center gap-1 transition-colors"
                title="Mark selected as resolved"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Resolve
              </button>
            )}
            <button
              type="button"
              onClick={() => onBulkDelete(checkedIds)}
              className="px-2 py-1 rounded bg-red-600/20 text-red-400 hover:bg-red-600/30 flex items-center gap-1 transition-colors"
              title="Delete selected"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
            <button
              type="button"
              onClick={onClearChecked}
              className="p-1 text-zinc-400 hover:text-white"
              title="Clear selection"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/50">
        {sortedConversations.length === 0 ? (
          <div className="p-8 text-xs text-zinc-500 text-center">
            No conversations match your filter.
          </div>
        ) : (
          sortedConversations.map((conv) => {
            const isSelected = selectedId === conv.id;
            const isChecked = checkedIds.includes(conv.id);
            const isNew = newIds?.has(conv.id) ?? false;
            const interactionCount = conv.chat_messages?.length || 0;
            const displayTime = formatSidebarDate(conv.last_interaction || conv.created_at);
            const isResolved = conv.status === 'resolved' || conv.status === 'closed';

            return (
              <div
                key={conv.id}
                onClick={() => onSelect(conv.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(conv.id);
                  }
                }}
                className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-center gap-3 border-l-2 ${
                  isSelected
                    ? 'bg-[#09213c] border-l-blue-500'
                    : isNew
                    ? 'bg-emerald-500/[0.06] border-l-emerald-400 hover:bg-emerald-500/[0.1]'
                    : 'bg-transparent border-l-transparent hover:bg-zinc-900/60'
                }`}
              >
                {/* Avatar with channel badge */}
                <div className="relative shrink-0">
                  <div className="w-9 h-9 rounded-full bg-zinc-200 text-zinc-700 flex items-center justify-center">
                    <User className="w-5 h-5" />
                  </div>
                  {isNew && (
                    <span
                      className="absolute -top-0.5 -left-0.5 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-[#07080a] animate-pulse"
                      title="New conversation"
                    />
                  )}
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-sm border border-[#07080a] flex items-center justify-center ${
                      conv.is_taken_over
                        ? 'bg-orange-500 text-white'
                        : isResolved
                        ? 'bg-emerald-600 text-white'
                        : 'bg-zinc-800 text-zinc-300'
                    }`}
                    title={
                      conv.is_taken_over
                        ? 'Human takeover'
                        : isResolved
                        ? 'Resolved'
                        : 'Web Widget'
                    }
                  >
                    <Monitor className="w-2.5 h-2.5" />
                  </span>
                </div>

                {/* Main info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[13px] text-zinc-100 truncate">
                      {conv.user_name || conv.id}
                    </span>
                    {isNew && (
                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[9px] font-bold uppercase tracking-wider shrink-0">
                        New
                      </span>
                    )}
                    {conv.is_taken_over && (
                      <span className="w-1.5 h-1.5 rounded-full bg-orange-400 shrink-0" title="Human control" />
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-zinc-400 mt-1">
                    <span className="flex items-center gap-1 shrink-0">
                      <MessageSquare className="w-3 h-3 text-zinc-500" />
                      {interactionCount} {interactionCount === 1 ? 'Interaction' : 'Interactions'}
                    </span>
                    <span className="flex items-center gap-1 truncate">
                      <Clock className="w-3 h-3 text-zinc-500 shrink-0" />
                      <span className="truncate">{displayTime}</span>
                    </span>
                  </div>
                </div>

                {/* Right-side selection checkbox */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleCheck(conv.id);
                  }}
                  aria-label="Select conversation"
                  className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                    isChecked
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'border-zinc-700 hover:border-zinc-500 bg-transparent'
                  }`}
                >
                  {isChecked && <Check className="w-3 h-3" />}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
