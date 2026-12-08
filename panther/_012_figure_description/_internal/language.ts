// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  getIntlLocale,
  type Language,
  resolveTS,
  type TranslatableString,
} from "../deps.ts";

export type Format = {
  times: (n: number) => string;
  count: (n: number) => string;
  percent: (share: number) => string;
  list: (items: readonly string[]) => string;
  quote: (s: string) => string;
  name: (ts: TranslatableString) => string;
  capital: (s: string) => string;
};

// A sentence written whole in each language, with what it takes set in.
// Thai separates sentences with a space and ends none with a full stop.
export type Words<A> = Readonly<Record<Language, (a: A, f: Format) => string>>;

function formatFor(
  language: Language,
  quote: (s: string) => string,
  list: (items: readonly string[]) => string,
): Format {
  const locale = getIntlLocale(language);
  const times = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const count = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const percent = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumSignificantDigits: 2,
  });
  return {
    times: (n) => times.format(n),
    count: (n) => count.format(n),
    percent: (share) => percent.format(share),
    list,
    quote,
    name: (ts) => resolveTS(ts, language),
    capital: (s) =>
      s.length === 0 ? s : s[0].toLocaleUpperCase(locale) + s.slice(1),
  };
}

function conjunction(language: Language): (items: readonly string[]) => string {
  const format = new Intl.ListFormat(getIntlLocale(language), {
    type: "conjunction",
  });
  return (items) => format.format(items);
}

// CLDR joins a Thai list's last item with no space before it, which runs a
// name in Latin script into the word before it.
function thaiConjunction(items: readonly string[]): string {
  return items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(" ")} และ ${items[items.length - 1]}`;
}

const FORMAT: Readonly<Record<Language, Format>> = {
  en: formatFor("en", (s) => `"${s}"`, conjunction("en")),
  fr: formatFor("fr", (s) => `« ${s} »`, conjunction("fr")),
  pt: formatFor("pt", (s) => `«${s}»`, conjunction("pt")),
  th: formatFor("th", (s) => `"${s}"`, thaiConjunction),
};

// Portuguese "de" before a noun phrase, contracted with the article it
// begins with: "o bloco b7k" gives "do bloco b7k".
export function ptOf(phrase: string): string {
  return /^(o|a|os|as) /.test(phrase) ? `d${phrase}` : `de ${phrase}`;
}

export function say<A>(words: Words<A>, a: A): TranslatableString {
  return {
    en: words.en(a, FORMAT.en),
    fr: words.fr(a, FORMAT.fr),
    pt: words.pt(a, FORMAT.pt),
    th: words.th(a, FORMAT.th),
  };
}

export function joinSentences(
  sentences: readonly TranslatableString[],
): TranslatableString {
  const join = (language: Language) =>
    sentences.map((s) => s[language]).join(" ");
  return { en: join("en"), fr: join("fr"), pt: join("pt"), th: join("th") };
}

// How much more room a thing needs than it has. A multiple below 1.1 reads as
// 1 or 1.1 at one decimal, which hides an excess of a few percent, so it is
// stated as the share it needs beyond its room.
export type Excess =
  | { kind: "times"; times: number }
  | { kind: "more"; share: number }
  | { kind: "no-room" };

const TIMES_FROM = 1.1;

export function excessOf(need: number, available: number): Excess {
  if (available <= 0) {
    return { kind: "no-room" };
  }
  const times = need / available;
  return times < TIMES_FROM
    ? { kind: "more", share: times - 1 }
    : { kind: "times", times };
}

export function largestExcess(
  causes: readonly { need: number; available: number }[],
): Excess {
  const excesses = causes.map((c) => excessOf(c.need, c.available));
  const noRoom = excesses.find((e) => e.kind === "no-room");
  if (noRoom !== undefined) {
    return noRoom;
  }
  const ratio = (e: Excess) =>
    e.kind === "times" ? e.times : e.kind === "more" ? 1 + e.share : 0;
  return excesses.reduce((a, b) => (ratio(b) > ratio(a) ? b : a));
}
