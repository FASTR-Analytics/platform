// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  FigureInputs,
  PrimitiveItem,
  TranslatableString,
} from "./deps.ts";
import { describerOf } from "./_internal/describers.ts";
import { joinSentences } from "./_internal/language.ts";
import type { ResolvedOptions } from "./_internal/values.ts";

export type FigureDescriptionOptions = {
  // Values stated however many values the figure has, each with its rank:
  // every value whose item holds every member a given item names.
  alwaysStated?: PrimitiveItem[];
  // A figure with at most this many values has each stated; one with more is
  // summarised. 50 when absent.
  listValuesUpTo?: number;
};

const LIST_VALUES_UP_TO = 50;

function resolveOptions(
  options: FigureDescriptionOptions | undefined,
): ResolvedOptions {
  return {
    alwaysStated: options?.alwaysStated ?? [],
    listValuesUpTo: options?.listValuesUpTo ?? LIST_VALUES_UP_TO,
  };
}

// What a figure shows, read from its inputs alone, so the same at any size.
// It says nothing of how the figure fits a rect: describeFigureFit says that,
// from a measure. A caller that wants both calls both, this one first.
export function describeFigure(
  inputs: FigureInputs,
  options?: FigureDescriptionOptions,
): TranslatableString {
  return joinSentences(
    describerOf(inputs).describe(inputs, resolveOptions(options)),
  );
}

// What a figure shows, for a person who cannot see it: its kind and title,
// what it compares, and its highest and lowest values, in at most three
// sentences.
export function getFigureAltText(
  inputs: FigureInputs,
  options?: Pick<FigureDescriptionOptions, "alwaysStated">,
): TranslatableString {
  return joinSentences(
    describerOf(inputs).altText(inputs, resolveOptions(options)),
  );
}
