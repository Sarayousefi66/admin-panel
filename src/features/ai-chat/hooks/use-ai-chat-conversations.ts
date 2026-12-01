'use client';

import { useCallback } from 'react';

import {
    useMutation,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';

import type {
    ConversationRecord,
    ConversationWithMessages,
} from '@/features/ai-chat/types/ai-chat.types';

import {
    createConversation as createConversationRequest,
    removeConversation as removeConversationRequest,
} from '../api/ai-chat.api';

import {
    conversationQueryOptions,
    conversationsQueryOptions,
} from '../api/ai-chat.query-options';

import { aiChatKeys } from '../shared/api/ai-chat.query-keys';

export function useAiChatConversations(
  activeConversationId: number | null,
) {
  const queryClient = useQueryClient();

  // Load conversation history.
  const conversationsQuery = useQuery(
    conversationsQueryOptions(),
  );

  // Load the currently active conversation.
  const activeConversationQuery = useQuery({
    ...conversationQueryOptions(
      activeConversationId ?? 0,
    ),
    enabled: activeConversationId !== null,
  });

  // Create a conversation.
  const createConversationMutation = useMutation({
    mutationFn: createConversationRequest,

    onSuccess: async (conversation) => {
      const currentConversations =
        queryClient.getQueryData<ConversationRecord[]>(
          aiChatKeys.conversations(),
        );

      if (currentConversations) {
        queryClient.setQueryData<ConversationRecord[]>(
          aiChatKeys.conversations(),
          [
            conversation,
            ...currentConversations.filter(
              (item) => item.id !== conversation.id,
            ),
          ],
        );
      } else {
        await queryClient.invalidateQueries({
          queryKey: aiChatKeys.conversations(),
        });
      }

      queryClient.setQueryData<ConversationWithMessages>(
        aiChatKeys.conversation(conversation.id),
        {
          ...conversation,
          messages: [],
        },
      );
    },
  });

  // Delete a conversation.
  const deleteConversationMutation = useMutation({
    mutationFn: removeConversationRequest,

    onSuccess: async (_data, conversationId) => {
      queryClient.setQueryData<ConversationRecord[]>(
        aiChatKeys.conversations(),
        (current) =>
          current?.filter(
            (conversation) =>
              conversation.id !== conversationId,
          ),
      );

      await queryClient.invalidateQueries({
        queryKey: aiChatKeys.conversations(),
      });
    },
  });

  // Fetch a conversation and its messages.
  const loadConversation = useCallback(
    (conversationId: number) => {
      return queryClient.fetchQuery(
        conversationQueryOptions(conversationId),
      );
    },
    [queryClient],
  );

  // Refresh history and the selected conversation after streaming.
  const refreshConversationQueries = useCallback(
    async (conversationId: number) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: aiChatKeys.conversations(),
        }),

        queryClient.invalidateQueries({
          queryKey: aiChatKeys.conversation(conversationId),
          exact: true,
        }),
      ]);
    },
    [queryClient],
  );

  // Remove cached data after deleting a conversation.
  const removeConversationFromCache = useCallback(
    (conversationId: number) => {
      queryClient.removeQueries({
        queryKey: aiChatKeys.conversation(conversationId),
        exact: true,
      });
    },
    [queryClient],
  );

  const conversations = conversationsQuery.data ?? [];

  const isDeletingConversationId =
    deleteConversationMutation.isPending
      ? deleteConversationMutation.variables ?? null
      : null;

  return {
    conversations,

    isLoadingHistory: conversationsQuery.isPending,

    isLoadingActiveConversation:
      activeConversationId !== null &&
      activeConversationQuery.isPending,

    hasActiveConversationError:
      activeConversationId !== null &&
      activeConversationQuery.isError,

    hasHistoryError:
      conversationsQuery.isError ||
      deleteConversationMutation.isError,

    isDeletingConversationId,
    isDeletePending: deleteConversationMutation.isPending,

    createConversation:
      createConversationMutation.mutateAsync,

    deleteConversation:
      deleteConversationMutation.mutateAsync,

    loadConversation,
    refreshConversationQueries,
    removeConversationFromCache,
  };
}