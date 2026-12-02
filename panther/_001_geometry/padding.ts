// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export type PaddingOptions =
  | {
    px?: number;
    py?: number;
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
  }
  | number
  | [number]
  | [number, number]
  | [number, number, number, number]
  | Padding;

export class Padding {
  private _pt: number;
  private _pr: number;
  private _pb: number;
  private _pl: number;

  constructor(pad: PaddingOptions | undefined) {
    if (pad === undefined) {
      this._pt = 0;
      this._pr = 0;
      this._pb = 0;
      this._pl = 0;
      return;
    }
    if (pad instanceof Padding) {
      this._pt = pad._pt;
      this._pr = pad._pr;
      this._pb = pad._pb;
      this._pl = pad._pl;
      return;
    }
    if (typeof pad === "number") {
      this._pt = pad;
      this._pr = pad;
      this._pb = pad;
      this._pl = pad;
      return;
    }
    if (Array.isArray(pad)) {
      if (pad.length === 1) {
        this._pt = pad[0];
        this._pr = pad[0];
        this._pb = pad[0];
        this._pl = pad[0];
        return;
      }
      if (pad.length === 2) {
        this._pt = pad[0];
        this._pr = pad[1];
        this._pb = pad[0];
        this._pl = pad[1];
        return;
      }
      if (pad.length === 4) {
        this._pt = pad[0];
        this._pr = pad[1];
        this._pb = pad[2];
        this._pl = pad[3];
        return;
      }
      throw new Error(`Bad Padding input: ${JSON.stringify(pad)}`);
    }
    if (typeof pad === "object") {
      this._pt = pad.top ?? pad.py ?? 0;
      this._pr = pad.right ?? pad.px ?? 0;
      this._pb = pad.bottom ?? pad.py ?? 0;
      this._pl = pad.left ?? pad.px ?? 0;
      return;
    }
    throw new Error(`Bad Padding input: ${JSON.stringify(pad)}`);
  }

  pt(): number {
    return this._pt;
  }

  pr(): number {
    return this._pr;
  }

  pb(): number {
    return this._pb;
  }

  pl(): number {
    return this._pl;
  }

  totalPx(): number {
    return this._pl + this._pr;
  }

  totalPy(): number {
    return this._pt + this._pb;
  }

  toScaled(scaleFactor: number): Padding {
    return new Padding([
      this._pt * scaleFactor,
      this._pr * scaleFactor,
      this._pb * scaleFactor,
      this._pl * scaleFactor,
    ]);
  }
}

export function mPadding(
  cs: PaddingOptions | undefined,
  gs: PaddingOptions | undefined,
  ds: PaddingOptions,
): Padding {
  return overlayPadding(overlayPadding(new Padding(ds), gs), cs);
}

export function msPadding(
  sf: number,
  cs: PaddingOptions | undefined,
  gs: PaddingOptions | undefined,
  ds: PaddingOptions,
): Padding {
  return mPadding(cs, gs, ds).toScaled(sf);
}

export function overlayPadding(
  base: Padding,
  over: PaddingOptions | undefined,
  overScale = 1,
): Padding {
  if (over === undefined) {
    return base;
  }
  if (
    typeof over !== "object" || Array.isArray(over) || over instanceof Padding
  ) {
    return new Padding(over).toScaled(overScale);
  }
  const ht = over.top !== undefined || over.py !== undefined;
  const hr = over.right !== undefined || over.px !== undefined;
  const hb = over.bottom !== undefined || over.py !== undefined;
  const hl = over.left !== undefined || over.px !== undefined;
  const o = new Padding(over).toScaled(overScale);
  return new Padding({
    top: ht ? o.pt() : base.pt(),
    right: hr ? o.pr() : base.pr(),
    bottom: hb ? o.pb() : base.pb(),
    left: hl ? o.pl() : base.pl(),
  });
}
