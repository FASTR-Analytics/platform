// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { Index, type JSX, Show } from "solid-js";
import { t3 } from "../deps.ts";
import { type DataAttrs, splitDataAttrs } from "../data_attrs.ts";
import type { Intent } from "../types.ts";
import type { IconName } from "../icons/mod.ts";
import { Button } from "../form_inputs/button.tsx";
import type {
  StateHolderButtonAction,
  StateHolderFormAction,
} from "../special_state/mod.ts";

import { INTENT_BORDER, INTENT_SUBTLE } from "../_internal/intent_classes.ts";
import { CLOSE_LABEL } from "../_internal/labels.ts";

export type CalloutAction =
  & { label: string; iconName?: IconName; disabled?: boolean }
  & (
    | {
      onClick: (e: MouseEvent) => void;
      state?: StateHolderButtonAction | StateHolderFormAction;
      href?: never;
      newTab?: never;
    }
    | { href: string; newTab?: boolean; onClick?: never; state?: never }
  );

type CalloutProps =
  & {
    intent?: Intent;
    pad?: "sm" | "md";
    // Drops the border, leaving just the wash: for callouts that sit inside an
    // already-bordered container, or where the intent need not read at a glance
    // (DOC_UI_COLOR_AND_STATE.md, "Callouts and badges").
    noBorder?: boolean;
    actions?: CalloutAction[];
    onClose?: () => void;
    class?: string;
  }
  & (
    | { title: string; children?: JSX.Element }
    | { title?: string; children: JSX.Element }
  )
  & DataAttrs;

// A `-subtle` wash is never the rest surface of something clickable
// (DOC_UI_COLOR_AND_STATE.md), so a callout never takes a click itself: its
// controls are its actions and its close button.
export function Callout(p: CalloutProps) {
  const [dataAttrs] = splitDataAttrs(p);
  const intent = () => p.intent ?? "primary";
  const border = () => p.noBorder ? "" : `border ${INTENT_BORDER[intent()]}`;
  const pad = () => (p.pad === "sm" ? "ui-pad-sm" : "ui-pad");
  const actions = () => p.actions ?? [];

  return (
    <div
      {...dataAttrs}
      class={[
        INTENT_SUBTLE[intent()],
        border(),
        pad(),
        "ui-gap-sm flex items-start rounded",
        p.class,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {
        /* The row is at least as tall as the size="sm" close button, so a
          message of one line centres on it, as it does on actions beside it. */
      }
      <div
        class="ui-gap-sm flex min-w-0 flex-1 flex-wrap items-center"
        classList={{ "min-h-[var(--ui-form-height-sm)]": !!p.onClose }}
      >
        {
          /* A text node takes no margin, so the stack spacing alone would set
            a title flush on children that are bare text: the column's gap
            sets the title apart whatever the children are, and the stack
            spacing stays between the children's own blocks. */
        }
        <div class="ui-gap-sm flex min-w-0 flex-auto flex-col">
          <Show when={p.title}>
            <div class="font-700">{p.title}</div>
          </Show>
          <div class="ui-spy-sm empty:hidden">{p.children}</div>
        </div>
        <Show when={actions().length > 0}>
          <div class="ui-gap-sm flex flex-wrap">
            {
              /* Kept by position, not by object: a call site writes its
                actions inline, so a change to one's state gives new objects,
                and a list keyed by object would replace the focused button. */
            }
            <Index each={actions()}>
              {(action) => (
                <CalloutActionButton action={action()} intent={intent()} />
              )}
            </Index>
          </div>
        </Show>
      </div>
      <Show when={p.onClose} keyed>
        {(onClose) => (
          <Button
            ghost
            size="sm"
            iconName="x"
            ariaLabel={t3(CLOSE_LABEL)}
            onClick={() => onClose()}
          />
        )}
      </Show>
    </div>
  );
}

// An anchor cannot be disabled, so a disabled link action is drawn as a
// disabled button. The Show is not keyed, so a change that keeps the branch (a
// button action's disabled, a link's href) keeps the button and its focus.
function CalloutActionButton(p: { action: CalloutAction; intent: Intent }) {
  return (
    <Show
      when={!p.action.disabled && p.action.href}
      fallback={
        <Button
          size="sm"
          intent={p.intent}
          iconName={p.action.iconName}
          disabled={p.action.disabled}
          state={p.action.state}
          onClick={p.action.onClick}
        >
          {p.action.label}
        </Button>
      }
    >
      {(href) => (
        <Button
          size="sm"
          intent={p.intent}
          iconName={p.action.iconName}
          href={href()}
          newTab={p.action.newTab}
        >
          {p.action.label}
        </Button>
      )}
    </Show>
  );
}
