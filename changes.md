# Confirm catalog and production changes

Operators and Admins can see when a save succeeds, even if the form closes or the current filters hide the saved record. If the server response leaves the result uncertain, the User can check the saved state before trying again. The feature keeps existing permissions, lifecycle rules, and API contracts. [Specification and action matrix](.scratch/crud-action-feedback/PRD.md)

## Show one confirmation for a saved record

The save handler shows one toast after the server confirms the change. The toast identifies the action and the record. The authenticated app shell owns notices that must stay visible after navigation or when the BOM Builder opens the saved revision. The list owns notices for actions that remove a row. When the notice owner unmounts, its notices close. [App shell](apps/web/src/features/app-shell/authenticated-app-shell.tsx) · [Notice hook](apps/web/src/hooks/use-notice.tsx) · [Toast Standard](docs/ui/toasts.md)

- **Sources.** A save shows one toast for the Source and its Vendor Shades. The create toast stays visible on the Source detail page. A retirement that returns to the catalog shows a toast. If the detail page stays open, Source Status shows the result. [Creation](apps/web/src/features/sources/source-create-page.tsx) · [Detail](apps/web/src/features/sources/source-detail-page.tsx)
- **Products and Product Variants.** Saving a Product and its Product Image is one save with one toast. A Product Variant save names the Variant. Activation and inactivation show one toast in the list or detail. The inactivation toast tells the User whether the action included active Product Variants. If the status filter hides the row after either action, focus moves to **Create product** and the toast stays visible. After deletion removes a Product row, focus moves to the list feedback. [Product edit](apps/web/src/features/products/product-edit-page.tsx) · [Product Variant actions](apps/web/src/features/products/components/product-variants-card.tsx) · [Product list](apps/web/src/features/products/product-management-page.tsx)
- **Materials and Pattern Sets.** Linking or unlinking a Source produces a toast naming the Material and Source. When the User replaces the Preferred Source, the updated section shows the result. Pattern Set saves, retirement, and restoration name the Pattern Set. [Material relationships](apps/web/src/features/materials/components/material-relationship-dialog.tsx) · [Pattern Sets](apps/web/src/features/pattern-sets/pattern-sets-page.tsx)
- **Production Orders.** Register and edit confirmations show the Production Order Number. If a restore response identifies a recovered BOM Implementation, the same toast includes its name and ID. When an archive or lifecycle action removes a row, focus can return to the list view control. [Order form](apps/web/src/features/production-orders/components/production-order-dialog.tsx) · [Order list](apps/web/src/features/production-orders/production-orders-page.tsx)
- **Bills of Materials.** The Builder names the BOM Template or BOM Implementation after a save, including a Template application or derivation. After an edit, the Builder accepts the returned revision and keeps the toast visible. Template association and saving an Implementation to the catalog name the destination. Delete and restore toasts name the BOM. [Builder save](apps/web/src/features/bills-of-materials/builder/use-bom-builder-persistence.ts) · [Template association](apps/web/src/features/bills-of-materials/components/template-product-scope.tsx) · [Catalog save](apps/web/src/features/bills-of-materials/components/save-implementation-to-catalog.tsx) · [BOM actions](apps/web/src/features/bills-of-materials/components/bill-of-materials-actions.tsx)

## Keep the draft available when a save fails

Field messages stay beside the values the User can correct. The active dialog shows recoverable action errors and keeps the User's values and selections. A rejected Source retirement lists the Materials that need a replacement Preferred Source. A BOM restore conflict can link to the conflicting BOM. A direct failure can use an error toast when recovery belongs on the page. [Dialog Error Standard](docs/ui/dialog-errors.md) · [Source detail](apps/web/src/features/sources/source-detail-page.tsx) · [BOM mutation dialog](apps/web/src/features/bills-of-materials/components/bill-of-materials-mutation-dialog.tsx)

A timeout or lost response can leave a write uncertain. The User can check the list or record with a separate read. The check keeps the draft and sends no second write. In the BOM Builder, the User can compare matching catalog records or see the saved BOM revision and lines alongside the draft. The existing newer-version notice still handles a stale BOM save and lets the User choose when to reload. [Write error classification](apps/web/src/lib/api/transport.ts) · [BOM recovery](apps/web/src/features/bills-of-materials/components/catalog-write-error.tsx) · [Builder](apps/web/src/features/bills-of-materials/builder/bom-builder-page.tsx)

## Architecture Views

### C4 Level 3 — Web client

```mermaid
flowchart TD
  subgraph Web["Web client (React)"]
    Shell["Authenticated app shell"]
    Editor["Catalog form or BOM Builder"]
    List["Catalog or Production Order list"]
    Toast["Toast display"]
    Editor -->|"Report a confirmed save through the session"| Shell
    Shell -->|"Show the notice across navigation"| Toast
    List -->|"Show the result for a row action"| Toast
  end
```

### C4 Dynamic — Check an uncertain BOM save

```mermaid
sequenceDiagram
  actor User
  box Frontend
    participant Builder as BOM Builder
    participant Recovery as BOM error panel
  end
  box Backend
    participant API as BOM API
    participant DB as PostgreSQL
  end
  User->>Builder: Save the draft
  Builder->>API: Send the write
  Note over Builder,API: The client receives no confirmed result
  Builder->>Recovery: Keep the draft and show the check action
  User->>Recovery: Check saved BOM
  Recovery->>API: Read the BOM detail
  API->>DB: Read the saved record
  DB-->>API: Saved BOM
  API-->>Recovery: Saved revision and lines
  Recovery-->>User: Show saved values beside the draft
```

## Focused Coverage

- Authenticated catalog route tests use controlled API responses to verify confirmation after navigation, Product Image saves, field and dialog errors, and focus after a row disappears. [Sources](apps/web/src/routes/-source-create.test.tsx) · [Products](apps/web/src/routes/-products.test.tsx) · [Product Variants](apps/web/src/routes/-product-variants.test.tsx) · [Materials](apps/web/src/routes/-materials.test.tsx) · [Pattern Sets](apps/web/src/routes/-pattern-sets.test.tsx)
- Production Order tests cover registration and editing with the Order Number in the toast, rejected saves, and restores with and without a recovered BOM Implementation. [Production Orders](apps/web/src/routes/-production-orders.test.tsx)
- BOM route tests cover creation, confirmation after the Builder accepts the saved revision, and checking an uncertain create without sending it again or replacing the draft. They also cover stale-save recovery, association, catalog saves, and restore conflicts. The notice tests cover cleanup and callbacks that finish after their owner unmounts. [BOM routes](apps/web/src/routes/-bills-of-materials.test.tsx) · [Notices](apps/web/src/hooks/use-notice.test.tsx)

## Focused Verification

- From `apps/web`, `pnpm test src/routes/-source-create.test.tsx src/routes/-source-edit.test.tsx src/routes/-source-detail.test.tsx src/routes/-products.test.tsx src/routes/-product-variants.test.tsx src/routes/-materials.test.tsx src/routes/-pattern-sets.test.tsx src/routes/-production-orders.test.tsx src/routes/-bills-of-materials.test.tsx src/hooks/use-notice.test.tsx` — 181 tests passed across 10 files. The test runner logged React `act` and `/sign-in` route warnings.
- Mermaid 11.15.0 parsed both diagrams.
- After the Product availability update, `pnpm test src/routes/-products.test.tsx src/routes/-product-variants.test.tsx` from `apps/web` passed all 52 tests. The local browser showed the activation toast on detail and the inactivation toast after the Active filter hid the row.
- `git diff --check -- changes.md` passed.

## Scope Boundaries

This feature covers feedback and recovery for catalog and Production Order actions. Ordinary reads, filters, local draft edits, canceled actions, and authentication flows have their existing behavior. The User starts any retry of an uncertain write.

The previous handoff for BOM draft protection is available with `git show 765f63b:changes.md`. [BOM draft protection specification](.scratch/bom-draft-protection/PRD.md)
