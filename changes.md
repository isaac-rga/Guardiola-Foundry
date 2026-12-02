# Give each Production Order its own BOM Implementation

An Operator can open a Production Order, create a BOM Implementation from scratch, and return to finish its Material Requirements. Each Implementation belongs to one order. The former Product Variant creation flow is retired. This change defines requirements independently of Inventory. [Issue 02](.scratch/production-orders/issues/02-move-bom-implementation-ownership-to-production-orders.md) · [Domain glossary](GLOSSARY.md)

## Create and reopen the BOM from the order

The order detail reads `currentImplementation` from the API. If the order has no current Implementation, **Create from scratch** opens the shared BOM builder. If it has a current Implementation, its name appears with the other order details as a direct link to the saved BOM. The builder suggests an editable name such as `01042 / Custom veil`. For a long order name, the suggestion keeps the formatted Production Order Number and fits the BOM name limit. The full order name still appears in the order context. [Order detail](apps/web/src/features/production-orders/production-order-detail-page.tsx) · [Order detail service](apps/api/app/modules/production_orders/services/production_orders_service.ts) · [Builder defaults](apps/web/src/features/bills-of-materials/builder/bom-builder-default-values.ts)

The builder can save a BOM Line before its Material or Material Quantity is known. Each line keeps its own completeness and verification state. On create, the API takes `productionOrderNumber`. The update contract excludes the owner. Different orders can use the same BOM name. The BOM catalog and detail return the order number and descriptive name. A rename refreshes those cached views and preserves the saved BOM name. [Shared validation](packages/shared-validation/src/bills-of-materials.ts) · [BOM reads](apps/api/app/modules/bills_of_materials/services/read_bills_of_materials.ts) · [Order queries](apps/web/src/features/production-orders/api/queries.ts)

## Replace or restore an Implementation

An Operator can soft-delete the current Implementation in the BOM catalog. This frees the order's slot and preserves the BOM ID, BOM Lines, and BOM Origin. The Operator can then create a replacement from the order detail. An Admin can restore an earlier Implementation when the order has a free slot. If a replacement occupies the slot, the API returns `409 Conflict` and identifies the current BOM. [Lifecycle service](apps/api/app/modules/bills_of_materials/services/delete_and_restore_bill_of_materials.ts) · [Catalog dialog](apps/web/src/features/bills-of-materials/components/bill-of-materials-mutation-dialog.tsx)

Create and restore lock the same Production Order row before they check the slot. PostgreSQL also uses a partial unique index to allow only one non-deleted Implementation for the order. A foreign key requires an existing owner, a check constraint requires that owner for every Implementation, and a trigger prevents changes to the saved owner. If another request fills the slot while the Operator works, the create request returns `409 Conflict`. The Web app keeps the draft and refreshes the order so the Operator can see the current BOM on return. [Order slot service](apps/api/app/modules/bills_of_materials/services/implementation_order_slot.ts) · [Ownership migration](apps/api/database/migrations/1789956900000_move_bom_implementation_ownership_to_production_orders.ts) · [BOM queries](apps/web/src/features/bills-of-materials/api/bills-of-materials.ts)

## Architecture Views

### UML — Domain Relationships

```mermaid
classDiagram
  direction LR
  class ProductionOrder["Production Order"]
  class BillOfMaterials["Bill of Materials"]
  class BOMImplementation["BOM Implementation"]
  class BOMTemplate["BOM Template"]
  class BOMLine["BOM Line"]
  ProductionOrder "1" -- "0..*" BOMImplementation : owns
  BillOfMaterials <|-- BOMImplementation
  BillOfMaterials <|-- BOMTemplate
  BillOfMaterials "1" *-- "0..*" BOMLine : contains
  BillOfMaterials "0..*" --> "0..1" BillOfMaterials : immediate BOM Origin
  note for BOMImplementation "Permanent owner. At most one non-deleted Implementation per order."
```

### C4 Level 3 — Web application

```mermaid
flowchart LR
  subgraph Web["Web application · React"]
    Order["Production Order detail<br/>Show the current BOM or create action"]
    Builder["BOM builder<br/>Edit the name and BOM Lines"]
    Catalog["BOM catalog<br/>Show the owner and lifecycle actions"]
    Lifecycle["BOM lifecycle dialog<br/>Confirm deletion or restoration"]
    Order -->|Open or start a BOM| Builder
    Catalog -->|Open the owner| Order
    Catalog -->|Open a saved BOM| Builder
    Catalog -->|Delete or restore| Lifecycle
  end
  API["Foundry API"]
  Order -->|Read the current BOM reference| API
  Builder -->|Read or save a BOM| API
  Catalog -->|List BOMs and owners| API
  Lifecycle -->|Submit a lifecycle action| API
```

### C4 Level 3 — API

```mermaid
flowchart LR
  Web["Web application"]
  subgraph API["AdonisJS API"]
    Orders["Production Orders controller"]
    OrderDetail["Production Orders service<br/>Read the order and its current BOM"]
    BOMs["Bills of Materials controller"]
    Reads["BOM read service<br/>Return the order with its BOM"]
    Writes["BOM create and lifecycle services<br/>Save, delete, or restore a BOM"]
    Slot["Implementation order slot service<br/>Lock the owner and check the current BOM"]
    Orders --> OrderDetail
    OrderDetail -->|Find the current BOM| Slot
    BOMs --> Reads
    BOMs --> Writes
    Writes -->|Check the slot on create or restore| Slot
  end
  DB[("PostgreSQL<br/>Production Orders, BOMs, and BOM Lines")]
  Web -->|Read or edit an order| Orders
  Web -->|Read, save, delete, or restore a BOM| BOMs
  OrderDetail -->|Read or update an order| DB
  Reads -->|Read BOM and owner| DB
  Writes -->|Write the BOM and its lines or deletion state| DB
  Slot -->|Lock order and read current BOM| DB
```

### C4 Dynamic — Create an Implementation from scratch

```mermaid
sequenceDiagram
  actor Operator
  box Web application
    participant Order as Production Order detail
    participant Builder as BOM builder
  end
  box AdonisJS API
    participant Orders as Production Orders controller
    participant BOM as Bills of Materials controller
    participant Writer as Create BOM service
    participant Slot as Implementation order slot service
  end
  participant DB as PostgreSQL
  Operator->>Order: Open the Production Order
  Order->>Orders: Get order detail
  Orders-->>Order: Order with no current Implementation
  Operator->>Order: Select Create from scratch
  Order->>Builder: Open with editable suggested name
  Operator->>Builder: Save name and BOM Lines
  Builder->>BOM: POST /bills-of-materials with order number
  BOM->>Writer: Create Implementation
  Writer->>Slot: Claim order slot in the transaction
  Slot->>DB: Lock the order and check for a current BOM
  alt Slot is free
    Slot-->>Writer: Owner confirmed
    Writer->>DB: Save Implementation and lines
    Writer-->>BOM: Saved BOM
    BOM-->>Builder: 201 Created
    Builder-->>Order: Refresh and return to the order
  else Another request filled the slot
    Slot-->>Writer: Current BOM reference
    Writer-->>BOM: Slot conflict
    BOM-->>Builder: 409 Conflict
    Builder-->>Order: Refresh the slot and keep the draft open
  end
```

### C4 Dynamic — Delete or restore an Implementation

```mermaid
sequenceDiagram
  actor Operator
  actor Admin
  box Web application
    participant Dialog as BOM lifecycle dialog
  end
  box AdonisJS API
    participant BOM as Bills of Materials controller
    participant Lifecycle as BOM lifecycle service
    participant Slot as Implementation order slot service
  end
  participant DB as PostgreSQL
  Operator->>Dialog: Confirm deletion
  Dialog->>BOM: DELETE /bills-of-materials/{id}
  BOM->>Lifecycle: Soft-delete the current BOM
  Lifecycle->>DB: Set deletion time and release the slot
  Lifecycle-->>BOM: Deleted
  BOM-->>Dialog: 204 No Content
  Admin->>Dialog: Confirm restoration
  Dialog->>BOM: POST /bills-of-materials/{id}/restore
  BOM->>Lifecycle: Restore after Admin check
  Lifecycle->>Slot: Lock the owner in the transaction
  Slot->>DB: Lock the Production Order row
  Lifecycle->>DB: Lock the deleted BOM
  Lifecycle->>Slot: Find current Implementation
  Slot->>DB: Read the slot while the order is locked
  alt Slot is free
    Lifecycle->>DB: Clear deletion time on the same BOM
    Lifecycle-->>BOM: Restored BOM
    BOM-->>Dialog: 200 OK
  else Slot is occupied
    Lifecycle-->>BOM: Current BOM reference
    BOM-->>Dialog: 409 Conflict
  end
```

## Focused Coverage

- Authenticated API tests cover incomplete saves and edits, permanent ownership, repeated BOM names on different orders, and the saved name after an order rename. They also cover replacement, Admin authorization, retained BOM identity and Origin, and overlapping create and restore requests. [Ownership tests](apps/api/tests/functional/bills_of_materials/production_order_ownership.spec.ts)
- Web tests cover the order entry point, the editable name, a long name, and reopening the saved BOM. They also check that a rename refreshes a warm BOM cache and that a create conflict keeps the draft while the order shows the current BOM on return. [Order route tests](apps/web/src/routes/-production-orders.test.tsx) · [Builder default tests](apps/web/src/features/bills-of-materials/builder/bom-builder-default-values.test.ts)

## Focused Verification

- 60 affected API tests passed against a disposable PostgreSQL database. The catalog search performance test passed separately. The PostgreSQL migration applied and rolled back in that environment.
- `pnpm db:migrate` applied the ownership migration in the local development database after the approved cleanup. `pnpm db:status` reported the migration complete.
- 73 affected Web tests passed. A final rerun of the Production Order route and BOM builder default suites passed 9 tests after the cache helper change.
- API and Web type checks, lint on changed API, Web, and shared code, and `git diff --check` passed. The standards and specification re-reviews closed with zero actionable findings.

## Scope Boundaries

Standalone and Product BOM Templates keep their existing create and edit flows. The existing API can copy a BOM Template into a Production Order and record the Template as its immediate BOM Origin. The order's Template picker and adjustment before save belong to issue 04. Production Order archiving and cancellation belong to later issues. [Production Orders specification](.scratch/production-orders/PRD.md) · [Issue 04](.scratch/production-orders/issues/04-prepare-an-implementation-from-a-bom-template.md)

The rollout assumes that no legacy BOM Implementations require reclassification. The migration checks for legacy Implementations before it changes the schema. In the local development database, two soft-deleted Variant-owned Implementations were backed up and removed with approval before the migration ran. [Ownership migration](apps/api/database/migrations/1789956900000_move_bom_implementation_ownership_to_production_orders.ts)
