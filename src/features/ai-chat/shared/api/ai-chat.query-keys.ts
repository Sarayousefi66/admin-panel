export const aiChatKeys = {
  all: ['ai-chat'] as const,

  conversations: () =>
    [...aiChatKeys.all, 'conversations'] as const,

  conversation: (conversationId: number) =>
    [...aiChatKeys.all, 'conversation', conversationId] as const,
};