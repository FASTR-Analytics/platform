# Height Constraints and Layout Algorithms

This document explains how the layouter handles height allocation using `minH`, `idealH` and `maxH` constraints.

## Core Concept

Every node has height constraints: `{ minH: number, idealH: number, maxH: number }`.

- **minH**: The minimum height the node can be (never shrink below this)
- **idealH**: The height the node draws best at, within [minH, maxH]: rows bring every child to it before any grows past it
- **maxH**: The maximum height the node can be (never grow beyond this)

The layouter's job is to **fill available space** while respecting these constraints.

## Layout Structure

A layout is a tree of nodes:

- **`rows`** - Children stack vertically (top to bottom)
- **`cols`** - Children arrange horizontally (left to right)
- **`item`** - Leaf node containing content

## Height Constraint Rules

### Items

Items get their constraints from the `ItemSizeMeasurer` function provided by the caller. The layouter is content-agnostic.

### Rows Container

Rows stack children vertically:

```
rows.minH = sum(children's minH) + gaps
rows.idealH = sum(children's idealH) + gaps
rows.maxH = sum(children's maxH) + gaps
```

Extra space is shared in two passes: first up to each child's `idealH`, then up to its `maxH`, so no child grows past its ideal while a sibling is held below its own.

### Cols Container

Cols arrange children horizontally at the same row height:

```
cols.minH = max(children's minH)
cols.idealH = max(children's idealH)
cols.maxH = max(children's maxH)
```

Row height = min(container height, max of children's maxH). Each child gets row height, capped by their individual `maxH`. Children with smaller `maxH` have gaps below them.

## Node-Level minH and maxH

All nodes (items, rows, cols) can set their own `minH` and `maxH`:

- **minH** raises the node's minimum: the node needs the larger of its own `minH` and what its content needs (an item's measured minimum plus padding and border, rows' sum plus gaps, cols' tallest child). It never lowers the minimum, since content given less than its minimum does not fit, and the layout would read as fitting while it does not.
- **maxH** replaces the content's maximum, but never below the node's minimum.

```typescript
createItemNode(data, {
  minH: 100,        // At least 100 tall (total height including padding/borders)
  maxH: Infinity,   // Grows without limit (allows filling)
});

createRowsNode([...], {
  minH: 200,        // At least 200 tall, or what its children need if more
  maxH: 500,        // Grows to 500 at most, or to its minimum if more
});
```

**Important:** a node's `minH` and `maxH` are **total heights** (including padding and borders), not content-only heights. For example:

```typescript
// Item with 10px padding on all sides
createItemNode(data, {
  minH: 100,
  style: { padding: 10 },
});
// At least 100px total (80px content + 20px padding)
```

**Use cases:**

1. **Flexible spacers:** Content returns fixed height, but node sets `maxH: Infinity`
2. **Reserved height:** Keep a figure at least `minH: 400` tall, whatever its content needs
3. **Container size limits:** Cap a rows container's growth at `maxH: 500`

## Measurement Algorithm

### Phase 1: Get Constraints (bottom-up)

For each node, compute `{ minH, idealH, maxH }`:

1. **Items**:
   - Call itemMeasurer to get content constraints
   - Add padding and borders to convert to total heights
   - Apply node.minH/maxH (see Node-Level minH and maxH)
   - Clamp idealH to [minH, maxH]

2. **Rows**:
   - Sum children's constraints
   - Add gaps between children
   - Apply node.minH/maxH
   - Clamp idealH to [minH, maxH]

3. **Cols**:
   - Take max of children's minH, max of children's maxH
   - Apply node.minH/maxH
   - Clamp idealH to [minH, maxH]

### Phase 2: Allocate Space (top-down)

The root is given the container bounds no higher than its maximum, at their top, as a rows or cols node places a child it caps. Measurement then goes down from it:

#### Rows Container

1. Calculate initial height for each child (its minH)
2. Calculate remaining space after all children at minH
3. Share it equally among the children below their idealH, none past its idealH, until none is below it or no space is left
4. Share what is left equally among the children below their maxH, none past its maxH

#### Cols Container

1. Calculate row height = `min(container.h, max(children's maxH))`
2. Raise the row height to `max(children's minH)` where it is less
3. Each child gets `min(rowHeight, child.maxH)`
4. If child.maxH < rowHeight, there's a gap below it

## Examples

### Example 1: Fixed + Flexible in Rows

```typescript
createRowsNode([
  fixedSpacer(100, "red"), // minH=100, maxH=100
  flexSpacer(50, "blue"), // minH=50, maxH=Infinity
]);
```

If container is 500px:

- Red: 100px (fixed, can't grow)
- Blue: 400px (fills remaining space)

### Example 2: Two Flexible Items

```typescript
createRowsNode([
  flexSpacer(50, "red"), // minH=50, maxH=Infinity
  flexSpacer(50, "blue"), // minH=50, maxH=Infinity
]);
```

If container is 500px:

- Each gets 250px (equal division of space)

### Example 3: Cols with Mixed Heights

```typescript
createColsNode([
  fixedSpacer(200, "red", { span: 6 }), // minH=200, maxH=200
  flexSpacer(50, "blue", { span: 6 }), // minH=50, maxH=Infinity
]);
```

- Row height = min(container.h, Infinity) = container.h (the largest maxH is blue's)
- Red: 200px (capped at its maxH, with a gap below it)
- Blue: container.h (fills the row height, within its maxH)

### Example 4: Nested Flexible Layout

```typescript
createRowsNode([
  createColsNode([
    flexSpacer(50, "red", { span: 6 }),
    flexSpacer(50, "blue", { span: 6 }),
  ], { maxH: Infinity }),
  createColsNode([
    flexSpacer(50, "green", { span: 6 }),
    flexSpacer(50, "orange", { span: 6 }),
  ], { maxH: Infinity }),
]);
```

Both cols containers are flexible, so they divide the container height equally.

## Key Points

1. **Fill is implicit** - Everything fills available space by default, constrained only by minH/maxH

2. **minH is iron-clad** - Content is never shrunk below minH. Gaps are acceptable; a layout whose minimum is taller than its bounds reports `overflow`.

3. **maxH limits growth** - An item, a rows or a cols node is held to its maxH wherever it stands: as the root, as a child of rows, or as a child of cols, where the largest maxH limits the row height and each child stops at its own. So an item alone and the same item as the only child of a rows node get one rect wherever the bounds hold its minH

4. **A node's own maxH makes it flexible** - Set `maxH: Infinity` on any node to make it flexible, regardless of its content's natural constraints

5. **Constraints propagate** - A rows container's constraints are the sum of its children; a cols container's are the largest of its children's

## Known limits

- A root item given less than its minH is drawn in the bounds, below its minH, where the same item as the only child of a rows node is given its minH, past the bounds. The layout reports `overflow` either way.
