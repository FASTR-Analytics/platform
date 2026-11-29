# Protocol: Project Structure

**Scope:** All

## Rules

1. **Never modify panther/**: External library, auto-synced
2. **Barrel exports via mod.ts**: Not `index.ts`
3. **Underscore prefix for internal**: `_internal/`, `_helpers.ts`. Not under `components/`, where `_shared/` is the only underscore (`PROTOCOL_UI_STRUCTURE.md` rule 5)
4. **Domain types centralized**: In `data/types.ts` or `lib/types/`
5. **Static imports only**: Never dynamic imports, except for code that exists only at runtime (`PROTOCOL_ALL_TYPESCRIPT.md` rule 11)
6. **File order**: Exports before private code, in the order `PROTOCOL_ALL_TYPESCRIPT.md` rule 12 sets

## File Naming

| Type             | Convention                               | Example           |
| ---------------- | ---------------------------------------- | ----------------- |
| General files    | snake_case                               | `measure_text.ts` |
| Components       | snake_case                               | `data_table.tsx`  |
| Route pages      | Underscore prefix                        | `_4_marking.tsx`  |
| Internal modules | Underscore prefix, outside `components/` | `_internal/`      |

## Directory Patterns

### SolidJS App (UI mode)

```
src/
├── components/        # Feature-organized components
│   ├── dashboard/
│   └── settings/
├── data/
│   ├── types.ts       # All domain types
│   ├── collections/   # Data access layer
│   └── mod.ts         # Barrel export
├── pages/             # Route components (_N_name.tsx)
├── panther/           # DO NOT MODIFY
├── state/             # Global state (if needed)
└── utils/             # Business logic
```

For the rules inside `components/` (the tree mirrors the nav, `mod.ts` entries, scoped `_shared/`, one-way layers, and the lint check that verifies each), see `PROTOCOL_UI_STRUCTURE.md`.

### Full-Stack App (both mode)

```
project/
├── client/
│   └── src/           # Same as UI app above
├── server/
│   ├── routes/        # API route handlers
│   ├── db/            # Database access + migrations
│   └── middleware/    # Auth, CORS, etc.
├── lib/               # Shared types
│   └── types/
└── panther/           # DO NOT MODIFY
```

### Deno Scripts (deno mode)

```
project/
├── data/              # Input data files
├── outputs/           # Generated files
├── panther/           # DO NOT MODIFY
└── generate_*.ts      # Script files
```

## Import Order

Preferred order (not strictly enforced):

1. External libraries
2. Panther imports
3. SolidJS imports
4. App-internal imports (`~/...`)
5. Relative imports (`./...`)

```tsx
import { apiClient } from "lib";
import { Button, createQuery } from "panther";
import { createSignal, Show } from "solid-js";
import { serverActions } from "~/server_actions";
import { EditForm } from "./edit_form.tsx";
```

## Do / Don't

### Panther Directory

```bash
# ❌ DON'T
vim panther/_303_components/button.tsx  # editing panther

# ✅ DO
# Make changes in timroberton-panther repo, then sync
```

### Barrel Exports

```typescript
// ❌ DON'T
// index.ts
export * from "./types";

// ✅ DO
// mod.ts
export * from "./types.ts";
export type { MyType } from "./types.ts";
```

### Type Organization

```typescript
// ❌ DON'T: domain types scattered
// components/card.tsx
export type Product = { ... };

// pages/_1_dashboard.tsx
export type DashboardData = { ... };

// ✅ DO: domain types centralized, a component's props in its file
// data/types.ts
export type Product = { ... };
export type DashboardData = { ... };

// components/card.tsx
export type CardProps = { product: Product };
```

## Checklist

- [ ] No modifications to `panther/` directory
- [ ] Barrel exports use `mod.ts`
- [ ] Internal modules prefixed with underscore, outside `components/`
- [ ] Domain types in centralized location
- [ ] Import order follows convention
