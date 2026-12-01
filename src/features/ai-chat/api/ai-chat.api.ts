
import type {
    ConversationRecord,
    ConversationWithMessages,
} from '@/features/ai-chat/types/ai-chat.types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

async function readApiData<T>(
  response: Response,
  fallbackMessage: string,
): Promise<T> {
  let payload: unknown;

  try {
    payload = await response.json();
  } catch {
    throw new Error(fallbackMessage);
  }

  if (
    !response.ok ||
    !isRecord(payload) ||
    payload.success !== true ||
    !('data' in payload)
  ) {
    const message =
      isRecord(payload) &&
      typeof payload.message === 'string'
        ? payload.message
        : fallbackMessage;

    throw new Error(message);
  }

  return payload.data as T;
}

export async function fetchConversations(): Promise<
  ConversationRecord[]
> {
  const response = await fetch('/api/ai/conversations', {
    cache: 'no-store',
  });

  return readApiData(
    response,
    'Failed to load conversations',
  );
}

export async function createConversation(
  title: string,
): Promise<ConversationRecord> {
  const response = await fetch('/api/ai/conversations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title }),
  });

  return readApiData(
    response,
    'Failed to create conversation',
  );
}

export async function fetchConversation(
  conversationId: number,
): Promise<ConversationWithMessages> {
  const response = await fetch(
    `/api/ai/conversations/${conversationId}`,
    { cache: 'no-store' },
  );

  return readApiData(
    response,
    'Failed to load conversation',
  );
}

export async function removeConversation(
  conversationId: number,
): Promise<void> {
  const response = await fetch(
    `/api/ai/conversations/${conversationId}`,
    { method: 'DELETE' },
  );

  await readApiData<{ id: number }>(
    response,
    'Failed to delete conversation',
  );
}

interface StreamAiChatOptions {
  conversationId: number;
  message: string;
  retry?: boolean;
  signal: AbortSignal;
  onChunk: (chunk: string) => void;
}

export async function streamAiChatResponse({
  conversationId,
  message,
  retry = false,
  signal,
  onChunk,
}: StreamAiChatOptions): Promise<void> {
  const response = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      conversationId,
      message,
      retry,
    }),
    signal,
  });

  if (!response.ok) {
    let errorMessage = 'Failed to generate response';

    try {
      const payload: unknown = await response.json();

      if (
        isRecord(payload) &&
        typeof payload.message === 'string'
      ) {
        errorMessage = payload.message;
      }
    } catch {
      // Keep the fallback error message.
    }

    throw new Error(errorMessage);
  }

  if (!response.body) {
    throw new Error('Streaming response is not available');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  try {
    while (true) {
      const { value, done } = await reader.read();

      if (done) {
        break;
      }

      const chunk = decoder.decode(value, {
        stream: true,
      });

      if (chunk) {
        onChunk(chunk);
      }
    }

    const remaining = decoder.decode();

    if (remaining) {
      onChunk(remaining);
    }
  } finally {
    reader.releaseLock();
  }
}
