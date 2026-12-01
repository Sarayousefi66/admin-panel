'use client';

import type { FormEvent, KeyboardEvent } from 'react';
import { useEffect, useRef } from 'react';

import {
  Bot,
  RefreshCw,
  Send,
  Square,
  UserRound,
} from 'lucide-react';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';

import type { useAiChat } from '../hooks/use-ai-chat';

interface Props {
  chat: ReturnType<typeof useAiChat>;
}

export function AiChatPanel({ chat }: Props) {
  const t = useTranslations('aiChat');

  const {
    messages,
    input,
    setInput,
    isStreaming,
    isLoadingConversation,
    hasError,
    canRetry,
    sendMessage,
    retryLastMessage,
    stopGeneration,
    activeConversationId,
  } = chat;

  const messagesContainerRef = useRef<HTMLDivElement>(null);

  const shouldAutoScrollRef = useRef(true);

  // Follow new messages only while the user is near the bottom.
  useEffect(() => {
    const container = messagesContainerRef.current;

    if (!container || !shouldAutoScrollRef.current) {
      return;
    }

    container.scrollTop = container.scrollHeight;
  }, [messages]);

  // Scroll to the bottom when a different conversation is opened.
  useEffect(() => {
    shouldAutoScrollRef.current = true;

    const container = messagesContainerRef.current;

    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [activeConversationId]);

  function handleMessagesScroll() {
    const container = messagesContainerRef.current;

    if (!container) {
      return;
    }

    const distanceFromBottom =
      container.scrollHeight -
      container.scrollTop -
      container.clientHeight;

    shouldAutoScrollRef.current = distanceFromBottom < 80;
  }

  function handleSendMessage() {
    shouldAutoScrollRef.current = true;

    void sendMessage();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    handleSendMessage();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();

      handleSendMessage();
    }
  }

  function handleRetry() {
    shouldAutoScrollRef.current = true;

    void retryLastMessage();
  }

  return (
    <Card className="flex h-[calc(100svh-13rem)] min-h-[320px] max-h-[720px] flex-col">
      <CardHeader className="shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Bot aria-hidden="true" className="size-4" />
          </div>

          <div>
            <CardTitle>{t('conversationTitle')}</CardTitle>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
        <div
          ref={messagesContainerRef}
          role="log"
          aria-label={t('conversation')}
          aria-live="polite"
          aria-relevant="additions"
          aria-busy={isStreaming || isLoadingConversation}
          tabIndex={0}
          onScroll={handleMessagesScroll}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto rounded-lg bg-muted/30 p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-5"
        >
          {isLoadingConversation && (
            <p
              role="status"
              className="py-4 text-center text-xs text-muted-foreground"
            >
              {t('loadingConversation')}
            </p>
          )}

          {!isLoadingConversation && messages.length === 0 && (
            <div className="flex min-h-full flex-col items-center justify-center gap-3 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Bot aria-hidden="true" className="size-6" />
              </div>

              <h2 className="text-base font-semibold">
                {t('welcomeTitle')}
              </h2>
            </div>
          )}

          {!isLoadingConversation &&
            messages.map((message) => {
              const isUser = message.role === 'user';

              return (
                <div
                  key={message.id}
                  className={`flex ${
                    isUser ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-4 py-3 sm:max-w-[80%] ${
                      isUser
                        ? 'bg-primary text-primary-foreground'
                        : 'border border-border bg-card text-card-foreground'
                    }`}
                  >
                    <div className="mb-2 flex items-center gap-2">
                      {isUser ? (
                        <UserRound
                          aria-hidden="true"
                          className="size-3.5"
                        />
                      ) : (
                        <Bot
                          aria-hidden="true"
                          className="size-3.5"
                        />
                      )}

                      <span className="text-[11px] font-semibold">
                        {isUser ? t('you') : t('assistant')}
                      </span>
                    </div>

                    <p className="whitespace-pre-wrap break-words text-sm leading-6">
                      {message.content ||
                        (isStreaming && !isUser
                          ? t('thinking')
                          : '')}
                    </p>
                  </div>
                </div>
              );
            })}
        </div>

        <div className="shrink-0 space-y-3 border-t border-border/70 pt-4">
          {(hasError || canRetry) && (
            <div
              role={hasError ? 'alert' : undefined}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-3 ${
                hasError
                  ? 'border border-destructive/30 bg-destructive/5'
                  : 'border border-border bg-muted/30'
              }`}
            >
              {hasError && (
                <p className="text-xs text-destructive">
                  {t('requestError')}
                </p>
              )}

              {canRetry && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isStreaming || isLoadingConversation}
                  onClick={handleRetry}
                >
                  <RefreshCw aria-hidden="true" />
                  {t('retry')}
                </Button>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-2">
            <label htmlFor="ai-chat-input" className="sr-only">
              {t('messageLabel')}
            </label>

            <div className="flex items-end gap-2">
              <Textarea
                id="ai-chat-input"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t('placeholder')}
                rows={2}
                maxLength={2000}
                disabled={isLoadingConversation}
                aria-describedby="ai-chat-input-hint"
                className="min-h-12 max-h-36 resize-y"
              />

              {isStreaming ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="lg"
                  onClick={stopGeneration}
                >
                  <Square aria-hidden="true" />
                  {t('stop')}
                </Button>
              ) : (
                <Button
                  type="submit"
                  size="lg"
                  disabled={!input.trim() || isLoadingConversation}
                >
                  <Send aria-hidden="true" />
                  {t('send')}
                </Button>
              )}
            </div>

            <p
              id="ai-chat-input-hint"
              className="text-[11px] leading-5 text-muted-foreground"
            >
              {t('inputHint')}
            </p>
          </form>

          <span className="sr-only" aria-live="polite">
            {isStreaming ? t('thinking') : ''}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}