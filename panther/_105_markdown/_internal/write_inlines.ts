// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { MarkdownInline } from "../types.ts";

export type InlineEmphasis =
  (MarkdownInline & { type: "code-inline" })["style"];

export type EmphasisMarker = "*" | "**";

// How each marker is written: markdown reads `_` and `__` as it does `*` and
// `**`, but for inside a word.
export type EmphasisWriting = Record<EmphasisMarker, string>;

export const ASTERISKS: EmphasisWriting = { "*": "*", "**": "**" };

// A part of a line in one emphasis, and the source of what it holds.
export type EmphasisRun = { markers: EmphasisMarker[]; body: string };

export const LINE_BREAK_TAG = "<br>";

// A link with no text, which parses to nothing.
export const EMPTY_LINK = "[]()";

export function markersOf(emphasis: InlineEmphasis): EmphasisMarker[] {
  switch (emphasis) {
    case "bold-italic":
      return ["*", "**"];
    case "bold":
      return ["**"];
    case "italic":
      return ["*"];
    case undefined:
      return [];
  }
}

// Bold and italic are written as nested markers, so a change of emphasis
// closes and opens only the marker that changes, with a run's edge whitespace
// outside them, because CommonMark reads a marker before a space as no opener
// and one after a space as no closer. That whitespace can lose its emphasis,
// and CommonMark's flanking rules misread some changes inside a word, so what
// is written has to be parsed back; `separateEmphasisString` is the fallback.
export function nestedEmphasisString(
  runs: EmphasisRun[],
  writing: EmphasisWriting = ASTERISKS,
): string {
  const reach = markerReach(runs);
  const write = (marker: EmphasisMarker) => writing[marker];
  let out = "";
  let open: EmphasisMarker[] = [];
  let pendingSpace = "";
  runs.forEach((run, i) => {
    const core = run.body.trim();
    if (core === "") {
      pendingSpace += run.body;
      return;
    }
    const firstToClose = open.findIndex((m) => !run.markers.includes(m));
    const keep = firstToClose === -1 ? open.length : firstToClose;
    out += open.slice(keep).reverse().map(write).join("");
    open = open.slice(0, keep);
    const toOpen = run.markers
      .filter((m) => !open.includes(m))
      .sort((a, b) => reach[i][b] - reach[i][a]);
    out += pendingSpace + leadingWhitespace(run.body) +
      toOpen.map(write).join("") + core;
    open = [...open, ...toOpen];
    pendingSpace = trailingWhitespace(run.body);
  });
  return out + [...open].reverse().map(write).join("") + pendingSpace;
}

// An empty link between two runs is punctuation beside their markers, so
// CommonMark reads each marker as an opener or a closer whatever the runs hold,
// once the whitespace at their edges is written as entities.
export function separateEmphasisString(runs: EmphasisRun[]): string {
  return runs.map(({ markers, body }) =>
    markers.length === 0
      ? body
      : markers.join("") + encodeEdgeWhitespace(body) + markers.join("")
  ).join(EMPTY_LINK);
}

// A fence one backtick longer than the longest run inside, padded with a
// space where an edge backtick would be read as the fence, or where markdown-it
// would strip one of the text's own edge spaces: of a text of spaces alone too,
// which CommonMark leaves as it is.
export function codeSpan(text: string): string {
  const fence = "`".repeat(longestBacktickRun(text) + 1);
  const pad = /^`|`$|^ .+ $/.test(text) ? " " : "";
  return `${fence}${pad}${text}${pad}${fence}`;
}

export function longestBacktickRun(text: string): number {
  return Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
}

export function linkDestination(url: string): string {
  return url.replace(/[()<>\\&]/g, "\\$&");
}

// CommonMark lets a backslash escape any ASCII punctuation, so escaping all
// of it writes a parsed run back as text that parses as that text alone.
export function escapeMarkdownText(text: string): string {
  return text.replace(/[!-\/:-@[-`{-~]/g, "\\$&");
}

// Whitespace at a line's edge is dropped by the parser, so it is written as
// entities.
export function encodeEdgeWhitespace(text: string): string {
  return text.replace(/^\s+|\s+$/g, encodeWhitespace);
}

export function encodeWhitespace(whitespace: string): string {
  return [...whitespace].map((char) =>
    char === "\n" ? LINE_BREAK_TAG : `&#${char.charCodeAt(0)};`
  ).join("");
}

// How many runs from each one on keep each marker, blank runs skipped, so the
// marker that stays open longer is opened first and closed last.
function markerReach(
  runs: EmphasisRun[],
): Record<EmphasisMarker, number>[] {
  const reach: Record<EmphasisMarker, number>[] = [];
  let next: Record<EmphasisMarker, number> = { "*": 0, "**": 0 };
  for (let i = runs.length - 1; i >= 0; i--) {
    if (runs[i].body.trim() !== "") {
      next = {
        "*": runs[i].markers.includes("*") ? next["*"] + 1 : 0,
        "**": runs[i].markers.includes("**") ? next["**"] + 1 : 0,
      };
    }
    reach[i] = next;
  }
  return reach;
}

function leadingWhitespace(text: string): string {
  return text.slice(0, text.length - text.trimStart().length);
}

function trailingWhitespace(text: string): string {
  return text.slice(text.trimEnd().length);
}
