import type { UIMessage } from 'ai';

import type {
    ChatMessageRecord,
} from '@/features/ai-chat/types/ai-chat.types';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

/**
 * Converts messages stored in the database
 * into the format required by AI SDK.
 */
export function mapStoredMessages(
  messages: ChatMessageRecord[],
): UIMessage[] {
  return messages.map((message) => ({
    id: String(message.id),
    role: message.role,
    parts: [
      {
        type: 'text',
        text: message.content,
      },
    ],
  }));
}

/**
 * Converts AI SDK messages into the simple format
 * consumed by the chat UI.
 */
export function mapUiMessages(
  messages: UIMessage[],
): ChatMessage[] {
  return messages.flatMap((message) => {
    if (
      message.role !== 'user' &&
      message.role !== 'assistant'
    ) {
      return [];
    }

    return [
      {
        id: message.id,
        role: message.role,
        content: message.parts
          .flatMap((part) =>
            part.type === 'text' ? [part.text] : [],
          )
          .join(''),
      },
    ];
  });
}