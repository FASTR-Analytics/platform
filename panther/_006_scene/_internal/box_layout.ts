// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { getColor } from "../deps.ts";
import type {
  DiagramBoxContent,
  DiagramBoxStyle,
  MeasuredText,
  RenderContext,
} from "../deps.ts";

// Wrap guard, in DU: re-measuring at a tight measured width must not re-wrap.
export const TEXT_WIDTH_EPS = 0.1;

export type MeasuredBadge = {
  mText: MeasuredText;
  w: number;
  h: number;
};

export type MeasuredBoxContent = {
  title: MeasuredText;
  sub: MeasuredText | undefined;
  lines: MeasuredText[];
  badgeRows: MeasuredBadge[][];
  h: number;
};

// The stack inside a box: title, sub, lines, then badge pills in rows that
// wrap at the inner width.
export function measureBoxContent(
  rc: RenderContext,
  content: DiagramBoxContent,
  innerW: number,
  style: DiagramBoxStyle,
): MeasuredBoxContent {
  const { text } = style;
  const budget = Math.max(0, innerW) + TEXT_WIDTH_EPS;
  const title = rc.mText(content.title, text.title, budget);
  const sub = content.sub === undefined
    ? undefined
    : rc.mText(content.sub, text.sub, budget);
  const lines = (content.lines ?? []).map((line) =>
    rc.mText(line, text.line, budget)
  );
  const padX = style.badge.padding.totalPx();
  const padY = style.badge.padding.totalPy();
  const badges = (content.badges ?? []).map((badge, i) => {
    const textColor = style.badges?.[i]?.textColor;
    const mText = rc.mText(
      badge.text,
      textColor === undefined
        ? text.badge
        : { ...text.badge, color: getColor(textColor) },
      Math.max(0, innerW - padX) + TEXT_WIDTH_EPS,
    );
    return { mText, w: mText.dims.w() + padX, h: mText.dims.h() + padY };
  });
  const badgeRows = wrapBadges(badges, innerW, style.badge.gap);

  let h = title.dims.h();
  if (sub !== undefined) {
    h += style.textGap + sub.dims.h();
  }
  for (const line of lines) {
    h += style.textGap + line.dims.h();
  }
  badgeRows.forEach((row, i) => {
    h += (i === 0 ? style.textGap : style.badge.gap) + rowHeight(row);
  });
  return { title, sub, lines, badgeRows, h };
}

export function rowHeight(row: MeasuredBadge[]): number {
  return Math.max(...row.map((b) => b.h));
}

export function rowWidth(row: MeasuredBadge[], gap: number): number {
  return row.reduce((sum, b) => sum + b.w, 0) + gap * (row.length - 1);
}

function wrapBadges(
  badges: MeasuredBadge[],
  innerW: number,
  gap: number,
): MeasuredBadge[][] {
  const rows: MeasuredBadge[][] = [];
  let row: MeasuredBadge[] = [];
  let w = 0;
  for (const badge of badges) {
    const next = row.length === 0 ? badge.w : w + gap + badge.w;
    if (row.length > 0 && next > innerW + TEXT_WIDTH_EPS) {
      rows.push(row);
      row = [badge];
      w = badge.w;
    } else {
      row.push(badge);
      w = next;
    }
  }
  if (row.length > 0) {
    rows.push(row);
  }
  return rows;
}
