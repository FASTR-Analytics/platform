// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { getIntlLocale, getLanguage } from "./translate.ts";
import type { Language } from "./translate.ts";

type TimeAgoStep = {
  unit: Intl.RelativeTimeFormatUnit;
  seconds: number;
  below: number;
};

const SECONDS_PER_DAY = 24 * 60 * 60;

const TIME_AGO_STEPS: TimeAgoStep[] = [
  { unit: "minute", seconds: 60, below: 60 },
  { unit: "hour", seconds: 60 * 60, below: 24 },
  { unit: "day", seconds: SECONDS_PER_DAY, below: 7 },
  { unit: "week", seconds: 7 * SECONDS_PER_DAY, below: 5 },
  { unit: "month", seconds: 30 * SECONDS_PER_DAY, below: 12 },
];

const SECONDS_PER_YEAR = 365 * SECONDS_PER_DAY;

export function formatTimeAgo(
  date: Date,
  language: Language = getLanguage(),
): string {
  const msAgo = Date.now() - date.getTime();
  const elapsed = Math.floor(Math.abs(msAgo) / 1000);
  const direction = msAgo < 0 ? 1 : -1;
  const rtf = new Intl.RelativeTimeFormat(getIntlLocale(language), {
    numeric: "auto",
  });
  if (elapsed < 60) {
    return rtf.format(0, "second");
  }
  for (const step of TIME_AGO_STEPS) {
    const n = Math.floor(elapsed / step.seconds);
    if (n < step.below) {
      return rtf.format(direction * n, step.unit);
    }
  }
  const years = Math.max(1, Math.floor(elapsed / SECONDS_PER_YEAR));
  return rtf.format(direction * years, "year");
}
