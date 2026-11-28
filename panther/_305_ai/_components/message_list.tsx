// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type Accessor,
  type Component,
  For,
  Index,
  Match,
  Show,
  Switch,
} from "solid-js";
import { Button, type CustomMarkdownStyleOptions, t3 } from "../deps.ts";
import {
  resolveSuccessMessage,
  type ToolRegistry,
} from "../_core/tool_engine.ts";
import {
  getToolDisplayProps,
  parseStoredToolInput,
} from "../_core/display_items.ts";
import type {
  AIChatDisplayRegistry,
  DisplayItem,
  MessageStyle,
} from "../_core/types.ts";
import {
  AIChatApprovalDecision,
  AIChatApprovalPending,
} from "./_renderers/approval.tsx";
import { AIChatAssistantCompletedText } from "./_renderers/assistant_completed_text.tsx";
import { AIChatAssistantStreamingText } from "./_renderers/assistant_streaming_text.tsx";
import { AIChatDefaultItem } from "./_renderers/default_item.tsx";
import { SpinningCursor } from "./_renderers/spinning_cursor.tsx";
import { AIChatSystemNotice } from "./_renderers/system_notice.tsx";
import { AIChatThinkingSummary } from "./_renderers/thinking_summary.tsx";
import { AIChatToolError } from "./_renderers/tool_error.tsx";
import { AIChatToolLoading } from "./_renderers/tool_loading.tsx";
import { AIChatToolSuccess } from "./_renderers/tool_success.tsx";
import { ToolDetails } from "./_renderers/_tool_details.tsx";
import { AIChatUserText } from "./_renderers/user_text.tsx";

type Props = {
  displayItems: DisplayItem[];
  isLoading: boolean;
  isStreaming?: boolean;
  // True while the turn is parked on a pending approval decision — the
  // engine is waiting on the USER, so the "Thinking..." fallback must not
  // show (the card/dialog already communicates what is being waited for).
  awaitingDecision?: boolean;
  streamingItems: DisplayItem[];
  // Queued-but-unsent user texts, rendered as a derived tail below the
  // display items — they come straight from the conversation's queue signal,
  // so clearing the queue clears the bubbles by construction and nothing
  // unsent can persist.
  queuedTexts?: string[];
  onTakeBack: () => void;
  customRenderers?: AIChatDisplayRegistry;
  fallbackContent?: Component;
  toolRegistry: ToolRegistry;
  // Resolves the ACTIVE conversation's pending approval decision (Feature
  // 4). The card is a pure view — this callback is a no-op once the
  // decision is already resolved.
  onApprovalDecide?: (accepted: boolean, alwaysThisSession?: boolean) => void;
  userMessageStyle?: MessageStyle;
  assistantMessageStyle?: MessageStyle;
  markdownStyle?: CustomMarkdownStyleOptions;
};

function ofType<T extends DisplayItem["type"]>(
  item: DisplayItem,
  type: T,
): Extract<DisplayItem, { type: T }> | false {
  return item.type === type && (item as Extract<DisplayItem, { type: T }>);
}

export function MessageList(p: Props) {
  const renderItem = (item: DisplayItem) => {
    const registry = p.customRenderers ?? {};

    switch (item.type) {
      case "user_text": {
        const Renderer = registry.userText ?? AIChatUserText;
        return (
          <Renderer
            item={item}
            messageStyle={p.userMessageStyle}
            markdownStyle={p.markdownStyle}
          />
        );
      }
      case "assistant_text": {
        const Renderer = registry.assistantCompletedText ??
          AIChatAssistantCompletedText;
        return (
          <Renderer
            item={item}
            messageStyle={p.assistantMessageStyle}
            markdownStyle={p.markdownStyle}
          />
        );
      }
      case "tool_in_progress": {
        // A tool's own inProgressComponent takes priority over the toolLoading
        // renderer. An input its schema refuses gets the loading card: the
        // call is about to fail on the same parse.
        const metadata = p.toolRegistry.getMetadata(item.toolName);
        const InProgressComponent = metadata?.inProgressComponent;
        const parsed = InProgressComponent
          ? parseStoredToolInput(metadata, item.toolInput)
          : null;
        if (InProgressComponent && parsed) {
          return (
            <InProgressComponent
              input={parsed.input}
              toolUseId={item.toolUseId}
            />
          );
        }
        const Renderer = registry.toolLoading ?? AIChatToolLoading;
        return <Renderer item={item} />;
      }
      case "tool_success": {
        const Renderer = registry.toolSuccess ?? AIChatToolSuccess;
        return <Renderer item={item} />;
      }
      case "tool_error": {
        const Renderer = registry.toolError ?? AIChatToolError;
        return <Renderer item={item} />;
      }
      case "system_notice": {
        const Renderer = registry.systemNotice ?? AIChatSystemNotice;
        return <Renderer item={item} />;
      }
      case "thinking_summary": {
        const Renderer = registry.thinkingSummary ?? AIChatThinkingSummary;
        return <Renderer item={item} />;
      }
      case "approval_pending": {
        const Renderer = registry.approvalPending ?? AIChatApprovalPending;
        return (
          <Renderer
            item={item}
            onDecide={p.onApprovalDecide ?? (() => {})}
          />
        );
      }
      case "approval_decision": {
        const Renderer = registry.approvalDecision ?? AIChatApprovalDecision;
        return <Renderer item={item} />;
      }
      case "tool_display": {
        // The details are drawn even where the card is not (its tool gone,
        // or its stored input refused), so the call stays readable. A label
        // callback takes the input its tool's schema gives, so a call whose
        // card is not drawn gets the default label.
        const metadata = p.toolRegistry.getMetadata(item.toolName);
        const DisplayComponent = metadata?.displayComponent;
        const props = DisplayComponent
          ? getToolDisplayProps(item, metadata)
          : null;
        return (
          <div class="flex flex-col">
            <ToolDetails
              label={resolveSuccessMessage(
                props ? metadata : undefined,
                item.toolName,
                props?.input,
              )}
              toolName={item.toolName}
              input={item.input}
              result={item.result}
            />
            {DisplayComponent && props ? <DisplayComponent {...props} /> : null}
          </div>
        );
      }
      default: {
        const Renderer = registry.default ?? AIChatDefaultItem;
        return <Renderer item={item} />;
      }
    }
  };

  // An Index slot keeps its DOM while its position holds an item, so a card's
  // spinner and a thinking card's expanded state survive the deltas after
  // its start. The slot body runs untracked: the item is read only inside
  // JSX, where it stays live.
  const renderStreamingItem = (item: Accessor<DisplayItem>, index: number) => {
    const registry = p.customRenderers ?? {};
    const StreamingText = registry.assistantStreamingText ??
      AIChatAssistantStreamingText;
    const CompletedText = registry.assistantCompletedText ??
      AIChatAssistantCompletedText;
    const ThinkingSummary = registry.thinkingSummary ?? AIChatThinkingSummary;
    const ToolLoading = registry.toolLoading ?? AIChatToolLoading;
    return (
      <Switch>
        <Match when={ofType(item(), "assistant_text")}>
          {(textItem) => (
            <Show
              when={index === p.streamingItems.length - 1}
              fallback={
                <CompletedText
                  item={textItem()}
                  messageStyle={p.assistantMessageStyle}
                  markdownStyle={p.markdownStyle}
                />
              }
            >
              <StreamingText
                text={textItem().text}
                messageStyle={p.assistantMessageStyle}
                markdownStyle={p.markdownStyle}
              />
            </Show>
          )}
        </Match>
        <Match when={ofType(item(), "thinking_summary")}>
          {(thinkingItem) => <ThinkingSummary item={thinkingItem()} />}
        </Match>
        <Match when={ofType(item(), "tool_in_progress")}>
          {(card) => <ToolLoading item={card()} />}
        </Match>
      </Switch>
    );
  };

  const regularItems = () =>
    p.displayItems.filter((item) => item.type !== "tool_in_progress");
  const toolInProgressItems = () =>
    p.displayItems.filter((item) => item.type === "tool_in_progress");

  return (
    <div class="ui-gap mx-auto flex w-full max-w-(--ai-chat-content-width) flex-col">
      <Show
        when={p.displayItems.length > 0 || p.isStreaming ||
          (p.queuedTexts?.length ?? 0) > 0}
        fallback={p.fallbackContent ? p.fallbackContent({}) : null}
      >
        <For each={regularItems()}>{(item) => renderItem(item)}</For>

        <Index each={p.streamingItems}>{renderStreamingItem}</Index>

        <Show
          when={(p.isStreaming || p.isLoading) &&
            p.streamingItems.length === 0 &&
            toolInProgressItems().length === 0 && !p.awaitingDecision}
        >
          <div class="text-base-content-muted text-sm italic">
            <SpinningCursor class="mr-1 inline-block" />
            Thinking...
          </div>
        </Show>

        <For each={toolInProgressItems()}>{(item) => renderItem(item)}</For>

        <Show when={(p.queuedTexts?.length ?? 0) > 0}>
          <For each={p.queuedTexts}>
            {(text) => renderItem({ type: "user_text", text } as DisplayItem)}
          </For>
          <div
            class="ui-gap-sm flex items-center justify-end"
            data-ai-queued-marker
          >
            <span class="text-base-content-muted text-xs">
              {t3({
                en: "Queued",
                fr: "En attente",
                pt: "Em fila",
                th: "อยู่ในคิว",
              })}
            </span>
            <Button size="sm" outline onClick={() => p.onTakeBack()}>
              {t3({ en: "Edit", fr: "Modifier", pt: "Editar", th: "แก้ไข" })}
            </Button>
          </div>
        </Show>
      </Show>
    </div>
  );
}
