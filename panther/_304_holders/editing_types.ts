// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  Extension,
  ItemTarget,
  MarkdownLineMarks,
  MarkdownSelection,
} from "./deps.ts";

// Another person on the same picture, as the consumer describes them.
export type HolderPeer = {
  label: string;
  // Any CSS colour.
  color: string;
  selected: ItemTarget[];
  // Offsets in the source of its target's text.
  textSelection?: { target: ItemTarget; anchor: number; head: number };
};

// What a text is bound to while it is edited: the text as that has it, and the
// extensions that keep it and the editor's document the same, with an undo of
// their own.
export type HolderTextBinding = { text: string; extensions: Extension[] };

// Whether what is selected, or at a caret what is typed next, is bold or italic,
// and the list, the heading and the quote that the line of the selection's head
// is in.
export type HolderTextMarks =
  & { bold: boolean; italic: boolean }
  & MarkdownLineMarks;

// The editor of the text being edited, for what acts on it from outside the
// holder, as a toolbar does. Each of its commands gives the editor the focus, and
// does nothing once the edit has ended. A plain text has no marks and takes none.
export type HolderTextEditor = {
  target: ItemTarget;
  isMarkdown: boolean;
  marks: () => HolderTextMarks;
  toggleStyle: (style: "bold" | "italic") => void;
  toggleList: (listType: "bullet" | "numbered") => void;
  indentList: (direction: "in" | "out") => void;
  setHeadingLevel: (level: MarkdownLineMarks["headingLevel"]) => void;
  toggleQuote: () => void;
  // Offsets in the source, those given to `select` clamped to it.
  selection: () => MarkdownSelection;
  select: (anchor: number, head: number) => void;
  focus: () => void;
};

// A press on an element that carries this attribute, or inside one, leaves the
// text being edited as it is, for a toolbar that acts on it.
export const KEEPS_EDITING_ATTRIBUTE = "data-keeps-editing";
