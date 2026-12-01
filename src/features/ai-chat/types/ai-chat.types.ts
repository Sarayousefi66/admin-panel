export type ChatMessageRole = 'user' | 'assistant';

export type ChatResponseStatus =
  | 'pending'
  | 'completed'
  | 'interrupted'
  | 'failed';

export interface ConversationRecord {
  id: number;
  userId: number;
  title: string;
  createdAt: string;
  updatedAt: string;
  lastResponseStatus?: ChatResponseStatus;
}

export interface ChatMessageRecord {
  id: number;
  conversationId: number;
  role: ChatMessageRole;
  content: string;
  createdAt: string;
}

export interface ConversationWithMessages extends ConversationRecord {
  messages: ChatMessageRecord[];
}