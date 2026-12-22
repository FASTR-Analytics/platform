// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

// The canonical plain geometry data types. Class-based Coordinates /
// RectCoordsDims serve the figure pipeline; these serve plain-data contracts
// (engine geometry, cameras, paths). _009_vizgraph defines structurally
// identical local copies of all three per its no-imports charter and does not
// re-export them.
export type Pt = { x: number; y: number };

export type Rect = { x: number; y: number; w: number; h: number };

// A uniform scale and an offset, which place a scene's DU in its parent's:
// x' = origin.x + sf * x.
export type Affine = { sf: number; origin: Pt };

// An open path's corners are its interior points' radii, corners[i] at
// points[i + 1]; a closed ring's are every vertex's, corners[i] at points[i],
// its closing segment implied. A path is never padded to a fixed count of
// points: `tween` pairs two paths of unequal length when it interpolates them.
export type PathSpec = { points: Pt[]; corners: number[] };
