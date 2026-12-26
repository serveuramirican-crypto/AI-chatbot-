export type MessageRole = 'user' | 'agent' | 'admin' | 'assistant';

export type ConversationStatus = 'active' | 'escalated' | 'resolved' | 'closed';

export type ConversationFilter = 'all' | 'ai' | 'human' | 'escalated' | 'resolved';

export interface ProductRecommendation {
  id?: string;
  name?: string;
  image?: string;
  image_url?: string;
  price?: number | string;
  link?: string;
  description?: string;
  color?: string;
  size?: string;
  fabric?: string;
  category?: string;
  [key: string]: any;
}

export interface MessageFeedback {
  rating?: 'good' | 'bad';
  note?: string;
}

// Unified chat message (from `chat_messages` or `messages`)
export interface ChatMessage {
  id: string;
  session_id: string;
  role: MessageRole;
  content: string;
  products?: ProductRecommendation[] | string | null;
  metadata?: Record<string, any>;
  feedback?: MessageFeedback | null;
  created_at: string;
}

// Unified conversation/session (from `chat_sessions` or `conversations`)
export interface ChatSession {
  id: string;
  source?: 'chat_sessions' | 'conversations';
  user_name: string;
  visitor_id?: string | null;
  shop_domain?: string | null;
  is_taken_over: boolean;
  status?: ConversationStatus;
  tags?: string[];
  notes?: string | null;
  metadata?: Record<string, any>;
  last_interaction: string;
  created_at: string;
  chat_messages?: ChatMessage[];
}

export type Conversation = ChatSession;
