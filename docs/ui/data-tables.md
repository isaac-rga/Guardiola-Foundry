# Data Table Standard

Use this guide when adding or changing a data table in the web app. It covers how the table fits into its page or section. For search and filter controls, follow the [Table Filter Standard](table-filters.md).

## Page composition

- Put page-level listings inside the shared `Card` and `CardContent`. Keep the default card padding so the table header and row dividers are inset from the card edges.
- When a listing has a toolbar, place it above the table inside the same `CardContent`.
- When a table is embedded in a detail section, use the section's existing content container. Add a card only when the table needs its own section.

## Table spacing and narrow screens

- Import table primitives from `@/components/ui/table` for header and cell spacing, dividers, and row styling. Import `Card` and `CardContent` from `@/components/ui/card` for the surrounding inset. [Table source](../../apps/web/src/components/ui/table.tsx) · [Card source](../../apps/web/src/components/ui/card.tsx)
- Let row height follow the content. Allow long names, references, and other descriptive text to wrap when space is limited.
- When the columns need more width, use the table's built-in horizontal scroll container so the page stays within the viewport.

## Reference implementations

- `@/features/materials/materials-page` and `@/features/sources/sources-page` show page-level listings with a toolbar and table inside the same card. [Materials source](../../apps/web/src/features/materials/materials-page.tsx) · [Sources source](../../apps/web/src/features/sources/sources-page.tsx)
- `@/features/sources/source-detail-page` shows the Linked Materials table inside its detail section's existing card. [Source detail source](../../apps/web/src/features/sources/source-detail-page.tsx)
