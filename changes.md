# Associate BOM Templates with Product Variants

An Operator can associate a standalone BOM Template with an existing Product or Product Variant. The Bills of Materials Catalog and BOM detail show the direct association. A Product can have a Template for shared construction while its Variant has a different Template. [Issue 03](.scratch/production-orders/issues/03-associate-bom-templates-with-product-variants.md) · [Domain glossary](GLOSSARY.md)

## Choose and view the direct association

Open the **Actions** menu for a standalone Template. Select **Associate Product** to choose a Product with a free Template slot. Select **Associate Product Variant** to choose the parent Product and then a Variant with a free slot. The selected catalog records must be active and non-deleted. The Variant picker includes active Products that already have their own Template. [BOM row actions](apps/web/src/features/bills-of-materials/components/bill-of-materials-actions.tsx) · [Variant picker](apps/web/src/features/bills-of-materials/components/template-product-variant-picker-dialog.tsx)

The pickers use the Product catalog's session cache for Product availability. They use the BOM list to find occupied slots. When an Operator inactivates a Product in the same session, the picker excludes it on reopening. After a successful association, the app refreshes the BOM queries and announces the result. Closing the Variant picker returns keyboard focus to the row's **Actions** button. [BOM queries](apps/web/src/features/bills-of-materials/api/bills-of-materials.ts) · [Product queries](apps/web/src/features/products/api/products.ts)

For a Variant association, the catalog and detail show the Variant name and ID with its parent Product. The API returns the parent Product within the `productVariant` reference. The `product` field represents a direct Product association. Catalog search accepts a Variant or parent Product name or ID. [BOM read service](apps/api/app/modules/bills_of_materials/services/read_bills_of_materials.ts) · [Catalog view](apps/web/src/features/bills-of-materials/bills-of-materials-catalog-page.tsx) · [BOM detail](apps/web/src/features/bills-of-materials/builder/bom-builder-page.tsx)

## Protect each Template slot

| Destination | Authenticated endpoint | Request field |
| --- | --- | --- |
| Product | `POST /bills-of-materials/{id}/product` | `productId` |
| Product Variant | `POST /bills-of-materials/{id}/product-variant` | `productVariantId` |

Each request accepts one destination ID. The association service locks the saved Template and checks that it is standalone. It locks the catalog destination before it checks the slot. For a Variant, it locks the parent Product before the Variant. This follows the lock order for catalog availability changes. An unavailable destination returns `422`. An occupied slot returns `409 Conflict` with the current Template reference. [Routes](apps/api/start/routes.ts) · [Request validation](packages/shared-validation/src/bills-of-materials.ts) · [Association service](apps/api/app/modules/bills_of_materials/services/associate_bill_of_materials_template.ts) · [Slot service](apps/api/app/modules/bills_of_materials/services/template_product_slot.ts)

PostgreSQL adds a foreign key from a BOM to its Product Variant. When `product_variant_id` has a value, a check constraint requires `kind = 'template'` and `product_id IS NULL`. A partial unique index allows at most one non-deleted Template for each Variant. The Product slot has its own unique index. [Variant association migration](apps/api/database/migrations/1789957000000_add_bom_template_product_variant_association.ts) · [Product slot index](apps/api/database/migrations/1789524800000_add_bill_of_materials_soft_delete.ts) · [Catalog availability rules](apps/api/app/modules/products/catalog_availability.ts)

## Delete or restore a linked Template

An Operator can soft-delete a Template to release its slot. The Template keeps its association. An Admin can restore that Template when the slot is free, even if the saved destination is inactive or soft-deleted. If another Template occupies the slot, the dialog shows the conflict and gives the Admin a link to the current Template. The confirmation names the direct Variant and explains which slot the action affects. [Lifecycle service](apps/api/app/modules/bills_of_materials/services/delete_and_restore_bill_of_materials.ts) · [Lifecycle dialog](apps/web/src/features/bills-of-materials/components/bill-of-materials-mutation-dialog.tsx)

The BOM views show the saved association after a Product or Variant is soft-deleted. A soft-deleted Variant or Product makes the associated Template read-only. This also applies when a Variant's parent Product is soft-deleted. The API rejects edits until the catalog record is restored. [BOM read service](apps/api/app/modules/bills_of_materials/services/read_bills_of_materials.ts) · [BOM update service](apps/api/app/modules/bills_of_materials/services/update_bill_of_materials.ts)

## Architecture Views

### UML — Domain Relationships

```mermaid
classDiagram
  direction LR
  class Product
  class ProductVariant["Product Variant"]
  class BOMTemplate["BOM Template"]
  Product "1" -- "1..*" ProductVariant : owns
  Product "0..1" -- "0..*" BOMTemplate : direct association
  ProductVariant "0..1" -- "0..*" BOMTemplate : direct association
  note for BOMTemplate "Standalone or one direct association. At most one non-deleted Template per catalog record."
```

### C4 Level 3 — Web application

```mermaid
flowchart LR
  subgraph Web["Web application · React"]
    Catalog["BOM catalog<br/>Show and search associations"]
    Actions["BOM row Actions<br/>Start an association"]
    ProductPicker["Product picker<br/>Show free Product slots"]
    VariantPicker["Product Variant picker<br/>Choose a Product and Variant"]
    Detail["BOM detail<br/>Show the direct association"]
    Lifecycle["BOM lifecycle dialog<br/>Identify the affected slot"]
    Catalog --> Actions
    Catalog -->|Open a Template| Detail
    Actions --> ProductPicker
    Actions --> VariantPicker
    Actions -->|Request delete or restore| Lifecycle
  end
  API["Foundry API"]
  Catalog -->|Read associations| API
  ProductPicker -->|Read Products and occupied slots| API
  VariantPicker -->|Read Products, Variants, and occupied slots| API
  Actions -->|Save the association| API
  Detail -->|Read the Template| API
  Lifecycle -->|Delete or restore the Template| API
```

### C4 Level 3 — Foundry API

```mermaid
flowchart LR
  Web["Web application"]
  subgraph API["Foundry API · AdonisJS"]
    Products["Products module<br/>Serve catalog lists and availability rules"]
    BOM["Bills of Materials controller<br/>Validate BOM requests"]
    Association["Template association service<br/>Link a standalone Template"]
    Lifecycle["BOM lifecycle service<br/>Soft-delete or restore a Template"]
    Slot["Template slot service<br/>Check the slot and lock new destinations"]
    Reads["BOM read service<br/>Return direct association and availability"]
    BOM --> Association
    BOM --> Lifecycle
    BOM --> Reads
    Association --> Slot
    Lifecycle -->|Find the current Template| Slot
    Slot -->|Check availability| Products
    Reads -->|Read availability rules| Products
  end
  DB[("PostgreSQL<br/>BOMs, Products, and Product Variants")]
  Web -->|List catalog records| Products
  Web -->|Read or change a Template| BOM
  Products -->|Read catalog records| DB
  Slot -->|Lock destination or read slot| DB
  Association -->|Save the association| DB
  Lifecycle -->|Lock records and set deletion state| DB
  Reads -->|Read BOM and catalog references| DB
```

### C4 Dynamic — Associate a Product Variant

```mermaid
sequenceDiagram
  actor Operator
  box Web application
    participant Actions as BOM row Actions
    participant Picker as Product Variant picker
  end
  box Foundry API
    participant Products as Product catalog controllers
    participant BOM as Bills of Materials controller
    participant Associate as Template association service
    participant Slot as Template slot service
  end
  participant DB as PostgreSQL
  Operator->>Actions: Select Associate Product Variant
  Actions->>Picker: Open the picker
  opt Lists need a fetch
    Picker->>Products: Read the Product list
    Products-->>Picker: Products and status
    Picker->>BOM: Read the BOM list for occupied slots
    BOM-->>Picker: Template associations
  end
  Operator->>Picker: Choose a Product
  opt Variant list needs a fetch
    Picker->>Products: Read its Variants
    Products-->>Picker: Variants and status
  end
  Operator->>Picker: Choose an eligible Variant
  Picker->>Actions: Submit the selected Variant
  Actions->>BOM: POST /bills-of-materials/{id}/product-variant
  BOM->>Associate: Associate the Template
  Associate->>DB: Lock the standalone Template
  Associate->>Slot: Check the requested Variant
  Slot->>DB: Lock the Product, then the Variant
  opt Product and Variant are available
    Slot->>DB: Find the current Template in the slot
  end
  alt Variant is available and slot is free
    Slot-->>Associate: Variant database ID
    Associate->>DB: Save the Variant association
    Associate-->>BOM: Updated Template detail
    BOM-->>Actions: 200 OK
    Actions-->>Operator: Announce success and return focus
  else Slot is occupied
    Slot-->>Associate: Current Template reference
    Associate-->>BOM: Slot conflict
    BOM-->>Actions: 409 Conflict
    Actions-->>Picker: Keep the picker open and show the error
  else Product or Variant is unavailable
    Slot-->>Associate: Destination unavailable
    Associate-->>BOM: Validation failed
    BOM-->>Actions: 422
    Actions-->>Picker: Keep the picker open and show the error
  end
```

### C4 Dynamic — Delete or restore a Variant Template

```mermaid
sequenceDiagram
  actor Operator
  actor Admin
  box Web application
    participant Dialog as BOM lifecycle dialog
  end
  box Foundry API
    participant BOM as Bills of Materials controller
    participant Lifecycle as BOM lifecycle service
    participant Slot as Template slot service
  end
  participant DB as PostgreSQL
  Operator->>Dialog: Confirm deletion
  Dialog->>BOM: DELETE /bills-of-materials/{id}
  BOM->>Lifecycle: Soft-delete the Template
  Lifecycle->>DB: Lock the Template and set its deletion time
  Lifecycle-->>BOM: Template deleted and slot free
  BOM-->>Dialog: 204 No Content
  Admin->>Dialog: Confirm restoration
  Dialog->>BOM: POST /bills-of-materials/{id}/restore
  BOM->>Lifecycle: Restore after Admin authorization
  Lifecycle->>DB: Lock the deleted Template and its Variant
  Lifecycle->>Slot: Find the current Template in the Variant slot
  Slot->>DB: Read the slot while the Variant is locked
  alt Slot is free
    Lifecycle->>DB: Clear deletion time on the same Template
    Lifecycle-->>BOM: Restored Template detail
    BOM-->>Dialog: 200 OK
  else Slot is occupied
    Lifecycle-->>BOM: Current Template reference
    BOM-->>Dialog: 409 Conflict
  end
```

## Focused Coverage

- The authenticated API tests link different Templates to a Product and its Variant. They cover rejected reassignment, inactive or deleted destinations, competing associations, and competing restores. They also cover restoring a Template with a deleted Variant and rejecting edits while the Variant is deleted. [Product relationship tests](apps/api/tests/functional/bills_of_materials/product_relationships.spec.ts)
- The Web tests select a Variant whose parent Product already has a Template. They check the catalog, BOM detail, keyboard focus, and the Variant information in delete and restore confirmations. A same-session test inactivates a Product and checks the reopened picker. [BOM route tests](apps/web/src/routes/-bills-of-materials.test.tsx)

## Focused Verification

- The affected Japa selection passed 68 API tests against local PostgreSQL.
- The affected Vitest selection passed 109 Web tests across eight files. The same-session picker regression passed again after a type-only test correction.
- API, Web, and shared-validation type checks passed. Focused ESLint, Oxlint, and `git diff --check` passed.
- The local development migration completed in batch 26. Lucid generated the new Product Variant field in the tracked schema. [Generated schema](apps/api/database/schema.ts)
- The Standards and Spec re-reviews closed with zero actionable findings. The repository reserves the full `pnpm quality` gate for the human and CI. [Repository guidelines](AGENTS.md)

## Scope Boundaries

An Operator can create a standalone Template, Product, or Product Variant while BOM work is pending. Issue 04 covers preparing a BOM Implementation from a Template on a Production Order. Issue 06 covers creating a catalog record and an associated Template in one action. [Issue 04](.scratch/production-orders/issues/04-prepare-an-implementation-from-a-bom-template.md) · [Issue 06](.scratch/production-orders/issues/06-save-an-implementation-as-a-product-or-variant.md)
