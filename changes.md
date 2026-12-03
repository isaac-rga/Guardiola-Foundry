# Prepare a Production Order’s BOM Implementation from a Template

An Operator can use a BOM Template to prepare Material Requirements for one sold piece. The Operator can edit the copy before the first save. Saving creates the Production Order’s current BOM Implementation and keeps the Template available for reuse. [Issue 04](.scratch/production-orders/issues/04-prepare-an-implementation-from-a-bom-template.md) · [Domain glossary](GLOSSARY.md)

## Choose a Template and adjust the copy

Open a Production Order with a free Implementation slot and select **From template**. Search by Template name, Product, or Product Variant. Each result shows its association or the label **Standalone**. The picker includes only non-deleted Templates. [Production Order detail](apps/web/src/features/production-orders/production-order-detail-page.tsx) · [Template picker](apps/web/src/features/bills-of-materials/components/template-picker.tsx)

The builder loads the selected Template’s lines in order. It suggests an editable BOM Name from the order number and name, for example `00042 / Custom Jackie`. The Operator can add or remove lines, select a different Material, or change a quantity. The order page holds the selected Template snapshot so a background refresh preserves the draft. [Builder defaults](apps/web/src/features/bills-of-materials/builder/bom-builder-default-values.ts) · [BOM builder](apps/web/src/features/bills-of-materials/builder/bom-builder-page.tsx)

## Save the Implementation and its BOM Origin

The builder sends the order number, name, and edited lines to `POST /bills-of-materials/{templateId}/implementations`. A copied line carries its source line ID for validation. A new line carries `null`. The submitted list sets the final line order. Existing API callers can omit `lines` to copy all current Template lines. [Request schema](packages/shared-validation/src/bills-of-materials.ts) · [Builder save logic](apps/web/src/features/bills-of-materials/builder/use-bom-builder-persistence.ts)

In one transaction, the API checks the Template, claims the order slot, and validates the requested lines against the source and catalog records. It writes the Implementation with the Template as its immediate BOM Origin. Each saved line gets a new ID and starts Unverified. Later edits affect only the record that the Operator edits. A failed save rolls back the transaction. The builder shows the error and keeps the edited values. [Application service](apps/api/app/modules/bills_of_materials/services/apply_bill_of_materials_template.ts) · [Shared line planning](apps/api/app/modules/bills_of_materials/services/plan_requested_bill_of_materials_lines.ts)

## Architecture Views

### C4 Level 3 — Web client

```mermaid
flowchart LR
  subgraph Web[React web client]
    Order[Production Order detail] -->|Opens| Picker[Template picker]
    Picker -->|Returns selected snapshot| Order
    Order -->|Supplies order and snapshot| Builder[BOM builder]
  end
  Picker -->|Search and load detail| API[BOM API]
  Builder -->|Submit edited copy| API
```

### C4 Level 3 — BOM API

```mermaid
flowchart LR
  subgraph API[AdonisJS API]
    Controller[BOM controller] -->|Validated request| Apply[Template application service]
    Apply -->|Claim order| Slot[Order slot service]
    Apply -->|Validate draft| Plan[Line planner]
    Apply -->|Build independent lines| Copy[Copy snapshot function]
  end
  Apply -->|Save Implementation and lines together| DB[(PostgreSQL)]
```

### C4 Dynamic — First save from a Template

```mermaid
sequenceDiagram
  actor Operator
  box Frontend
    participant Builder as BOM builder
  end
  box Backend
    participant API as BOM controller
    participant Apply as Template application service
    participant DB as PostgreSQL
  end
  Operator->>Builder: Adjust Material Requirements and save
  Builder->>API: Submit edited lines for this order and Template
  API->>Apply: Apply Template
  Apply->>DB: Lock source and check order slot in transaction
  alt Source, slot, and draft are valid
    Apply->>DB: Write Implementation, BOM Origin, and lines, then commit
    Apply-->>API: Saved Implementation
    API-->>Builder: Created
    Builder-->>Operator: Return to order with current Implementation
  else Source unavailable, slot occupied, or draft invalid
    Apply->>DB: Roll back transaction
    Apply-->>API: Save failed
    API-->>Builder: Error response
    Builder-->>Operator: Show error and keep draft open
  end
```

## Focused Coverage

- The authenticated API tests apply an edited copy with an incomplete line. They check line order, fresh IDs, Unverified state, and BOM Origin. They also check independent edits, rollback after a line write fails, and two concurrent saves for one order. [Template application tests](apps/api/tests/functional/bills_of_materials/template_application.spec.ts)
- The web test selects a standalone Template and changes its quantity from `3.125` to `4.25`. It checks that the edit survives an occupied slot, a deleted Template, and a stale source line. The Operator replaces the stale line and saves successfully once the source and slot are available. [BOM route test](apps/web/src/routes/-bills-of-materials.test.tsx)

## Focused Verification

| Implementation check | Result |
| --- | --- |
| Authenticated API tests | 13 passed |
| Web tests for BOM routes, Production Order routes, and builder defaults | 54 passed |
| TypeScript checks for API, web, shared types, and shared validation | Passed |
| Scoped ESLint, Oxlint, and `git diff --check` | Passed |

The independent Standards and Spec reviewers closed all findings. The full `pnpm quality` gate remains for the human or CI. [Repository guidelines](AGENTS.md)

`node ace.js migration:status` reported 31 completed migrations in the local development database. The latest was in batch 26. Issue 04 uses the existing schema.
