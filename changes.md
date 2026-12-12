# Restore a cancelled Production Order with the BOM removed at cancellation

An Operator can delete an active Production Order when a sale is cancelled. An Admin can restore the same order with its original Production Order Number and data. Only the BOM Implementation removed with the order returns to active work. Earlier deleted Implementations stay deleted. [Issue 08](.scratch/production-orders/issues/08-delete-and-restore-cancelled-production-orders.md) · [Domain glossary](GLOSSARY.md)

## Cancel a sale

In the active Production Orders list, select **Delete** and confirm the order number. Foundry does not require a reason. The API locks the active order first. If the order has a current BOM Implementation, the API locks it and marks it for recovery. It then soft-deletes the Implementation and the order in one transaction. Both leave the active lists. The BOM Lines and the BOM Origin of each derived BOM Template stay intact. [Order actions](apps/web/src/features/production-orders/production-orders-page.tsx) · [Order service](apps/api/app/modules/production_orders/services/production_orders_service.ts)

## Recover the correct BOM

An Admin opens **Deleted orders** and selects **Restore**. The API checks the Admin role for both the list and the restore request. It locks the deleted order and looks for an Implementation that belongs to that order and has `deleted_with_order` set to true. [Order controller](apps/api/app/modules/production_orders/controllers/production_orders_controller.ts) · [BOM selection](apps/api/app/modules/bills_of_materials/services/implementation_order_slot.ts)

| State at cancellation | Result after Restore |
| --- | --- |
| Implementation B was current. An Operator had already deleted A. | The same B returns with its BOM Lines. A stays deleted. |
| An Operator had already deleted A. The order had no current Implementation. | The order returns with a free BOM slot. A stays deleted. |
| The order never had an Implementation. | The order returns with a free BOM slot. |

The migration adds `production_orders.deleted_at` and sets `deleted_with_order` to false for existing BOMs. A check constraint permits the marker only on a deleted BOM with an order. A unique index permits at most one marked BOM per order. Restore clears the marker and restores both records in one transaction. If either write fails, PostgreSQL rolls back both changes. [Migration](apps/api/database/migrations/1789957200000_soft_delete_production_orders.ts)

After Delete, the web client removes the cached order detail. After Restore, it saves the detail from the response. Both actions refresh the order and BOM lists. If the client cannot confirm the result, select **Refresh list** to check the order without sending the action again. [Query updates](apps/web/src/features/production-orders/api/queries.ts)

## Inspect a BOM while its order is deleted

With **Include deleted** selected, an Admin can still identify the order in the BOM catalog. The API loads the deleted owner and returns `production-order-deleted` as the read-only reason. The catalog shows the order number and name as text and hides the separate BOM restore action. The builder tells the Admin to restore the Production Order first. [BOM reads](apps/api/app/modules/bills_of_materials/services/read_bills_of_materials.ts) · [Shared schema](packages/shared-validation/src/bills-of-materials.ts) · [Catalog](apps/web/src/features/bills-of-materials/bills-of-materials-catalog-page.tsx) · [Builder](apps/web/src/features/bills-of-materials/builder/bom-builder-page.tsx)

## Architecture Views

### UML — Domain Relationships

```mermaid
classDiagram
  ProductionOrder "1" -- "0..*" BOMImplementation : owns
  BOMImplementation "1" *-- "0..*" BOMLine : contains
  BOMTemplate "0..*" --> "0..1" BOMImplementation : BOM Origin
  note for ProductionOrder "At most one current Implementation. Cancellation marks only that Implementation for recovery."
```

### C4 Level 3 — Web

```mermaid
flowchart LR
  subgraph Web["Web · React"]
    Orders["ProductionOrdersPage"]
    Catalog["BillsOfMaterialsCatalogPage"]
    Actions["BillOfMaterialsActions"]
    Builder["BomBuilderPage"]
    Catalog -->|Pass read-only reason| Actions
    Catalog -->|Open BOM| Builder
  end
  Orders -->|List, delete or restore orders| API["Foundry API"]
  Catalog -->|Read BOMs and owner status| API
  Builder -->|Read BOM detail| API
```

### C4 Level 3 — API

```mermaid
flowchart LR
  subgraph API["API · AdonisJS"]
    Controller["Production Orders controller"] -->|Check access and dispatch| Orders["Production Orders service"]
    Orders -->|Use the same transaction| Slot["Implementation order slot"]
    Reads["BOM read service"]
  end
  Orders -->|Lock and update order| DB[(PostgreSQL)]
  Slot -->|Lock and update Implementation| DB
  Reads -->|Load owner and BOM Origin including deleted records| DB
```

### C4 Dynamic — Delete an active order

```mermaid
sequenceDiagram
  box Frontend
    participant Page as ProductionOrdersPage
  end
  box Backend
    participant API as Orders controller
    participant Orders as Orders service
    participant Slot as Implementation order slot
    participant DB as PostgreSQL
  end
  Page->>API: DELETE /production-orders/:orderNumber
  API->>Orders: Delete active order
  Orders->>DB: Begin transaction and lock active order
  Orders->>Slot: Delete current Implementation if present
  Slot->>DB: Find and lock current Implementation
  opt Current Implementation exists
    Slot->>DB: Mark and soft-delete Implementation
  end
  Orders->>DB: Soft-delete order and commit
  Orders-->>API: Deletion complete
  API-->>Page: 204 No Content
```

### C4 Dynamic — Restore a cancelled order

```mermaid
sequenceDiagram
  box Frontend
    participant Page as ProductionOrdersPage
  end
  box Backend
    participant API as Orders controller
    participant Orders as Orders service
    participant Slot as Implementation order slot
    participant DB as PostgreSQL
  end
  Page->>API: POST /production-orders/:orderNumber/restore
  alt User lacks the Admin role
    API-->>Page: 403 Forbidden
  else Admin
    API->>Orders: Restore deleted order
    Orders->>DB: Begin transaction and lock deleted order
    Orders->>Slot: Recover Implementation for this cancellation
    Slot->>DB: Find and lock marked Implementation for this order
    opt Marked Implementation exists
      Slot->>DB: Clear marker and restore Implementation
    end
    Orders->>DB: Restore order, read detail and commit
    Orders-->>API: Active order detail
    API-->>Page: 200 OK with order detail
  end
```

## Focused Coverage

- The authenticated API tests check an empty slot with a previous deletion and a current Implementation with an older deletion. They verify identity, BOM Lines, BOM Origin, permissions and active list visibility. They force the order update to fail during each action to verify rollback. [Cancellation tests](apps/api/tests/functional/production_orders/cancellation.spec.ts)
- The web tests cover Delete, Admin recovery and **Refresh list** after an uncertain result. They also check the order label, available BOM actions and builder instructions while the order is deleted. [Order route tests](apps/web/src/routes/-production-orders.test.tsx) · [BOM route tests](apps/web/src/routes/-bills-of-materials.test.tsx)

## Focused Verification

| Check during implementation | Result |
| --- | --- |
| API functional tests for registration, archiving, cancellation and BOM ownership | 17 passed |
| Production Order and BOM web route tests | 61 passed |
| API and web TypeScript checks | Passed |
| Focused ESLint, Oxlint and `git diff --check` | Passed |
| Migration, status check and rollback on isolated PostgreSQL | Passed |

Docker Desktop was paused during verification. The development database migration was still pending at that time.

## Scope Boundaries

**Archive** records completed production. **Unarchive** can recover the most recently deleted Implementation when the slot is free. **Restore** uses only the cancellation marker. The deletion date has no effect on this choice. [Production Order rules](.scratch/production-orders/PRD.md)
