# Save a BOM Implementation as a Product or Product Variant

An Operator can save the construction from a Production Order’s current BOM Implementation as a named BOM Template. In the same operation, Foundry creates the catalog record that owns the Template. The action copies the last saved construction. Save any changes to the Implementation before you start. [Issue 06](.scratch/production-orders/issues/06-save-an-implementation-as-a-product-or-variant.md) · [Domain glossary](GLOSSARY.md)

## Choose the catalog record

Open the Implementation and select **Save as product or variant**. Enter a Template name and choose its destination.

| Choice | Operator input | Catalog result | Direct owner of the Template |
| --- | --- | --- | --- |
| Product | New Product name | A Product with its initial `Base` Variant | New Product |
| Variant | Existing active Product and new Variant name | A Product Variant under the selected Product | New Product Variant |

Select **Save to catalog**. On success, the dialog closes and the builder shows the Template name and its saved association. The client refreshes the BOM list and the relevant catalog list. On failure, the dialog keeps the entries and shows the error. [Builder entry point](apps/web/src/features/bills-of-materials/builder/bom-builder-page.tsx) · [Catalog dialog](apps/web/src/features/bills-of-materials/components/save-implementation-to-catalog.tsx) · [Query updates](apps/web/src/features/bills-of-materials/api/bills-of-materials.ts)

## Create the catalog record and copy the construction together

The dialog sends the Template name and one catalog choice to `POST /bills-of-materials/{originId}/templates`. The shared request contract makes catalog creation and a direct association through the existing `productId` field mutually exclusive. Standalone Template derivation remains available through **Derive Template**. [Request types](packages/shared-types/src/bills-of-materials.ts) · [Request validation](packages/shared-validation/src/bills-of-materials.ts)

The derivation service locks the source BOM and its lines. It uses the existing catalog creation rules in the same database transaction. For a new Product, the service rejects a name already used by an active or inactive Product in the catalog. The comparison ignores case and surrounding spaces. For a Variant, the service checks the parent Product and rejects a duplicate Variant name under that Product. [Product creation](apps/api/app/modules/products/products_service.ts) · [Variant creation](apps/api/app/modules/products/product_variants_service.ts)

The new Template records the source Implementation as its immediate BOM Origin. It gets its own lines, including pending Material Requirements. Later edits affect only the BOM being edited. If a line copy fails, the transaction rolls back the catalog record, the initial Variant when applicable, the Template, its association, and its lines. [Derivation service](apps/api/app/modules/bills_of_materials/services/derive_bill_of_materials_template.ts)

## Architecture Views

### UML — Domain relationships

Each Template created by this action has one direct catalog owner. Each Product and each Product Variant can own at most one current Template directly.

```mermaid
classDiagram
  ProductionOrder "1" -- "0..1" BOMImplementation : current construction
  BOMImplementation "1" <-- "0..*" BOMTemplate : BOM Origin for this action
  Product "1" *-- "1..*" ProductVariant : owns
  Product "0..1" -- "0..1" BOMTemplate : direct owner
  ProductVariant "0..1" -- "0..1" BOMTemplate : direct owner
```

### C4 Level 3 — Web client

```mermaid
flowchart LR
  subgraph Web[React web client]
    Builder[BOM builder] -->|Open from a saved Implementation| Dialog[Catalog dialog]
  end
  Dialog -->|Load Products for Variant selection| Products[Products API]
  Dialog -->|Submit Template name and catalog choice| BOM[BOM API]
```

### C4 Level 3 — API

```mermaid
flowchart LR
  subgraph API[AdonisJS API]
    Endpoint[Template derivation endpoint] --> Derive[BOM derivation service]
    Derive -->|Create Product and Base| Products[Product service]
    Derive -->|Create Variant under active Product| Variants[Product Variant service]
  end
  Products --> DB[(PostgreSQL)]
  Variants --> DB
  Derive -->|Save Template and copied lines| DB
```

### C4 Dynamic — Save the catalog record and Template

```mermaid
sequenceDiagram
  actor Operator
  box Frontend
    participant Dialog as Catalog dialog
  end
  box Backend
    participant API as BOM API
    participant Derive as Derivation service
    participant Catalog as Selected catalog creation service
    participant DB as PostgreSQL
  end
  Operator->>Dialog: Choose destination and enter names
  Dialog->>API: Submit catalog choice for saved Implementation
  API->>Derive: Derive Template
  Derive->>DB: Start transaction and lock source and lines
  Derive->>Catalog: Create destination in this transaction
  Catalog->>DB: Insert Product and Base, or insert Variant
  Catalog-->>Derive: Return new owner
  Derive->>DB: Insert Template with owner, BOM Origin, and copied lines
  alt All writes succeed
    Derive->>DB: Commit
    API-->>Dialog: Return Template and catalog association
  else A write fails
    Derive->>DB: Roll back
    API-->>Dialog: Return error
  end
```

## Focused coverage

The authenticated API tests check both direct owners, the initial `Base` Variant, the BOM Origin, and the copy of an incomplete line with a new ID. They also exercise an unavailable parent, a duplicate Variant name, and an invalid source. One test forces a line insert to fail after catalog creation and checks the database after rollback for both choices. [Catalog save tests](apps/api/tests/functional/bills_of_materials/save_as_catalog.spec.ts)

The web tests select each destination through the builder, check the request, and confirm that the success message identifies the association returned by the API. [BOM route tests](apps/web/src/routes/-bills-of-materials.test.tsx)

## Focused verification

| Check run during implementation | Result |
| --- | --- |
| API functional tests for catalog save, derivation, and ordinary catalog creation | 29 passed |
| BOM route tests in jsdom | 48 passed |
| Focused rerun after the request contract and helper name changed | 8 API tests and 4 web tests passed |
| Affected TypeScript and lint checks | Passed |
| `git diff --check` | Passed |
