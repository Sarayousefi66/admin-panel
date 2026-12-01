'use client';

import { useState } from 'react';

import { useLocale, useTranslations } from 'next-intl';

import {
  Clock,
  MessageSquare,
  Plus,
  Trash2,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

import { ConfirmDialog } from '@/shared/components/common/confirm-dialog';

import type { ConversationRecord } from '../types/ai-chat.types';

interface Props {
  conversations: ConversationRecord[];
  activeConversationId: number | null;
  isLoadingHistory: boolean;
  isLoadingConversation: boolean;
  isStreaming: boolean;
  isDeletingConversationId: number | null;
  hasHistoryError: boolean;
  onNewChat: () => void;
  onSelectConversation: (id: number) => void;
  onDeleteConversation: (id: number) => void;
}

export function ConversationHistory({
  conversations,
  activeConversationId,
  isLoadingHistory,
  isLoadingConversation,
  isStreaming,
  isDeletingConversationId,
  hasHistoryError,
  onNewChat,
  onSelectConversation,
  onDeleteConversation,
}: Props) {
  const t = useTranslations('aiChat');
  const locale = useLocale();

  const [selectedConversationId, setSelectedConversationId] =
    useState<number | null>(null);

  const selectedConversation =
    conversations.find(
      (conversation) =>
        conversation.id === selectedConversationId,
    ) ?? null;

  const isDeleteDialogOpen = selectedConversation !== null;

  const isDeletingSelectedConversation =
    selectedConversation !== null &&
    isDeletingConversationId === selectedConversation.id;

  function formatDate(value: string) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return '';
    }

    return new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
    }).format(date);
  }

  function handleDeleteClick(conversationId: number) {
    setSelectedConversationId(conversationId);
  }

  function handleDeleteConfirm() {
    if (!selectedConversation) {
      return;
    }

    onDeleteConversation(selectedConversation.id);
  }

  function handleDeleteDialogOpenChange(open: boolean) {
    if (!open && !isDeletingSelectedConversation) {
      setSelectedConversationId(null);
    }
  }

  return (
    <>
      <Card className="flex h-[calc(100svh-13rem)] min-h-[320px] max-h-[720px] flex-col gap-3 p-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-sm font-semibold">
            {t('historyTitle')}
          </h2>

          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label={t('newChat')}
            title={t('newChat')}
            disabled={isStreaming || isLoadingConversation}
            onClick={onNewChat}
          >
            <Plus aria-hidden="true" />
          </Button>
        </div>

        <Button
          type="button"
          variant="secondary"
          className="w-full justify-start"
          disabled={isStreaming || isLoadingConversation}
          onClick={onNewChat}
        >
          <Plus aria-hidden="true" />
          {t('newChat')}
        </Button>

        {hasHistoryError && (
          <p role="alert" className="px-2 text-xs text-destructive">
            {t('historyError')}
          </p>
        )}

        <div
          aria-label={t('historyTitle')}
          className="min-h-0 flex-1 space-y-1 overflow-y-auto"
        >
          {isLoadingHistory && (
            <p className="px-2 py-4 text-xs text-muted-foreground">
              {t('loadingHistory')}
            </p>
          )}

          {!isLoadingHistory && conversations.length === 0 && (
            <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
              <Clock
                aria-hidden="true"
                className="size-6 text-muted-foreground"
              />

              <p className="text-xs leading-5 text-muted-foreground">
                {t('noConversations')}
              </p>
            </div>
          )}

          {conversations.map((conversation) => {
            const isActive =
              activeConversationId === conversation.id;

            const isDeleting =
              isDeletingConversationId === conversation.id;

            const isDisabled =
              isStreaming ||
              isLoadingConversation ||
              isDeleting;

            return (
              <div
                key={conversation.id}
                className={`flex items-center gap-1 rounded-lg border p-1 transition-colors ${
                  isActive
                    ? 'border-primary/30 bg-primary/5'
                    : 'border-transparent hover:bg-muted/70'
                }`}
              >
                <button
                  type="button"
                  disabled={isDisabled}
                  aria-pressed={isActive}
                  onClick={() =>
                    onSelectConversation(conversation.id)
                  }
                  className="flex min-w-0 flex-1 items-start gap-2 rounded-md p-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <MessageSquare
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                  />

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">
                      {conversation.title}
                    </span>

                    <span className="mt-1 block text-[10px] text-muted-foreground">
                      {formatDate(conversation.updatedAt)}
                    </span>
                  </span>
                </button>

                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  disabled={isDisabled}
                  aria-label={t('deleteConversation', {
                    title: conversation.title,
                  })}
                  title={t('deleteConversation', {
                    title: conversation.title,
                  })}
                  onClick={() =>
                    handleDeleteClick(conversation.id)
                  }
                >
                  <Trash2
                    aria-hidden="true"
                    className="text-muted-foreground"
                  />
                </Button>
              </div>
            );
          })}
        </div>
      </Card>

      <ConfirmDialog
        open={isDeleteDialogOpen}
        onOpenChange={handleDeleteDialogOpenChange}
        description={
          selectedConversation
            ? t('confirmDelete', {
                title: selectedConversation.title,
              })
            : undefined
        }
        loading={isDeletingSelectedConversation}
        onConfirm={handleDeleteConfirm}
      />
    </>
  );
}