// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  CustomFigureStyle,
  type DataDimension,
  type DimensionMember,
  type FigureInputsBase,
  isAutoScaleLegendConfig,
  type PrimitiveItem,
  resolveAutoScaleLegend,
  type TranslatableString,
  type ValueRange,
} from "../deps.ts";
import {
  ANNOTATION,
  type AnnotationTarget,
  DIMENSION,
  type How,
  LEGEND,
  type MemberList,
  TEXT,
  type Where,
} from "./figure_words.ts";
import { say } from "./language.ts";
import { firstAndLast } from "./values.ts";

export type DescriptionParts = TranslatableString[];

export function figureTextSentences(
  inputs: FigureInputsBase,
): DescriptionParts {
  const footnotes = inputs.footnote === undefined
    ? []
    : (Array.isArray(inputs.footnote) ? inputs.footnote : [inputs.footnote])
      .filter((t) => t.trim() !== "");
  return [
    ...(present(inputs.title)
      ? [say(TEXT, { part: "title", texts: [inputs.title.trim()] })]
      : []),
    ...(present(inputs.subtitle)
      ? [say(TEXT, { part: "subtitle", texts: [inputs.subtitle.trim()] })]
      : []),
    ...(footnotes.length === 0 ? [] : [
      say(TEXT, { part: "footnote", texts: footnotes.map((t) => t.trim()) }),
    ]),
  ];
}

export function present(text: string | undefined): text is string {
  return text !== undefined && text.trim() !== "";
}

// A dimension's members as the figure draws them: in the order each first
// appears, and each once.
export function inDrawnOrder(
  members: readonly (DimensionMember | undefined)[],
): DimensionMember[] {
  const seen = new Set<string>();
  return members.filter((m): m is DimensionMember => {
    if (m === undefined || seen.has(m.id)) {
      return false;
    }
    seen.add(m.id);
    return true;
  });
}

export function memberList(
  labels: readonly string[],
  listed: boolean,
): MemberList {
  return listed
    ? { kind: "listed", labels: [...labels] }
    : { kind: "summarised", ...firstAndLast(labels) };
}

export function dimensionSentence(
  dimension: DataDimension | undefined,
  how: How,
  drawn: readonly DimensionMember[],
  listed: boolean,
): DescriptionParts {
  if (dimension === undefined) {
    return [];
  }
  const labels = drawn.map((m) => m.label);
  return [say(DIMENSION, {
    name: dimension.name,
    how,
    count: drawn.length,
    members: labels.length <= 6 || listed
      ? { kind: "listed", labels }
      : memberList(labels, false),
  })];
}

// The legend as the figure draws it: none where its surrounds place it
// nowhere; a list of entries in the order it draws them, none where it is set
// not to draw them; a scale legend that fits itself to the values only on a
// map, the one figure that fits it, to the range its values take.
export function legendSentences(
  inputs: FigureInputsBase,
  valueRange?: ValueRange,
): DescriptionParts {
  const style = new CustomFigureStyle(inputs.style);
  const surrounds = style.getMergedSurroundsStyle();
  const { legend } = inputs;
  if (legend === undefined || surrounds.legendPosition === "none") {
    return [];
  }
  if (Array.isArray(legend)) {
    if (legend.length === 0 || surrounds.legend.legendNoRender) {
      return [];
    }
    const labels = legend.map((e) => typeof e === "string" ? e : e.label);
    return [say(LEGEND, {
      legend: {
        kind: "entries",
        labels: surrounds.legend.reverseOrder ? labels.toReversed() : labels,
      },
      noData: undefined,
    })];
  }
  const scale = !isAutoScaleLegendConfig(legend)
    ? legend
    : valueRange === undefined
    ? undefined
    : resolveAutoScaleLegend(legend, style.getValuesColorFunc(), valueRange);
  if (scale === undefined) {
    return [];
  }
  const write = scale.labelFormatter ?? ((v: number) => String(v));
  return [say(LEGEND, {
    legend: scale.type === "gradient"
      ? { kind: "ticks", ticks: scale.ticks.map(write) }
      : {
        kind: "steps",
        steps: scale.steps.map((s) => ({
          min: write(s.min),
          max: write(s.max),
        })),
      },
    noData: scale.noData?.label,
  })];
}

// The values an annotation's group names, by the marks that carry it, each
// once, in the order the figure draws them.
export type AnnotatedMark = AnnotationTarget["mark"];

export type GroupCarrier = {
  group: string | undefined;
  mark: AnnotatedMark;
  name: TranslatableString;
};

export function annotationSentences(
  inputs: FigureInputsBase,
  carriers: readonly GroupCarrier[],
): DescriptionParts {
  return (inputs.annotations ?? []).flatMap((annotation) => {
    if (annotation.rect === undefined) {
      return [];
    }
    const named = carriers.filter((c) => c.group === annotation.group);
    if (named.length === 0) {
      return [];
    }
    const targets: AnnotationTarget[] = [];
    for (const c of named) {
      const target = targets.find((t) => t.mark === c.mark);
      if (target === undefined) {
        targets.push({ mark: c.mark, names: [c.name] });
      } else if (!target.names.some((n) => n.en === c.name.en)) {
        target.names.push(c.name);
      }
    }
    const text = annotation.rect.text !== undefined &&
        annotation.rect.textStyle !== undefined &&
        annotation.rect.text.trim() !== ""
      ? annotation.rect.text
      : undefined;
    return [say(ANNOTATION, { targets, text })];
  });
}

// The labels that name a value, outermost last, as one name. A blank label
// draws no text, so it names nothing.
export function nameOf(labels: readonly (string | undefined)[]): string {
  return labels.filter(present).join(" / ");
}

export function fullNameOf(
  inner: TranslatableString,
  outer: readonly (string | undefined)[],
): TranslatableString {
  return {
    en: nameOf([inner.en, ...outer]),
    fr: nameOf([inner.fr, ...outer]),
    pt: nameOf([inner.pt, ...outer]),
    th: nameOf([inner.th, ...outer]),
  };
}

export function itemOf(
  coordinates: readonly (readonly [string | undefined, string | undefined])[],
): PrimitiveItem {
  const item: Record<string, string> = {};
  for (const [dimension, id] of coordinates) {
    if (dimension !== undefined && id !== undefined) {
      item[dimension] = id;
    }
  }
  return item;
}

// The charts a reference line or a note is drawn in, of every chart the
// figure draws.
export function whereOf<P extends { labels: string[] }>(
  places: readonly P[],
  drawnIn: (place: P) => boolean,
): Where | undefined {
  const inPlaces = places.filter(drawnIn);
  if (inPlaces.length === 0) {
    return undefined;
  }
  if (places.length === 1) {
    return { kind: "one" };
  }
  return inPlaces.length === places.length
    ? { kind: "every" }
    : { kind: "charts", labels: inPlaces.map((p) => nameOf(p.labels)) };
}
