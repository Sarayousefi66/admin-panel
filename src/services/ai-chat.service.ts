import { fetchMockApi } from '@/shared/lib/mock-api';

import type {
  ChatMessageRecord,
  ChatMessageRole,
  ChatResponseStatus,
  ConversationRecord,
} from '@/features/ai-chat/types/ai-chat.types';

export class AiChatServiceError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'AiChatServiceError';
  }
}

async function readResponse<T>(
  response: Response,
  errorMessage: string,
): Promise<T> {
  if (!response.ok) {
    throw new AiChatServiceError(
      errorMessage,
      response.status,
    );
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new AiChatServiceError(
      'Invalid response from AI Chat database',
      502,
    );
  }
}

export async function fetchConversationsForUser(
  userId: number,
): Promise<ConversationRecord[]> {
  const params = new URLSearchParams({
    userId: String(userId),
    _sort: 'updatedAt',
    _order: 'desc',
  });

  const response = await fetchMockApi(
    `/conversations?${params.toString()}`,
  );

  const data = await readResponse<unknown>(
    response,
    'Failed to fetch conversations',
  );

  if (!Array.isArray(data)) {
    throw new AiChatServiceError(
      'Invalid conversations response',
      502,
    );
  }

  return data as ConversationRecord[];
}

export async function fetchConversationById(
  conversationId: number,
): Promise<ConversationRecord | null> {
  const response = await fetchMockApi(
    `/conversations/${encodeURIComponent(String(conversationId))}`,
  );

  if (response.status === 404) {
    return null;
  }

  return readResponse<ConversationRecord>(
    response,
    'Failed to fetch conversation',
  );
}

export async function createConversationRecord(
  userId: number,
  title: string,
): Promise<ConversationRecord> {
  const now = new Date().toISOString();

  const response = await fetchMockApi('/conversations', {
    method: 'POST',
    body: JSON.stringify({
      userId,
      title,
      createdAt: now,
      updatedAt: now,
    }),
  });

  return readResponse<ConversationRecord>(
    response,
    'Failed to create conversation',
  );
}

export async function fetchConversationMessages(
  conversationId: number,
): Promise<ChatMessageRecord[]> {
  const params = new URLSearchParams({
    conversationId: String(conversationId),
    _sort: 'createdAt',
    _order: 'asc',
  });

  const response = await fetchMockApi(
    `/chatMessages?${params.toString()}`,
  );

  const data = await readResponse<unknown>(
    response,
    'Failed to fetch conversation messages',
  );

  if (!Array.isArray(data)) {
    throw new AiChatServiceError(
      'Invalid conversation messages response',
      502,
    );
  }

  return data as ChatMessageRecord[];
}

export async function createChatMessageRecord(
  conversationId: number,
  role: ChatMessageRole,
  content: string,
): Promise<ChatMessageRecord> {
  const response = await fetchMockApi('/chatMessages', {
    method: 'POST',
    body: JSON.stringify({
      conversationId,
      role,
      content,
      createdAt: new Date().toISOString(),
    }),
  });

  return readResponse<ChatMessageRecord>(
    response,
    'Failed to save conversation message',
  );
}

export async function deleteChatMessageRecord(
  messageId: number,
): Promise<void> {
  const response = await fetchMockApi(
    `/chatMessages/${encodeURIComponent(String(messageId))}`,
    { method: 'DELETE' },
  );

  if (!response.ok && response.status !== 404) {
    throw new AiChatServiceError(
      'Failed to delete chat message',
      response.status,
    );
  }
}

/**
 * Deletes messages one by one to avoid concurrent writes
 * to the JSON Server database file.
 */
async function deleteMessagesSequentially(
  messages: ChatMessageRecord[],
): Promise<void> {
  for (const message of messages) {
    await deleteChatMessageRecord(message.id);
  }
}

export async function deleteAssistantMessagesAfterLastUser(
  conversationId: number,
): Promise<void> {
  const messages = await fetchConversationMessages(conversationId);

  let lastUserIndex = -1;

  for (
    let index = messages.length - 1;
    index >= 0;
    index -= 1
  ) {
    if (messages[index].role === 'user') {
      lastUserIndex = index;
      break;
    }
  }

  if (lastUserIndex === -1) {
    return;
  }

  const assistantMessages = messages
    .slice(lastUserIndex + 1)
    .filter((message) => message.role === 'assistant');

  await deleteMessagesSequentially(assistantMessages);
}

export async function updateConversationTimestamp(
  conversationId: number,
): Promise<ConversationRecord> {
  const response = await fetchMockApi(
    `/conversations/${encodeURIComponent(String(conversationId))}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        updatedAt: new Date().toISOString(),
      }),
    },
  );

  return readResponse<ConversationRecord>(
    response,
    'Failed to update conversation',
  );
}

export async function updateConversationResponseStatus(
  conversationId: number,
  status: ChatResponseStatus,
): Promise<ConversationRecord> {
  const response = await fetchMockApi(
    `/conversations/${encodeURIComponent(String(conversationId))}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        lastResponseStatus: status,
        updatedAt: new Date().toISOString(),
      }),
    },
  );

  return readResponse<ConversationRecord>(
    response,
    'Failed to update conversation response status',
  );
}

export async function deleteConversationAndMessages(
  conversationId: number,
): Promise<void> {
  const messages = await fetchConversationMessages(conversationId);

  // Complete each database write before starting the next one.
  await deleteMessagesSequentially(messages);

  // Delete the conversation only after its messages are removed.
  const response = await fetchMockApi(
    `/conversations/${encodeURIComponent(String(conversationId))}`,
    { method: 'DELETE' },
  );

  await readResponse<ConversationRecord>(
    response,
    'Failed to delete conversation',
  );
}