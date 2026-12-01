
'use client';

import { Bot } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { DashboardLayout } from '@/shared/components/layout/dashboard-layout';

import { useAiChat } from '../hooks/use-ai-chat';

import { AiChatPanel } from './ai-chat-panel';
import { ConversationHistory } from './conversation-history';

export function AiChatPageView() {
  const t = useTranslations('aiChat');
  const chat = useAiChat();

  return (
    <DashboardLayout>
      <div className="flex min-h-full flex-col gap-5">
        <header className="flex items-center gap-3 border-b border-border/70 pb-5">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Bot aria-hidden="true" className="size-5" />
          </div>

          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight">
              {t('title')}
            </h1>
          </div>
        </header>

        <div className="grid min-h-0 gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
          <ConversationHistory
            conversations={chat.conversations}
            activeConversationId={chat.activeConversationId}
            isLoadingHistory={chat.isLoadingHistory}
            isLoadingConversation={chat.isLoadingConversation}
            isStreaming={chat.isStreaming}
            isDeletingConversationId={
              chat.isDeletingConversationId
            }
            hasHistoryError={chat.hasHistoryError}
            onNewChat={chat.startNewConversation}
            onSelectConversation={chat.openConversation}
            onDeleteConversation={chat.deleteConversation}
          />

          <AiChatPanel chat={chat} />
        </div>
      </div>
    </DashboardLayout>
  );
}
