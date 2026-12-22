// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  ChangeDesc,
  EditorState,
  MarkdownEdit,
  MarkdownSelection,
  Transaction,
  TransactionSpec,
} from "../deps.ts";

// What an input method has written since it started to compose. It is in the
// document as the browser writes it, since an editor that writes it otherwise
// ends the composition, and is inserted as typed text once it is composed.
export type ComposedText = {
  from: number;
  to: number;
  // The source that stood in its place: a selection, or a word it corrects,
  // which can be away from the caret.
  replaced: string;
};

// The text composed once a change is made while it is. A change of another
// author, as a binding makes one, is none of it, and moves it; one inside it
// leaves none to settle.
export function followComposedText(
  composed: ComposedText | undefined,
  transaction: Transaction,
): ComposedText | undefined {
  return transaction.isUserEvent(INPUT_EVENT)
    ? addWritten(composed, transaction)
    : composed && moveComposed(composed, transaction.changes);
}

// What makes of composed text typed text; undefined where it is that already.
export function settleComposedText(
  state: EditorState,
  { from, to, replaced }: ComposedText,
  insert: (
    source: string,
    selection: MarkdownSelection,
    text: string,
  ) => MarkdownEdit | undefined,
): TransactionSpec | undefined {
  const before = state.update({ changes: { from, to, insert: replaced } });
  const edit = insert(
    before.newDoc.toString(),
    { anchor: from, head: from + replaced.length },
    state.sliceDoc(from, to),
  );
  if (edit === undefined) {
    return undefined;
  }
  const changes = before.changes.compose(before.state.changes(edit.changes));
  return changes.apply(state.doc).eq(state.doc)
    ? undefined
    : { changes, selection: edit.selection };
}

// CodeMirror's name for what a person writes, which is every change it makes of
// what the browser writes.
const INPUT_EVENT = "input";

function addWritten(
  composed: ComposedText | undefined,
  { changes, startState }: Transaction,
): ComposedText | undefined {
  let written = composed;
  changes.iterChangedRanges((changedFrom, changedTo) => {
    const { from, to, replaced } = written ?? {
      from: changedFrom,
      to: changedTo,
      replaced: startState.sliceDoc(changedFrom, changedTo),
    };
    const first = Math.min(from, changedFrom);
    const last = Math.max(to, changedTo);
    written = {
      from: first,
      to: last,
      replaced: startState.sliceDoc(first, from) + replaced +
        startState.sliceDoc(to, last),
    };
  });
  return written && {
    ...written,
    from: changes.mapPos(written.from, -1),
    to: changes.mapPos(written.to, 1),
  };
}

// Text another author writes at an edge of it stays outside it. Text they write
// inside it cannot be told from it by its two ends, so it all stays as it reads.
function moveComposed(
  { from, to, replaced }: ComposedText,
  changes: ChangeDesc,
): ComposedText | undefined {
  let isChanged = false;
  changes.iterChangedRanges((changedFrom, changedTo) => {
    isChanged ||= changedFrom < to && changedTo > from;
  });
  const movedFrom = changes.mapPos(from, 1);
  return isChanged ? undefined : {
    from: movedFrom,
    to: Math.max(movedFrom, changes.mapPos(to, -1)),
    replaced,
  };
}
