
import type { Metadata } from 'next';

import { AiChatPageView } from '@/features/ai-chat/components/ai-chat-page-view';

export const metadata: Metadata = {
  title: 'AI Chat',
};

export default function AiChatPage() {
  return <AiChatPageView />;
}
