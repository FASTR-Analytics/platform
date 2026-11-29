# Protocol: TypeScript

**Scope:** All

## Rules

1. **Function declarations for exports**: Use `function`, not arrow functions
2. **Arrow functions for callbacks**: Inline functions, map/filter/etc.
3. **Type aliases over interfaces and enums**: Use `type`, not `interface`. **Never `const enum`**, and never plain `enum` either: use a union of string literals, plus an `ALL_*` array when the values need iterating or validating
4. **No JSDoc**: TypeScript types are sufficient
5. **No `any`**: Explicit types always
6. **Const by default**: Use `let` only where mutation cannot be avoided (a loop counter, a counter that outlives its closure). If a value can be computed as an expression, a `const` and a pure function replace the `let`.
7. **Undefined over null**: For optional/missing values
8. **Early throw**: Validate and throw early with descriptive messages
9. **Braces required**: Always use braces with `if` statements
10. **No magic values**: Use constants or config objects
11. **Static imports only**: Never use dynamic imports. The one exception is code that exists only at runtime (generated or fetched as text): it has no static form and is loaded with `import()`
12. **File order**: Imports, then exported types, exported constants and exported functions, then the private types, constants and functions. The one exception is a private `const` that an exported constant reads while the module loads: it goes above that constant, because a `const` read before its declaration throws
13. **Types at the top of the file that owns their topic**: Never beside the function that uses them. A component's props sit in the component's file. Where one domain spans a module's files (a figure, a table), its types are the module's `types.ts`; an app's domain types are in the central file of `PROTOCOL_ALL_STRUCTURE.md` rule 4
14. **Async/await**: Never use Promise chains
15. **No vestigial versioning**: Don't suffix the only/current version (`fooV2` with no `foo`). When superseding, migrate callers and delete the old
16. **No dead code**: Delete unused and commented-out code; git is the history
17. **No silent failures**: Never swallow with `.catch(() => {})`. Await it, or log if genuinely fire-and-forget
18. **Exhaustive branching**: Branch on a union with `switch`, ending in `default: return assertNever(x)`. Never an if-chain that ends in a throw
19. **No mutating exports**: An exported function never mutates its arguments; it returns a new value
20. **Use the platform**: `Set`, `Map`, `toSorted`, `Array.from`, `includes` and `Intl` options, never a hand-written equivalent
21. **One base per check**: The `OrThrow`, `OrUndefined` and `OrZero` variants of a check are built on one base function
22. **Errors say what was wrong**: A thrown message includes the value that caused it, such as ``throw new Error(`Not a number: ${JSON.stringify(v)}`)``. Never log the value and throw an error without it
23. **No linear search in a loop**: Never `indexOf`, `findIndex` or `includes` inside a loop over the same array; build a `Set` or `Map` first
24. **`_` marks what is internal**: A name a `mod.ts` exports never starts with `_`
25. **No section markers**: No banner or titled divider inside a file. A file that needs sections holds more than one topic: split it, and let the file names say what the sections said
26. **A comment records a reason the code cannot express**: A constraint, a non-obvious decision, or a workaround and what triggers it. Never what the code does, never history, never a plan or review citation. An existing rationale comment stays until the code it describes is rewritten; then it moves to a doc if a reader of the docs needs it, and is deleted otherwise
27. **Narrow with a guard, not `as`**: A type guard returns a boolean and is named `is*`; an `asserts` helper throws with a message (panther's are in `_000_utils/assert.ts`). An `as` outside a guard is a missing guard
28. **Paths relative to the module**: Resolve a path from `import.meta.dirname`, never from an absolute location

## Do / Don't

### Function Style

```typescript
// ❌ DON'T
export const processData = (data: Data) => { ... };

// ✅ DO
export function processData(data: Data) { ... }
```

### File Order

```typescript
// ❌ DON'T: a private constant and a type between the exports
const UNITS = ["", "K", "M"];

export function abbreviate(n: number): string { ... }

export type AbbrevOptions = { decimals: number };

// ✅ DO
export type AbbrevOptions = { decimals: number };

export function abbreviate(n: number): string { ... }

const UNITS = ["", "K", "M"];
```

### Type Definitions

```typescript
// ❌ DON'T
interface ButtonProps { ... }

// ✅ DO
type ButtonProps = { ... };
```

### Enums

```typescript
// ❌ DON'T: `const enum` is erased by inlining, so every transpile-only
// toolchain (Deno, esbuild, vite, swc) either breaks on it or needs a special
// case; plain `enum` emits a runtime object with reverse mappings. Neither is
// erasable syntax, both are nominal, and neither survives `as const` narrowing.
const enum FiscalYear {
  None,
  July,
}

enum Calendar {
  Gregorian = "gregorian",
}

// ✅ DO: a string-literal union; add an `ALL_*` array when the values must be
// iterated or validated at runtime, so the type and the list share one source
export type FiscalYear = (typeof ALL_FISCAL_YEARS)[number];

export const ALL_FISCAL_YEARS = ["none", "july"] as const;
```

The `ALL_*` array is what an enum's runtime object was for: it feeds `zod` enums, env-var validation, and select options, while the type stays a plain union that narrows and serializes as its own string value.

### Comments

```typescript
// ❌ DON'T
/**
 * Rounds a number to the specified precision
 * @param val - The number to round
 */
export function round(val: number, precision: number) { ... }

// ✅ DO
export function round(val: number, precision: -3 | -2 | -1 | 0 | 1 | 2 | 3) { ... }
```

```typescript
// ❌ DON'T: restates the code
// Set the font size
pdf.setFontSize(fontSize);

// ❌ DON'T: history
// Moved here from measure.ts in the PLAN_2 refactor

// ✅ DO: a constraint the type system cannot state
// TInput sits in a contravariant position (SDKTool.run's input), so
// AIToolWithMetadata<unknown> rejects every concrete tool. Collections of
// tools with different input types use this alias.
// deno-lint-ignore no-explicit-any
export type AnyAITool = AIToolWithMetadata<any>;
```

### Narrowing

```typescript
// ❌ DON'T: an assertion the compiler would otherwise reject
const json = (d as TableDataJson).jsonArray;

// ✅ DO: a guard, or an asserts helper that throws with a message
export function isTableDataJson(d: TableData): d is TableDataJson {
  return (d as TableDataJson).jsonArray !== undefined;
}

export function assertNotUndefined<T>(
  a: T | undefined | null,
  msg?: string,
): asserts a is T { ... }
```

**Why:** The one `as` inside a guard is the guard's job. Outside a guard, an `as` the compiler would otherwise reject is a missing guard.

### Paths

```typescript
// ❌ DON'T
const configPath = "/Users/me/project/config.json";

// ✅ DO
const configPath = join(import.meta.dirname!, "config.json");
```

### Control Flow

```typescript
// ❌ DON'T
if (!valid) return;

// ✅ DO
if (!valid) {
  return;
}
```

### Error Handling

```typescript
// ❌ DON'T
if (!data) {
  console.log("No data");
  return null;
}

// ✅ DO
if (!data) {
  throw new Error("Data is required");
}
```

### Imports

```typescript
// ❌ DON'T: import() a module that exists when the code is written
const { parseModel } = await import("./parse_model.ts");

// ✅ DO
import { parseModel } from "./parse_model.ts";

// ✅ DO: import() code that exists only at runtime
const url = URL.createObjectURL(
  new Blob([generatedJs], { type: "text/javascript" }),
);
const generated = await import(url);
```

**Why:** A static import is typechecked and bundled with the code that uses it. Code generated at runtime has no file to import, so `import()` on its URL is the only way to load it as a module.

### Versioning

```typescript
// ❌ DON'T: version suffix when there is no other version
export function buildQueryV2(...) { ... }            // there is no buildQuery
const channel = new BroadcastChannel("updates_v2");

// ✅ DO: name for what it is; when you supersede something, replace and delete the old
export function buildQuery(...) { ... }
```

### Dead Code

```typescript
// ❌ DON'T: keep old code as a breadcrumb
// export function oldBuildQuery(...) { ... }   // "identical to v1"
export function buildQuery(...) { ... }

// ✅ DO: delete it; recover from git history if ever needed
export function buildQuery(...) { ... }
```

### Silent Failures

```typescript
// ❌ DON'T: swallow the error
logUsage(data).catch(() => {});

// ✅ DO: await it, or log the failure if genuinely fire-and-forget
await logUsage(data);
// or
logUsage(data).catch((e) => console.error(`logUsage failed: ${e.message}`));
```

### Exhaustive Branching

```typescript
// ❌ DON'T: a new member of the union falls through to a runtime throw
if (periodType === "year-month") {
  return n * 12;
}
if (periodType === "year") {
  return n;
}
throw new Error("Bad period type");

// ✅ DO: a new member of the union is a type error
switch (periodType) {
  case "year-month":
    return n * 12;
  case "year":
    return n;
  default:
    return assertNever(periodType);
}
```

**Why:** `assertNever` takes `never`, so the compiler names every member the switch does not handle.

### Mutating Exports

```typescript
// ❌ DON'T: the caller's array is reordered
export function sortNumeric(arr: number[]): void {
  arr.sort((a, b) => a - b);
}

// ✅ DO
export function getSortedNumeric(arr: number[]): number[] {
  return arr.toSorted((a, b) => a - b);
}
```

### The Platform

```typescript
// ❌ DON'T
const items = new Array(n).fill(0).map((_, i) => make(i));
const copy = [...arr];
copy.sort(compare);

// ✅ DO
const items = Array.from({ length: n }, (_, i) => make(i));
const sorted = arr.toSorted(compare);
```

### Variants of One Check

```typescript
// ❌ DON'T: each variant repeats the checks, and they drift apart
export function getNumberOrUndefined(v: unknown): number | undefined { ... }
export function getNumberOrZero(v: unknown): number { ... }

// ✅ DO: one base, the variants built on it
export function getNumberOrUndefined(v: unknown): number | undefined { ... }

export function getNumberOrZero(v: unknown): number {
  return getNumberOrUndefined(v) ?? 0;
}
```

### Error Messages

```typescript
// ❌ DON'T: the value is logged apart from the error, or not at all
debugLog(arr);
throw new Error("Cannot read cell as number");

// ✅ DO
throw new Error(`Cannot read cell as number: ${JSON.stringify(v)}`);
```

### Search in a Loop

```typescript
// ❌ DON'T: quadratic, a scan of the array for each element
const unique = arr.filter((v, i) => arr.indexOf(v) === i);

// ✅ DO: linear
const unique = [...new Set(arr)];
```

## Naming

| Element          | Convention       | Example           |
| ---------------- | ---------------- | ----------------- |
| Files            | snake_case       | `measure_text.ts` |
| Types            | PascalCase       | `MeasuredText`    |
| Functions        | camelCase        | `measureText`     |
| Constants        | UPPER_SNAKE_CASE | `MAX_WIDTH`       |
| Private members  | _prefix          | `_value`          |
| Internal folders | _prefix          | `_internal/`      |

### Type Suffixes

- `Props`: a component's props (`MenuButtonProps`)
- `Options`: partial configuration a caller supplies (`FigureAutofitOptions`)
- `Config`: a complete configuration object (`TableJsonDataConfig`)
- `Style`: a style block, authored or merged (`DataLabelStyle`)
- `Info`: metadata handed to a callback; `InfoFunc` is the callback's type (`ChartSeriesInfoFunc`)
- `Measured` prefix: computed values (`MeasuredText`)
- `Custom` prefix: a caller's customization (`CustomFigureStyleOptions`)
- `Merged` prefix: defaults and customization combined (`MergedChartStyleBase`)
- A reactive wrapper type is a discriminated union named for what it holds (`Query<T>`, `FormAction<U>`)

### Function Names

- Verb first, one verb per role: `get*`, `set*`, `is*`, `create*`, `build*`, `measure*`, `render*`, `resolve*`, `parse*`, `evaluate*`, `validate*`, `compute*`, `describe*`, and `compare*` for a sort's comparison function (`compareAlphabetical`), as the platform's `localeCompare`. `open*` and `close*` pair on a resource handle (`openLongTables`, `closeLongTables`)
- `create*` is the factory prefix of a reactive wrapper (`createQuery`, `createFormAction`), as Solid's own factories are
- `use*`: a hook (`useAutoFocus`)
- `*Sync`: the synchronous variant where an async one exists (`readCsvFileSync`)
- `*Deno` and `*Browser`: only where both platform implementations exist (`markdownToPdfDeno`, `markdownToPdfBrowser`)

## Checklist

- [ ] No `any` types
- [ ] No JSDoc comments
- [ ] No `interface` declarations
- [ ] No `enum` or `const enum`: string-literal unions (+ `ALL_*`) instead
- [ ] Function declarations for exports
- [ ] Braces on all `if` statements
- [ ] No magic numbers/strings
- [ ] Static imports only: `import()` appears only where the code it loads exists only at runtime
- [ ] File order: imports, exported types, constants and functions, then private ones
- [ ] Types at the top of the file that owns their topic, never beside the function that uses them
- [ ] No name a `mod.ts` exports starts with `_`
- [ ] No section markers: a file with sections is split
- [ ] Every comment records a reason the code cannot express
- [ ] No `as` outside a type guard
- [ ] Paths resolve from `import.meta.dirname`
- [ ] No version-suffixed names without a surviving prior version
- [ ] No commented-out or dead code
- [ ] No empty `.catch(() => {})`
- [ ] Every branch on a union is a `switch` ending in `assertNever`
- [ ] No exported function mutates an argument
- [ ] No hand-written equivalent of `Set`, `Map`, `toSorted`, `Array.from`, `includes` or an `Intl` option
- [ ] The `OrThrow`, `OrUndefined` and `OrZero` variants of a check share one base function
- [ ] Every thrown message includes the value that caused it; no value logged beside an error that lacks it
- [ ] No `indexOf`, `findIndex` or `includes` inside a loop over the same array
