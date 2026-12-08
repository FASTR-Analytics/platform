// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { DescriptionParts } from "./common.ts";
import {
  type Lead,
  type ListWhat,
  RANKED,
  SUMMARY,
  VALUE_LIST,
} from "./figure_words.ts";
import { say } from "./language.ts";
import {
  type GroupValue,
  isAlwaysStated,
  isSummarised,
  medianOf,
  type ResolvedOptions,
  topAndBottom,
  type ValuePhrase,
  withRanks,
} from "./values.ts";

// The statistics a summary of one group states beside its ends: its median,
// written as the group's values are, and its range, from its lowest value to
// its highest, each as written.
export type SummaryStats = {
  median?: (n: number) => string;
  range?: true;
};

// A group's values, each stated where the figure is listed, and its count,
// its three highest and lowest and the statistics its type names where it is
// summarised, each always-stated value then stated with its rank.
export function groupSentences(
  lead: Lead,
  what: ListWhat,
  values: readonly GroupValue[],
  listed: boolean,
  options: ResolvedOptions,
  stats: SummaryStats,
): DescriptionParts {
  const ranked = withRanks(values, options);
  if (listed || !isSummarised(ranked)) {
    return [
      say(VALUE_LIST, { lead, what, values: ranked.map((v) => v.phrase) }),
    ];
  }
  const { top, bottom } = topAndBottom(ranked);
  const numbers = ranked.map((v) => v.value);
  return [
    say(SUMMARY, {
      lead,
      what,
      count: ranked.length,
      top: top.map(withoutRank),
      bottom: bottom.map(withoutRank),
      median: stats.median?.(medianOf(numbers)),
      range: stats.range === undefined ? undefined : {
        min: bottom[0].phrase.value,
        max: top[0].phrase.value,
      },
    }),
    ...rankedSentences(ranked, options),
  ];
}

export function withoutRank(v: GroupValue): ValuePhrase {
  const { rank: _rank, ...phrase } = v.phrase;
  return phrase;
}

export function rankedSentences(
  values: readonly GroupValue[],
  options: ResolvedOptions,
): DescriptionParts {
  return values
    .filter((v) => isAlwaysStated(v.item, options))
    .map((v) => say(RANKED, { phrase: v.phrase }));
}
