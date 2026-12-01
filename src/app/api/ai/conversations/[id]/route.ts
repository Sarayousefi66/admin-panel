import { NextRequest } from 'next/server';

import {
    errorResponse,
    successResponse,
} from '@/lib/api-response';

import { authorizeApiRequest } from '@/shared/lib/server-auth';

import {
    AiChatServiceError,
    deleteConversationAndMessages,
    fetchConversationById,
    fetchConversationMessages,
} from '@/services/ai-chat.service';

interface RouteContext {
  params: Promise<{
    id: string;
  }>;
}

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

async function getValidConversationId(
  context: RouteContext,
): Promise<number | null> {
  const { id } = await context.params;
  const conversationId = Number(id);

  if (
    !Number.isSafeInteger(conversationId) ||
    conversationId <= 0
  ) {
    return null;
  }

  return conversationId;
}

export async function GET(
  request: NextRequest,
  context: RouteContext,
) {
  const authorization = await authorizeApiRequest(request, [
    'dashboard.view',
  ]);

  if (!authorization.authorized) {
    return authorization.response;
  }

  const conversationId = await getValidConversationId(context);

  if (conversationId === null) {
    return errorResponse('Invalid conversation id', 400);
  }

  try {
    const conversation = await fetchConversationById(conversationId);

    // Return 404 for both missing and foreign conversations.
    if (
      !conversation ||
      conversation.userId !== authorization.user.id
    ) {
      return errorResponse('Conversation not found', 404);
    }

    const messages = await fetchConversationMessages(conversationId);

    return successResponse({
      ...conversation,
      messages,
    });
  } catch (error) {
    return errorResponse(
      'Failed to retrieve conversation',
      getErrorStatus(error),
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: RouteContext,
) {
  const authorization = await authorizeApiRequest(request, [
    'dashboard.view',
  ]);

  if (!authorization.authorized) {
    return authorization.response;
  }

  const conversationId = await getValidConversationId(context);

  if (conversationId === null) {
    return errorResponse('Invalid conversation id', 400);
  }

  try {
    const conversation = await fetchConversationById(conversationId);

    if (
      !conversation ||
      conversation.userId !== authorization.user.id
    ) {
      return errorResponse('Conversation not found', 404);
    }

    await deleteConversationAndMessages(conversationId);

    return successResponse({
      id: conversationId,
    });
  } catch (error) {
    return errorResponse(
      'Failed to delete conversation',
      getErrorStatus(error),
    );
  }
}