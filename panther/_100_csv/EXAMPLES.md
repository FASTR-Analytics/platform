# CSV Class Examples

## Exploration Methods

### head / tail / limit

```typescript
csv.head(); // First 5 rows (default)
csv.head(10); // First 10 rows
csv.tail(10); // Last 10 rows
csv.limit(100); // Alias for head(100)
```

### slice

```typescript
csv.slice(5, 15); // Rows 5-14 (exclusive end)
csv.slice(10); // Rows 10 to end
```

### sample

```typescript
csv.sample(100); // 100 random rows (without replacement)
```

## Transform Methods

### rename

```typescript
csv.rename({ oldName: "newName", another: "renamed" });
```

### dropCols

```typescript
csv.dropCols(["temp", "unused"]);
csv.dropCols([0, 2]); // By index
```

### addCol

```typescript
csv.addCol("fullName", (row, i) => `${row[0]} ${row[1]}`);
csv.addCol("total", (row) => String(Number(row[1]) + Number(row[2])));
```

### sortBy / sortByMultiple

```typescript
// Single column
csv.sortBy("name");
csv.sortBy("sales", "desc");

// Multiple columns
csv.sortByMultiple([
  { col: "region", dir: "asc" },
  { col: "sales", dir: "desc" },
]);
```

### unique

```typescript
csv.unique(); // Dedupe by all columns
csv.unique(["email"]); // Dedupe by specific columns
csv.unique(["firstName", "lastName"]);
```

## Pivot / Unpivot

### pivot (long → wide)

Transform long format data into wide format, the inverse of `unpivot`: one row for each key of the `index` columns, and one column for each name in the `namesFrom` column, in sorted order, filled from the `valuesFrom` column:

```typescript
// Input (long format):
// date,       metric,  value
// 2024-01,    sales,   100
// 2024-01,    cost,    80
// 2024-02,    sales,   120
// 2024-02,    cost,    90

csv.pivot({
  index: "date",
  namesFrom: "metric",
  valuesFrom: "value",
});

// Output (wide format):
// date,       cost,  sales
// 2024-01,    80,    100
// 2024-02,    90,    120
```

With aggregation:

```typescript
csv.pivot({
  index: ["year", "region"],
  namesFrom: "product",
  valuesFrom: "revenue",
  aggFunc: "sum", // sum, avg, count, min, max, first (default)
});
```

### unpivot (wide → long)

Transform wide format data into long format, as a figure's `unpivot` does, under the same names: one row for each `from` column of each row, which holds the column's name in the `namesTo` column and its cell, unchanged, in the `valuesTo` column. Every column `from` does not name is carried to each of those rows, in the table's order, before the two made columns. Leave a column out with `dropCols` first.

```typescript
// Input (wide format):
// region,  year,  jan,  feb,  mar
// North,   2024,  100,  120,  90

csv.unpivot({
  from: ["jan", "feb", "mar"],
  namesTo: "month",
  valuesTo: "amount",
});

// Output (long format):
// region,  year,  month,  amount
// North,   2024,  jan,    100
// North,   2024,  feb,    120
// North,   2024,  mar,    90
```

`namesTo` and `valuesTo` default to `"variable"` and `"value"`. It throws when `from` names no column, names a column the table does not hold or names one twice, when `namesTo` and `valuesTo` are one name, and when either names a column the table already holds.

## Chaining Methods

All methods return a new `Csv`, so you can chain them:

```typescript
csv
  .dropCols(["temp", "unused"])
  .rename({ old_name: "newName" })
  .sortBy("date", "desc")
  .unique(["id"])
  .head(100);
```

## Combined with Query Builder

```typescript
import { Csv, query } from "@timroberton/panther";

const result = query(csv)
  .where({ status: ["active"] })
  .groupBy(["region"])
  .sum("sales", "total")
  .execute()
  .sortBy("total", "desc")
  .head(10);
```
