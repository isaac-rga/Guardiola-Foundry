# Derive a standalone BOM Template from an open BOM Implementation

An Operator can select **Derive Template** while viewing a Production Order’s current BOM Implementation. The Operator can save its construction under a separate name for use on future orders. Issue 05 adds an entry point to the existing derivation flow. The API already supported this copy operation. [Issue 05](.scratch/production-orders/issues/05-derive-a-standalone-template-from-an-implementation.md) · [Domain glossary](GLOSSARY.md)

## Open the Implementation and name the Template

Open the saved Implementation and select **Derive Template**. The builder shows this action only for an Implementation that is current. The button uses the same navigation as the BOM catalog action and passes the source BOM ID to the derivation builder. [Existing BOM builder](apps/web/src/features/bills-of-materials/builder/existing-bom-builder.tsx) · [BOM workflow](apps/web/src/features/bills-of-materials/bills-of-materials-workflow.tsx)

The builder identifies the BOM Origin and suggests `New Template` as the BOM Name. Enter a BOM Name, leave the Product empty, and select **Save BOM**. The builder copies the saved construction. To change a copied line, edit the Template after saving it. If the save fails, the builder keeps the name and draft available for another attempt. [BOM builder](apps/web/src/features/bills-of-materials/builder/bom-builder-page.tsx) · [Save logic](apps/web/src/features/bills-of-materials/builder/use-bom-builder-persistence.ts)

## Keep the copy independent and retain its BOM Origin

`POST /bills-of-materials/{implementationId}/templates` creates a standalone Template when the request has no Product association. The Template has its own ID and belongs to no Production Order, Product, or Product Variant. Each copied BOM Line gets a new ID and starts Unverified. The copy keeps the line order and pending Material Requirements. Later edits affect only the BOM that the Operator edits. If the source Implementation is soft-deleted, the Template keeps its immediate BOM Origin and reports the source as unavailable. [Derivation service](apps/api/app/modules/bills_of_materials/services/derive_bill_of_materials_template.ts)

## Architecture Views

### C4 Level 3 — Web client

```mermaid
flowchart LR
  subgraph Web[React web client]
    Editor[Open Implementation] -->|Derive Template| Draft[Template derivation builder]
    Catalog[BOM catalog] -->|Derive Template| Draft
  end
  Draft -->|Save named copy| API[BOM API]
```

### C4 Dynamic — Save a standalone Template

```mermaid
sequenceDiagram
  actor Operator
  box Frontend
    participant Editor as Open Implementation
    participant Draft as Template derivation builder
  end
  box Backend
    participant API as BOM API
    participant Service as Derivation service
    participant DB as PostgreSQL
  end
  Operator->>Editor: Select Derive Template
  Editor->>Draft: Open with source BOM ID through the route
  Operator->>Draft: Enter a name and save with no Product
  Draft->>API: Submit source ID and Template name
  API->>Service: Derive standalone Template
  Service->>DB: Save Template with BOM Origin and copied lines
  API-->>Draft: Return saved Template
```

## Focused Coverage

- The authenticated API test copies a verified outer skirt and a lining with no Material or Material Quantity. It checks that the copied skirt starts Unverified and the lining stays incomplete. It then edits the Template, reads the source, edits and soft-deletes the source, and reads the Template again to check its lines and BOM Origin. [Derivation test](apps/api/tests/functional/bills_of_materials/template_derivation.spec.ts)
- The web route test opens the same flow from the catalog and from an open Implementation. At each entry point it changes the suggested name, retries a failed save, checks the standalone request, and finds the saved Template in the catalog. [BOM route test](apps/web/src/routes/-bills-of-materials.test.tsx)

## Focused Verification

- BOM web route tests — 46 passed.
- Authenticated API tests for Template derivation, Template application, and Production Order ownership — 12 passed.
- Web TypeScript build check, scoped web Oxlint, scoped API ESLint, and `git diff --check` — passed.
- Independent standards and specification reviews — both passed with zero open findings. The full `pnpm quality` gate remains for CI or a human run.
