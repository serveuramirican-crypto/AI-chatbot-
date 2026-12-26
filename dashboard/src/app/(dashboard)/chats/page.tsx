"use client"

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { ChatSidebar } from '@/components/chats/ChatSidebar';
import { ChatArea } from '@/components/chats/ChatArea';
import { ChatInput } from '@/components/chats/ChatInput';
import { ChatDetailsPanel } from '@/components/chats/ChatDetailsPanel';
import { AskAiDrawer } from '@/components/chats/AskAiDrawer';
import {
  ChatSession,
  ConversationFilter,
  ConversationStatus,
  MessageFeedback,
} from '@/components/chats/types';
import { Sparkles, PanelRight, MessageSquare } from 'lucide-react';

export default function ChatsPage() {
  const [conversations, setConversations] = useState<ChatSession[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<ConversationFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [rightPanel, setRightPanel] = useState<'none' | 'details' | 'ask-ai'>('none');
  const [loading, setLoading] = useState(true);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const seenMapRef = useRef<Record<string, string>>({});
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;

  const updateNewIds = useCallback((list: ChatSession[]) => {
    let seenMap: Record<string, string> = {};
    try {
      const raw = window.localStorage.getItem('chats_v2_seen_map');
      if (raw) {
        seenMap = JSON.parse(raw);
      } else {
        // First visit: seed existing conversations as seen so only brand-new arrivals get marked
        for (const c of list) {
          seenMap[c.id] = c.last_interaction || c.created_at || new Date().toISOString();
        }
        window.localStorage.setItem('chats_v2_seen_map', JSON.stringify(seenMap));
      }
    } catch { }
    seenMapRef.current = seenMap;

    const fresh = new Set<string>();
    for (const c of list) {
      if (c.id === selectedIdRef.current) continue;
      const seenAt = seenMap[c.id];
      const latestAt = c.last_interaction || c.created_at;
      if (!seenAt || (latestAt && new Date(latestAt).getTime() > new Date(seenAt).getTime())) {
        fresh.add(c.id);
      }
    }
    setNewIds(fresh);
  }, []);

  const fetchConversations = useCallback(async () => {
    try {
      const res = await fetch('/api/chats', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.conversations)) {
          setConversations(data.conversations);
          updateNewIds(data.conversations);
          return;
        }
      }
    } catch (err) {
      console.warn('[ChatsPage] /api/chats failed, falling back to client Supabase:', err);
    }

    // Fallback: direct client Supabase query
    const { data: sessData } = await supabase
      .from('chat_sessions')
      .select('*')
      .order('last_interaction', { ascending: false });

    if (sessData) {
      const { data: msgData } = await supabase
        .from('chat_messages')
        .select('*')
        .order('created_at', { ascending: true });

      const mapped = sessData.map((s: any) => ({
        ...s,
        source: 'chat_sessions' as const,
        chat_messages: (msgData || []).filter((m: any) => m.session_id === s.id),
      }));
      setConversations(mapped as ChatSession[]);
      updateNewIds(mapped as ChatSession[]);
    }
}, [updateNewIds]);

useEffect(() => {
  fetchConversations().finally(() => setLoading(false));

  const channel = supabase
    .channel('chats_inbox_realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_sessions' }, () => {
      fetchConversations();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, () => {
      fetchConversations();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, () => {
      fetchConversations();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
      fetchConversations();
    })
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}, [fetchConversations]);

// Client-side filtering & search for instant responsiveness
const filteredConversations = useMemo(() => {
  let list = [...conversations];

  if (filter === 'ai') {
    list = list.filter(
      (c) => !c.is_taken_over && c.status !== 'resolved' && c.status !== 'closed'
    );
  } else if (filter === 'human') {
    list = list.filter((c) => c.is_taken_over);
  } else if (filter === 'escalated') {
    list = list.filter((c) => c.status === 'escalated');
  } else if (filter === 'resolved') {
    list = list.filter((c) => c.status === 'resolved' || c.status === 'closed');
  }

  const q = searchQuery.trim().toLowerCase();
  if (q) {
    list = list.filter((c) => {
      const nameMatch =
        (c.user_name || '').toLowerCase().includes(q) ||
        (c.id || '').toLowerCase().includes(q) ||
        (c.visitor_id || '').toLowerCase().includes(q);
      const tagMatch = (c.tags || []).some((t) => t.toLowerCase().includes(q));
      const msgMatch = (c.chat_messages || []).some((m) =>
        (m.content || '').toLowerCase().includes(q)
      );
      return nameMatch || tagMatch || msgMatch;
    });
  }

  return list;
}, [conversations, filter, searchQuery]);

const selectedConversation = conversations.find((c) => c.id === selectedId) || null;

const handleTakeOverToggle = async () => {
  if (!selectedConversation) return;
  const newStatus = !selectedConversation.is_taken_over;

  setConversations((prev) =>
    prev.map((c) => (c.id === selectedConversation.id ? { ...c, is_taken_over: newStatus } : c))
  );

  await fetch('/api/chats', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: selectedConversation.id,
      source: selectedConversation.source || 'chat_sessions',
      is_taken_over: newStatus,
    }),
  });
};

const handleStatusChange = async (status: ConversationStatus) => {
  if (!selectedConversation) return;

  setConversations((prev) =>
    prev.map((c) => (c.id === selectedConversation.id ? { ...c, status } : c))
  );

  await fetch('/api/chats', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: selectedConversation.id,
      source: selectedConversation.source || 'chat_sessions',
      status,
    }),
  });
};

const handleSendMessage = async (content: string) => {
  if (!selectedConversation) return;

  const optimisticMsg = {
    id: `temp-${Date.now()}`,
    session_id: selectedConversation.id,
    role: 'admin' as const,
    content,
    created_at: new Date().toISOString(),
  };

  setConversations((prev) =>
    prev.map((c) =>
      c.id === selectedConversation.id
        ? {
          ...c,
          chat_messages: [...(c.chat_messages || []), optimisticMsg],
          last_interaction: optimisticMsg.created_at,
        }
        : c
    )
  );

  const res = await fetch('/api/chats', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: selectedConversation.id,
      source: selectedConversation.source || 'chat_sessions',
      content,
    }),
  });

  if (res.ok) {
    fetchConversations();
  }
};

const handleRateMessage = async (messageId: string, feedback: MessageFeedback) => {
  if (!selectedConversation) return;

  setConversations((prev) =>
    prev.map((c) =>
      c.id === selectedConversation.id
        ? {
          ...c,
          chat_messages: (c.chat_messages || []).map((m) =>
            m.id === messageId ? { ...m, feedback } : m
          ),
        }
        : c
    )
  );

  await fetch('/api/chats', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: selectedConversation.id,
      source: selectedConversation.source || 'chat_sessions',
      messageId,
      feedback,
    }),
  });
};

const handleSaveNotes = async (notes: string) => {
  if (!selectedConversation) return;
  setConversations((prev) =>
    prev.map((c) => (c.id === selectedConversation.id ? { ...c, notes } : c))
  );
  await fetch('/api/chats', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: selectedConversation.id,
      source: selectedConversation.source || 'chat_sessions',
      notes,
    }),
  });
};

const handleUpdateTags = async (tags: string[]) => {
  if (!selectedConversation) return;
  setConversations((prev) =>
    prev.map((c) => (c.id === selectedConversation.id ? { ...c, tags } : c))
  );
  await fetch('/api/chats', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: selectedConversation.id,
      source: selectedConversation.source || 'chat_sessions',
      tags,
    }),
  });
};

const handleToggleCheck = (id: string) => {
  setCheckedIds((prev) =>
    prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
  );
};

const handleBulkResolve = async (ids: string[]) => {
  const targets = conversations.filter((c) => ids.includes(c.id));
  setConversations((prev) =>
    prev.map((c) => (ids.includes(c.id) ? { ...c, status: 'resolved' } : c))
  );
  setCheckedIds([]);

  await Promise.all(
    targets.map((c) =>
      fetch('/api/chats', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: c.id,
          source: c.source || 'chat_sessions',
          status: 'resolved',
        }),
      })
    )
  );
};

const handleBulkDelete = async (ids: string[]) => {
  if (!window.confirm(`Delete ${ids.length} selected conversation(s)? This cannot be undone.`)) {
    return;
  }
  const items = conversations
    .filter((c) => ids.includes(c.id))
    .map((c) => ({ id: c.id, source: c.source || 'chat_sessions' }));

  setConversations((prev) => prev.filter((c) => !ids.includes(c.id)));
  if (selectedId && ids.includes(selectedId)) setSelectedId(null);
  setCheckedIds([]);

  await fetch('/api/chats', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
};

const handleSelectConversation = (id: string) => {
  setSelectedId(id);
  const conv = conversations.find((c) => c.id === id);
  const seenAt = conv?.last_interaction || conv?.created_at || new Date().toISOString();
  seenMapRef.current[id] = seenAt;
  try {
    window.localStorage.setItem('chats_v2_seen_map', JSON.stringify(seenMapRef.current));
  } catch { }
  setNewIds((prev) => {
    if (!prev.has(id)) return prev;
    const next = new Set(prev);
    next.delete(id);
    return next;
  });
};

const handleDeleteAll = async () => {
  if (conversations.length === 0) return;
  if (!window.confirm('Are you sure you want to delete ALL conversations and start fresh? This cannot be undone.')) {
    return;
  }

  setConversations([]);
  setSelectedId(null);
  setCheckedIds([]);
  setNewIds(new Set());
  seenMapRef.current = {};
  try {
    window.localStorage.setItem('chats_v2_seen_map', JSON.stringify({}));
  } catch { }

  await fetch('/api/chats', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deleteAll: true }),
  });
};

const handleExportCsv = () => {
  const rows = [
    ['ID', 'Visitor', 'Status', 'Control', 'Interactions', 'Last Interaction', 'Tags'],
    ...filteredConversations.map((c) => [
      c.id,
      c.user_name || '',
      c.status || 'active',
      c.is_taken_over ? 'Human' : 'AI',
      String(c.chat_messages?.length || 0),
      c.last_interaction || c.created_at || '',
      (c.tags || []).join('; '),
    ]),
  ];
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `chats-export-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
};

return (
  <div className="flex h-screen -mx-4 -my-8 sm:-mx-6 lg:-mx-8 overflow-hidden bg-[#0c0d10]">
    {/* Left Panel: Conversations List */}
    <ChatSidebar
      conversations={filteredConversations}
      selectedId={selectedId}
      onSelect={handleSelectConversation}
      filter={filter}
      onFilterChange={setFilter}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      sortOrder={sortOrder}
      onToggleSort={() => setSortOrder((o) => (o === 'newest' ? 'oldest' : 'newest'))}
      checkedIds={checkedIds}
      onToggleCheck={handleToggleCheck}
      onClearChecked={() => setCheckedIds([])}
      onBulkDelete={handleBulkDelete}
      onBulkResolve={handleBulkResolve}
      onDeleteAll={handleDeleteAll}
      newIds={newIds}
      onExportCsv={handleExportCsv}
    />

    {/* Center Panel: Transcript & Composer */}
    <div className="flex-1 flex flex-col min-w-0 bg-[#0c0d10]">
      {/* Top Bar matching reference screenshots (Ask AI + Panel toggle) */}
      <div className="h-14 border-b border-zinc-800/80 bg-[#0c0d10] flex items-center justify-between px-5 shrink-0">
        {selectedConversation ? (
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-7 h-7 rounded-full bg-blue-600/20 text-blue-400 flex items-center justify-center text-xs font-bold shrink-0">
              {(selectedConversation.user_name || 'V').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-white truncate">
                  {selectedConversation.user_name || selectedConversation.id}
                </h2>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${selectedConversation.is_taken_over
                      ? 'bg-orange-500/15 text-orange-400'
                      : 'bg-blue-500/15 text-blue-400'
                    }`}
                >
                  {selectedConversation.is_taken_over ? 'Human Control' : 'AI Agent'}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!selectedConversation}
            onClick={() =>
              setRightPanel((p) => (p === 'ask-ai' ? 'none' : 'ask-ai'))
            }
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${rightPanel === 'ask-ai'
                ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                : 'bg-[#111216] border-zinc-800 text-zinc-200 hover:bg-zinc-800'
              }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-400" />
            Ask AI
          </button>
          <button
            type="button"
            disabled={!selectedConversation}
            onClick={() =>
              setRightPanel((p) => (p === 'details' ? 'none' : 'details'))
            }
            className={`p-1.5 rounded-lg border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${rightPanel === 'details'
                ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                : 'bg-[#111216] border-zinc-800 text-zinc-300 hover:bg-zinc-800'
              }`}
            title="Toggle conversation details"
          >
            <PanelRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {selectedConversation ? (
        <>
          <ChatArea
            conversation={selectedConversation}
            onRateMessage={handleRateMessage}
          />
          <ChatInput
            isTakenOver={selectedConversation.is_taken_over}
            status={selectedConversation.status}
            onTakeOverToggle={handleTakeOverToggle}
            onStatusChange={handleStatusChange}
            onSendMessage={handleSendMessage}
          />
        </>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-zinc-400 bg-[#0c0d10] p-6">
          <div className="w-11 h-11 rounded-xl border border-zinc-800 bg-[#111216] flex items-center justify-center mb-4">
            <MessageSquare className="w-5 h-5 text-zinc-300" />
          </div>
          <p className="text-base font-semibold text-zinc-100">
            {loading ? 'Loading conversations...' : 'Select a conversation to get started!'}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            {loading ? 'Fetching customer support history.' : 'Chat history will appear here.'}
          </p>
        </div>
      )}
    </div>

    {/* Right Panel: Details or Ask AI */}
    {selectedConversation && rightPanel === 'details' && (
      <ChatDetailsPanel
        conversation={selectedConversation}
        onClose={() => setRightPanel('none')}
        onStatusChange={handleStatusChange}
        onTakeOverToggle={handleTakeOverToggle}
        onSaveNotes={handleSaveNotes}
        onUpdateTags={handleUpdateTags}
      />
    )}

    {selectedConversation && rightPanel === 'ask-ai' && (
      <AskAiDrawer
        conversation={selectedConversation}
        onClose={() => setRightPanel('none')}
      />
    )}
  </div>
);
}
