import { queryOptions } from '@tanstack/react-query';

import {
    fetchConversation,
    fetchConversations,
} from './ai-chat.api';

import { aiChatKeys } from '../shared/api/ai-chat.query-keys';

export function conversationsQueryOptions() {
  return queryOptions({
    queryKey: aiChatKeys.conversations(),
    queryFn: fetchConversations,
    staleTime: 1000 * 30,
  });
}

export function conversationQueryOptions(conversationId: number) {
  return queryOptions({
    queryKey: aiChatKeys.conversation(conversationId),
    queryFn: () => fetchConversation(conversationId),
    staleTime: 1000 * 30,
  });
}