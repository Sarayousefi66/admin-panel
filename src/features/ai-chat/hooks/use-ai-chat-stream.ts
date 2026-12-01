'use client';

import { useChat } from '@ai-sdk/react';

import {
    TextStreamChatTransport,
    type UIMessage,
} from 'ai';

import {
    useCallback,
    useMemo,
} from 'react';

import type {
    ChatMessageRecord,
} from '@/features/ai-chat/types/ai-chat.types';

import {
    mapStoredMessages,
    mapUiMessages,
} from '../shared/lib/ai-chat.mappers';

export interface AiChatStreamFinishEvent {
  isAbort?: boolean;
  isDisconnect?: boolean;
  isError?: boolean;
}

interface UseAiChatStreamOptions {
  onFinish: (
    event: AiChatStreamFinishEvent,
  ) => void;

  onError: () => void;
}

export function useAiChatStream({
  onFinish,
  onError,
}: UseAiChatStreamOptions) {
  // Configure the connection to our streaming API.
  const transport = useMemo(
    () =>
      new TextStreamChatTransport<UIMessage>({
        api: '/api/ai/chat',

        prepareSendMessagesRequest: ({
          messages,
          body,
          trigger,
        }) => {
          const latestUserMessage = [...messages]
            .reverse()
            .find((message) => message.role === 'user');

          const message = latestUserMessage?.parts
            .flatMap((part) =>
              part.type === 'text' ? [part.text] : [],
            )
            .join('')
            .trim();

          const requestBody = (body ?? {}) as {
            conversationId?: unknown;
            retry?: unknown;
          };

          const conversationId =
            requestBody.conversationId;

          if (
            typeof conversationId !== 'number' ||
            !Number.isSafeInteger(conversationId) ||
            conversationId <= 0
          ) {
            throw new Error('Invalid conversation id');
          }

          if (!message) {
            throw new Error('A valid message is required');
          }

          return {
            body: {
              conversationId,
              message,
              retry:
                requestBody.retry === true ||
                trigger === 'regenerate-message',
            },
          };
        },
      }),
    [],
  );

  // AI SDK manages the message stream.
  const {
    messages: sdkMessages,
    sendMessage: sendSdkMessage,
    regenerate,
    stop,
    setMessages: setSdkMessages,
    clearError,
    status,
    error,
  } = useChat({
    transport,
    onFinish,
    onError,
  });

  // Convert SDK messages into the format used by our UI.
  const messages = useMemo(
    () => mapUiMessages(sdkMessages),
    [sdkMessages],
  );

  const hasUserMessages = sdkMessages.some(
    (message) => message.role === 'user',
  );

  const isStreaming =
    status === 'submitted' ||
    status === 'streaming';

  // Send a new message.
  const sendMessage = useCallback(
    (
      message: string,
      conversationId: number,
    ) => {
      return sendSdkMessage(
        {
          text: message,
        },
        {
          body: {
            conversationId,
            retry: false,
          },
        },
      );
    },
    [sendSdkMessage],
  );

  // Retry the latest user message.
  const retryMessage = useCallback(
    (conversationId: number) => {
      return regenerate({
        body: {
          conversationId,
          retry: true,
        },
      });
    },
    [regenerate],
  );

  // Restore messages from the database.
  const setStoredMessages = useCallback(
    (storedMessages: ChatMessageRecord[]) => {
      setSdkMessages(
        mapStoredMessages(storedMessages),
      );
    },
    [setSdkMessages],
  );

  // Clear the current chat messages.
  const clearMessages = useCallback(() => {
    setSdkMessages([]);
  }, [setSdkMessages]);

  const stopGeneration = useCallback(() => {
    stop();
  }, [stop]);

  const clearChatError = useCallback(() => {
    clearError();
  }, [clearError]);

  return {
    messages,
    hasUserMessages,
    isStreaming,
    hasError: error !== undefined,

    sendMessage,
    retryMessage,
    setStoredMessages,
    clearMessages,
    stopGeneration,
    clearChatError,
  };
}