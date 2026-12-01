import { NextRequest } from 'next/server';

import {
    errorResponse,
    successResponse,
} from '@/lib/api-response';

import { authorizeApiRequest } from '@/shared/lib/server-auth';

import {
    AiChatServiceError,
    createConversationRecord,
    fetchConversationsForUser,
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

export async function GET(request: NextRequest) {
  const authorization = await authorizeApiRequest(request, [
    'dashboard.view',
  ]);

  if (!authorization.authorized) {
    return authorization.response;
  }

  try {
    const conversations = await fetchConversationsForUser(
      authorization.user.id,
    );

    return successResponse(conversations);
  } catch (error) {
    return errorResponse(
      'Failed to retrieve conversations',
      getErrorStatus(error),
    );
  }
}

export async function POST(request: NextRequest) {
  const authorization = await authorizeApiRequest(request, [
    'dashboard.view',
  ]);

  if (!authorization.authorized) {
    return authorization.response;
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return errorResponse('Invalid request body', 400);
  }

  if (
    typeof body !== 'object' ||
    body === null ||
    !('title' in body) ||
    typeof body.title !== 'string'
  ) {
    return errorResponse('A valid conversation title is required', 400);
  }

  const title = body.title.trim();

  if (!title || title.length > 80) {
    return errorResponse(
      'Conversation title must contain between 1 and 80 characters',
      400,
    );
  }

  try {
    const conversation = await createConversationRecord(
      authorization.user.id,
      title,
    );

    return successResponse(
      conversation,
      'Conversation created',
      201,
    );
  } catch (error) {
    return errorResponse(
      'Failed to create conversation',
      getErrorStatus(error),
    );
  }
}