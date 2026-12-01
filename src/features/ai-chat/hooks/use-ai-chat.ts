'use client';

import {
  useCallback,
  useRef,
  useState,
} from 'react';

import type {
  ChatResponseStatus,
} from '@/features/ai-chat/types/ai-chat.types';

import {
  useAiChatConversations,
} from './use-ai-chat-conversations';

import {
  useAiChatStream,
} from './use-ai-chat-stream';

import type {
  AiChatStreamFinishEvent,
} from './use-ai-chat-stream';

export type { ChatMessage } from '../shared/lib/ai-chat.mappers';

function isRetryableResponseStatus(
  status: ChatResponseStatus | undefined,
): boolean {
  return (
    status === 'pending' ||
    status === 'interrupted' ||
    status === 'failed'
  );
}

export function useAiChat() {
  // ---------------------------------------------------------------------------
  // Local state
  // ---------------------------------------------------------------------------

  const [activeConversationId, setActiveConversationId] =
    useState<number | null>(null);

  const activeConversationIdRef =
    useRef<number | null>(null);

  const [input, setInput] = useState('');

  const [isOpeningConversation, setIsOpeningConversation] =
    useState(false);

  const [hasRequestError, setHasRequestError] =
    useState(false);

  const [canRetry, setCanRetry] = useState(false);

  const requestInProgressRef = useRef(false);

  // ---------------------------------------------------------------------------
  // Conversation management
  // ---------------------------------------------------------------------------

  const {
    conversations,
    isLoadingHistory,
    isLoadingActiveConversation,
    hasActiveConversationError,
    hasHistoryError,
    isDeletingConversationId,
    isDeletePending,
    createConversation,
    deleteConversation: deleteConversationRequest,
    loadConversation,
    refreshConversationQueries,
    removeConversationFromCache,
  } = useAiChatConversations(activeConversationId);

  // ---------------------------------------------------------------------------
  // Streaming callbacks
  // ---------------------------------------------------------------------------

  const handleStreamFinish = useCallback(
    (event: AiChatStreamFinishEvent) => {
      const shouldRetry =
        event.isAbort ||
        event.isDisconnect ||
        event.isError;

      setCanRetry(Boolean(shouldRetry));

      setHasRequestError(
        Boolean(event.isDisconnect || event.isError),
      );

      const conversationId =
        activeConversationIdRef.current;

      if (conversationId !== null) {
        void refreshConversationQueries(
          conversationId,
        ).catch(() => {
          // Query errors are exposed through React Query.
        });
      }
    },
    [refreshConversationQueries],
  );

  const handleStreamError = useCallback(() => {
    setHasRequestError(true);
    setCanRetry(true);
  }, []);

  // ---------------------------------------------------------------------------
  // AI SDK stream
  // ---------------------------------------------------------------------------

  const {
    messages,
    hasUserMessages,
    isStreaming,
    hasError: hasStreamError,
    sendMessage: sendStreamMessage,
    retryMessage,
    setStoredMessages,
    clearMessages,
    stopGeneration: stopStreamGeneration,
    clearChatError,
  } = useAiChatStream({
    onFinish: handleStreamFinish,
    onError: handleStreamError,
  });

  // ---------------------------------------------------------------------------
  // Derived state
  // ---------------------------------------------------------------------------

  const isLoadingConversation =
    isOpeningConversation ||
    isLoadingActiveConversation;

  const hasError =
    hasRequestError ||
    hasStreamError ||
    hasActiveConversationError;

  // ---------------------------------------------------------------------------
  // Send message
  // ---------------------------------------------------------------------------

  const sendMessage = useCallback(async () => {
    const prompt = input.trim();

    if (
      !prompt ||
      requestInProgressRef.current ||
      isStreaming ||
      isLoadingConversation ||
      isDeletePending
    ) {
      return;
    }

    requestInProgressRef.current = true;

    setInput('');
    setHasRequestError(false);
    setCanRetry(false);

    clearChatError();

    let conversationId = activeConversationId;
    let requestStarted = false;

    try {
      if (conversationId === null) {
        const conversation = await createConversation(
          prompt.slice(0, 80),
        );

        conversationId = conversation.id;

        activeConversationIdRef.current =
          conversation.id;

        setActiveConversationId(conversation.id);
      }

      requestStarted = true;

      await sendStreamMessage(
        prompt,
        conversationId,
      );
    } catch {
      if (!requestStarted) {
        setInput(prompt);
      }

      setHasRequestError(true);
      setCanRetry(true);
    } finally {
      requestInProgressRef.current = false;
    }
  }, [
    input,
    activeConversationId,
    isStreaming,
    isLoadingConversation,
    isDeletePending,
    createConversation,
    clearChatError,
    sendStreamMessage,
  ]);

  // ---------------------------------------------------------------------------
  // Retry last response
  // ---------------------------------------------------------------------------

  const retryLastMessage = useCallback(async () => {
    if (
      !canRetry ||
      !hasUserMessages ||
      activeConversationId === null ||
      requestInProgressRef.current ||
      isStreaming ||
      isLoadingConversation ||
      isDeletePending
    ) {
      return;
    }

    requestInProgressRef.current = true;

    setCanRetry(false);
    setHasRequestError(false);

    clearChatError();

    try {
      await retryMessage(activeConversationId);
    } catch {
      setCanRetry(true);
      setHasRequestError(true);
    } finally {
      requestInProgressRef.current = false;
    }
  }, [
    canRetry,
    hasUserMessages,
    clearChatError,
    retryMessage,
    activeConversationId,
    isStreaming,
    isLoadingConversation,
    isDeletePending,
  ]);

  // ---------------------------------------------------------------------------
  // Open conversation
  // ---------------------------------------------------------------------------

  const openConversation = useCallback(
    async (conversationId: number) => {
      if (
        requestInProgressRef.current ||
        isStreaming ||
        isLoadingConversation ||
        isDeletePending
      ) {
        return;
      }

      requestInProgressRef.current = true;

      activeConversationIdRef.current =
        conversationId;

      setIsOpeningConversation(true);
      setActiveConversationId(conversationId);

      clearMessages();

      setHasRequestError(false);
      setCanRetry(false);

      clearChatError();

      try {
        const conversation =
          await loadConversation(conversationId);

        setStoredMessages(conversation.messages);

        // Retry availability belongs to this conversation,
        // not to the existence of a user message.
        setCanRetry(
          isRetryableResponseStatus(
            conversation.lastResponseStatus,
          ),
        );
      } catch {
        setHasRequestError(true);
      } finally {
        requestInProgressRef.current = false;
        setIsOpeningConversation(false);
      }
    },
    [
      isStreaming,
      isLoadingConversation,
      isDeletePending,
      loadConversation,
      clearMessages,
      clearChatError,
      setStoredMessages,
    ],
  );

  // ---------------------------------------------------------------------------
  // Start new conversation
  // ---------------------------------------------------------------------------

  const startNewConversation = useCallback(() => {
    if (
      requestInProgressRef.current ||
      isStreaming ||
      isDeletePending
    ) {
      return;
    }

    activeConversationIdRef.current = null;

    setActiveConversationId(null);

    clearMessages();

    setInput('');
    setHasRequestError(false);
    setCanRetry(false);

    clearChatError();
  }, [
    isStreaming,
    isDeletePending,
    clearMessages,
    clearChatError,
  ]);

  // ---------------------------------------------------------------------------
  // Delete conversation
  // ---------------------------------------------------------------------------

  const deleteConversation = useCallback(
    async (conversationId: number) => {
      if (
        requestInProgressRef.current ||
        isStreaming ||
        isDeletePending
      ) {
        return;
      }

      try {
        await deleteConversationRequest(conversationId);

        if (activeConversationId === conversationId) {
          activeConversationIdRef.current = null;

          setActiveConversationId(null);

          clearMessages();

          setInput('');
          setHasRequestError(false);
          setCanRetry(false);

          clearChatError();
        }

        removeConversationFromCache(conversationId);
      } catch {
        // Mutation error is exposed through hasHistoryError.
      }
    },
    [
      activeConversationId,
      isStreaming,
      isDeletePending,
      deleteConversationRequest,
      removeConversationFromCache,
      clearMessages,
      clearChatError,
    ],
  );

  // ---------------------------------------------------------------------------
  // Stop generation
  // ---------------------------------------------------------------------------

  const stopGeneration = useCallback(() => {
    stopStreamGeneration();
  }, [stopStreamGeneration]);

  // ---------------------------------------------------------------------------
  // Public API consumed by the chat page and components
  // ---------------------------------------------------------------------------

  return {
    conversations,
    activeConversationId,
    messages,

    input,
    setInput,

    isStreaming,
    isLoadingHistory,
    isLoadingConversation,
    isDeletingConversationId,

    hasError,
    canRetry,
    hasHistoryError,

    sendMessage,
    retryLastMessage,
    stopGeneration,
    openConversation,
    startNewConversation,
    deleteConversation,
  };
}