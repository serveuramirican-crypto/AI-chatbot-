-- ============================================================================
-- Chats Inbox Enhancements
-- Adds optional status, tags, notes, metadata to chat_sessions
-- and feedback JSONB to chat_messages without breaking existing data.
-- ============================================================================

ALTER TABLE IF EXISTS public.chat_sessions
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'escalated', 'resolved', 'closed')),
  ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE IF EXISTS public.chat_messages
  ADD COLUMN IF NOT EXISTS feedback JSONB;

CREATE INDEX IF NOT EXISTS idx_chat_sessions_status
  ON public.chat_sessions(status, last_interaction DESC);
