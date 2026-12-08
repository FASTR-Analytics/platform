// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

// A style option is dead when it exists on the custom options type but no
// merged type carries it (so no merge line can exist for it). Each style
// module asserts `MissingKeyPaths<CustomGroup, MergedGroup>` is never; the
// union holds every unmerged path and the checker reports one of them per
// failing assertion. Nested objects are walked; unions, arrays and functions
// are leaves.
export type MissingKeyPaths<C, M, P extends string = ""> = {
  [K in keyof C & string]-?: K extends keyof M ? [
      IsPlainObject<NonNullable<C[K]>>,
      IsPlainObject<NonNullable<M[K]>>,
    ] extends [true, true]
      ? MissingKeyPaths<NonNullable<C[K]>, NonNullable<M[K]>, `${P}${K}.`>
    : never
    : `${P}${K}`;
}[keyof C & string];

export type AssertNoMissingKeys<T extends never> = T;

// Every key path of T, so a table keyed by them holds a field added to T to a
// decision. Nested plain objects and the element of an array of them are
// walked, and an optional key counts. A leaf is a function; a union, a union
// of object types too, since the keys its members share would cover none of
// what each adds; an array of a leaf; an object with an index signature,
// whose keys are data, not fields; and a value whose type is identical to
// one of Leaf's. Identical, not assignable each way: two objects whose fields
// are all optional are each assignable to the other once they share one
// field.
export type KeyPaths<T, Leaf = never, P extends string = ""> = {
  [K in keyof T & string]-?: IsKeyPathLeaf<NonNullable<T[K]>, Leaf> extends true
    ? `${P}${K}`
    : KeyPaths<ArrayElement<NonNullable<T[K]>>, Leaf, `${P}${K}.`>;
}[keyof T & string];

type IsKeyPathLeaf<T, Leaf> = [T] extends [(...args: never[]) => unknown] ? true
  : IsUnion<T> extends true ? true
  : [T] extends [readonly (infer E)[]] ? IsKeyPathLeaf<E, Leaf>
  : IsOneOf<T, Leaf> extends true ? true
  : [T] extends [object] ? string extends keyof T ? true : false
  : true;

type ArrayElement<T> = T extends readonly (infer E)[] ? ArrayElement<E> : T;

type IsUnion<T, U = T> = T extends unknown ? [U] extends [T] ? false : true
  : never;

type IsOneOf<T, Leaf> = true extends (
  Leaf extends unknown ? IsIdentical<T, Leaf> : never
) ? true
  : false;

type IsIdentical<A, B> = (<G>() => G extends A ? 1 : 2) extends
  (<G>() => G extends B ? 1 : 2) ? true
  : false;

// The default level of a style cascade is authored as a plain literal and its
// type is derived from it (`type DefaultXStyle = typeof _DS`), so each value
// has to be widened from its literal type to the union the option actually
// accepts. Otherwise `m(custom, global, default)` infers the narrow literal
// and rejects every other member of the union. Widen with this, not with
// `as T`: an assertion merely silences the checker (and will happily accept a
// wrong-but-overlapping value), while this checks that the value really is a T.
export function typed<T>(value: T): T {
  return value;
}

export function m<T>(cs: T | undefined, gs: T | undefined, ds: T): T {
  return cs ?? gs ?? ds;
}

export function ms(
  sf: number,
  cs: number | undefined,
  gs: number | undefined,
  ds: number,
): number {
  return sf * (cs ?? gs ?? ds);
}

export function msOrNone(
  sf: number,
  cs: "none" | number | undefined,
  gs: "none" | number | undefined,
  ds: "none" | number,
): number | "none" {
  const v = m(cs, gs, ds);
  if (v === "none") {
    return "none";
  }
  return sf * v;
}

export function msArea(
  sf: number,
  cs: number | undefined,
  gs: number | undefined,
  ds: number,
): number {
  return sf * sf * (cs ?? gs ?? ds);
}

type IsPlainObject<T> = T extends (...args: never[]) => unknown ? false
  : T extends readonly unknown[] ? false
  : T extends object ? true
  : false;
