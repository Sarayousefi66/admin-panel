import { openai } from '@ai-sdk/openai';

import {
  streamText,
  type ModelMessage,
} from 'ai';

import { NextRequest } from 'next/server';

import { errorResponse } from '@/lib/api-response';

import type {
  ConversationRecord,
} from '@/features/ai-chat/types/ai-chat.types';

import { authorizeApiRequest } from '@/shared/lib/server-auth';

import {
  AiChatServiceError,
  createChatMessageRecord,
  createConversationRecord,
  deleteAssistantMessagesAfterLastUser,
  fetchConversationById,
  fetchConversationMessages,
  updateConversationResponseStatus,
  updateConversationTimestamp,
} from '@/services/ai-chat.service';

function getErrorStatus(error: unknown): number {
  if (
    error instanceof AiChatServiceError &&
    error.status >= 400 &&
    error.status <= 599
  ) {
    return error.status;
  }

  return 503;
}

export async function POST(request: NextRequest) {
  // ---------------------------------------------------------------------------
  // Authentication
  // ---------------------------------------------------------------------------

  const authorization = await authorizeApiRequest(request, [
    'dashboard.view',
  ]);

  if (!authorization.authorized) {
    return authorization.response;
  }

  // ---------------------------------------------------------------------------
  // Validate request
  // ---------------------------------------------------------------------------

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return errorResponse('Invalid request body', 400);
  }

  if (
    typeof body !== 'object' ||
    body === null ||
    !('message' in body) ||
    typeof body.message !== 'string'
  ) {
    return errorResponse('A valid message is required', 400);
  }

  const payload = body as Record<string, unknown>;
  const message = (payload.message as string).trim();

  if (!message || message.length > 2000) {
    return errorResponse(
      'Message must contain between 1 and 2000 characters',
      400,
    );
  }

  if (
    'retry' in payload &&
    typeof payload.retry !== 'boolean'
  ) {
    return errorResponse('Invalid retry value', 400);
  }

  const isRetry = payload.retry === true;

  // ---------------------------------------------------------------------------
  // Prepare conversation and load history
  // ---------------------------------------------------------------------------

  let conversation: ConversationRecord;
  let modelMessages: ModelMessage[];

  try {
    if (payload.conversationId !== undefined) {
      const conversationId = payload.conversationId;

      if (
        typeof conversationId !== 'number' ||
        !Number.isSafeInteger(conversationId) ||
        conversationId <= 0
      ) {
        return errorResponse('Invalid conversation id', 400);
      }

      const existingConversation =
        await fetchConversationById(conversationId);

      if (
        !existingConversation ||
        existingConversation.userId !== authorization.user.id
      ) {
        return errorResponse('Conversation not found', 404);
      }

      conversation = existingConversation;
    } else {
      if (isRetry) {
        return errorResponse(
          'A conversation id is required for retry',
          400,
        );
      }

      conversation = await createConversationRecord(
        authorization.user.id,
        message.slice(0, 80),
      );
    }

    if (isRetry) {
      await deleteAssistantMessagesAfterLastUser(
        conversation.id,
      );
    } else {
      await createChatMessageRecord(
        conversation.id,
        'user',
        message,
      );
    }

    await updateConversationTimestamp(conversation.id);

    const storedMessages =
      await fetchConversationMessages(conversation.id);

    modelMessages = storedMessages
      .slice(-20)
      .map((chatMessage) => ({
        role: chatMessage.role,
        content: chatMessage.content,
      }));

    // Mark this conversation as having an active response.
    await updateConversationResponseStatus(
      conversation.id,
      'pending',
    );
  } catch (error) {
    return errorResponse(
      'Failed to prepare conversation',
      getErrorStatus(error),
    );
  }

  // ---------------------------------------------------------------------------
  // Check API configuration
  // ---------------------------------------------------------------------------

  if (!process.env.OPENAI_API_KEY?.trim()) {
    await updateConversationResponseStatus(
      conversation.id,
      'failed',
    ).catch((error: unknown) => {
      console.error(
        '[AI Chat] Failed to update response status',
        error,
      );
    });

    return errorResponse(
      'AI provider is not configured',
      503,
    );
  }

  const modelId =
    process.env.OPENAI_MODEL?.trim() || 'gpt-6-luna';

  // ---------------------------------------------------------------------------
  // Configure cancellation
  // ---------------------------------------------------------------------------

  const abortController = new AbortController();

  function abortFromRequest() {
    if (!abortController.signal.aborted) {
      abortController.abort(request.signal.reason);
    }
  }

  if (request.signal.aborted) {
    abortFromRequest();
  } else {
    request.signal.addEventListener(
      'abort',
      abortFromRequest,
      { once: true },
    );
  }

  function removeAbortListener() {
    request.signal.removeEventListener(
      'abort',
      abortFromRequest,
    );
  }

  // ---------------------------------------------------------------------------
  // Persist response and its status
  // ---------------------------------------------------------------------------

  let assistantContent = '';

  let finalizationPromise: Promise<void> | null = null;

  function finalizeAssistantResponse(
    status: 'completed' | 'interrupted' | 'failed',
  ): Promise<void> {
    if (!finalizationPromise) {
      finalizationPromise = (async () => {
        if (assistantContent.trim()) {
          await createChatMessageRecord(
            conversation.id,
            'assistant',
            assistantContent,
          );
        }

        await updateConversationResponseStatus(
          conversation.id,
          status,
        );
      })();
    }

    return finalizationPromise;
  }

  // ---------------------------------------------------------------------------
  // Generate real AI response
  // ---------------------------------------------------------------------------

  const result = streamText({
    model: openai(modelId),

    instructions: [
      'You are a helpful and accurate AI assistant.',
      'Respond in the same language as the user.',
      'Keep your answers clear, useful, and well structured.',
      'If you are uncertain about something, say so.',
    ].join(' '),

    messages: modelMessages,

    maxOutputTokens: 1200,

    abortSignal: abortController.signal,

    onChunk({ chunk }) {
      if (chunk.type === 'text-delta') {
        assistantContent += chunk.text;
      }
    },

    onError({ error }) {
      console.error(
        '[AI Chat] Model generation failed',
        error,
      );
    },
  });

  // ---------------------------------------------------------------------------
  // Stream response to frontend
  // ---------------------------------------------------------------------------

  const encoder = new TextEncoder();
  const iterator = result.fullStream[Symbol.asyncIterator]();

  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        while (true) {
          const next = await iterator.next();

          if (next.done) {
            await finalizeAssistantResponse('completed');

            removeAbortListener();
            controller.close();

            return;
          }

          const chunk = next.value;

          if (chunk.type === 'text-delta') {
            controller.enqueue(
              encoder.encode(chunk.text),
            );

            return;
          }

          if (chunk.type === 'error') {
            await finalizeAssistantResponse('failed');

            removeAbortListener();

            controller.error(
              new Error('The AI model could not generate a response'),
            );

            return;
          }

          if (chunk.type === 'abort') {
            await finalizeAssistantResponse('interrupted');

            removeAbortListener();
            controller.close();

            return;
          }
        }
      } catch (error) {
        try {
          await finalizeAssistantResponse('failed');
        } catch (saveError) {
          console.error(
            '[AI Chat] Failed to save response status',
            saveError,
          );
        }

        removeAbortListener();

        controller.error(
          error instanceof Error
            ? error
            : new Error('AI response generation failed'),
        );
      }
    },

    async cancel(reason) {
      if (!abortController.signal.aborted) {
        abortController.abort(reason);
      }

      removeAbortListener();

      try {
        await finalizeAssistantResponse('interrupted');
      } catch (error) {
        console.error(
          '[AI Chat] Failed to save interrupted response',
          error,
        );
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Content-Type-Options': 'nosniff',
      'X-Accel-Buffering': 'no',
    },
  });
}