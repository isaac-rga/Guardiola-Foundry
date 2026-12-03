# Archive a completed Production Order and resume work on the same order

An Operator can select **Archive** when production is complete. Foundry keeps the Production Order Number and the current BOM Implementation for reference. Only an Admin can select **Unarchive** to resume work. Cancellation is a separate lifecycle action outside this change. [Issue 07](.scratch/production-orders/issues/07-archive-and-unarchive-completed-production-orders.md) · [Domain glossary](GLOSSARY.md)

## Consult a completed piece

Select **Archive** in the Actions column or on the order detail page. An Admin can also select **Unarchive** in the archived table. The row leaves the current list, and the result appears above the table. This action marks production as complete in Foundry and requires no reason. The order moves from the active list to **Archived orders**. Open it there to see the order and its Material Requirements. Existing orders start active when the migration adds the archive flag. [Production Orders list](apps/web/src/features/production-orders/production-orders-page.tsx) · [Archive migration](apps/api/database/migrations/1789957100000_archive_production_orders.ts)

The archived order is read-only. The API blocks order edits and changes to its BOM Implementation, including creation in an empty slot, updates, deletion, and manual restoration. The BOM builder displays the reason. The BOM catalog also hides Delete and Restore for Implementations that belong to the archived order. [Order and slot locks](apps/api/app/modules/bills_of_materials/services/implementation_order_slot.ts) · [BOM lifecycle](apps/api/app/modules/bills_of_materials/services/delete_and_restore_bill_of_materials.ts) · [Catalog actions](apps/web/src/features/bills-of-materials/components/bill-of-materials-actions.tsx)

## Resume work and identify the current BOM

When an Admin selects **Unarchive**, the API locks the archived order. It uses the following rules in order. Only Implementations owned by this Production Order are eligible. [Order service](apps/api/app/modules/production_orders/services/production_orders_service.ts) · [Implementation selection](apps/api/app/modules/bills_of_materials/services/implementation_order_slot.ts)

| BOM state before Unarchive | Result on the active order |
| --- | --- |
| A current Implementation exists | Keep it, even if the order also has deleted Implementations. |
| The slot is free and the order has deleted Implementations | Restore the one with the latest deletion time. If times match, use the highest internal BOM ID. |
| The slot is free and the order has no deleted Implementation | Leave the slot free. |

The order update and BOM recovery commit in one transaction. A detail request reads both records from one database snapshot. A reader can therefore see the archived order before recovery or the active order with its recovered BOM. The detail page uses the API response to show the recovered BOM name and public ID only when recovery occurred. The client updates the order detail and invalidates the order lists and BOM queries. [Response contract](packages/shared-validation/src/production-orders.ts) · [Detail page](apps/web/src/features/production-orders/production-order-detail-page.tsx) · [Query updates](apps/web/src/features/production-orders/api/queries.ts)

## Architecture Views

### UML — Production Order and its Implementations

```mermaid
classDiagram
  class ProductionOrder {
    archived
  }
  ProductionOrder "1" -- "0..*" BOMImplementation : owns
  note for ProductionOrder "At most one current Implementation. Archive retains it."
```

### C4 Level 3 — Web client

```mermaid
flowchart LR
  subgraph Web[React web client]
    List[Production Orders list] -->|Open order| Detail[Production Order detail]
    Detail -->|Consult current BOM| Builder[BOM builder]
    Catalog[BOM catalog] -->|View BOM| Builder
  end
  List -->|List active or archived orders| Orders[Production Orders API]
  Detail -->|Read, archive, or unarchive| Orders
  Catalog -->|Read owner archive state| BOM[BOM API]
  Builder -->|Read BOM and read-only reason| BOM
```

### C4 Level 3 — API

```mermaid
flowchart LR
  subgraph API[AdonisJS API]
    Controller[Production Orders controller] -->|Check role for unarchive and dispatch| Orders[Production Orders service]
    Orders -->|Find current or recover latest deleted| Slot[Implementation order slot]
    Writes[BOM write services] -->|Lock owner before changes| Slot
  end
  Slot --> DB[(PostgreSQL)]
  Orders -->|Read or change archive state| DB
```

### C4 Dynamic — Archive and unarchive

```mermaid
sequenceDiagram
  actor Operator
  actor Admin
  box Frontend
    participant Page as Production Order detail
  end
  box Backend
    participant API as Production Orders controller
    participant Orders as Production Orders service
    participant Slot as Implementation order slot
    participant DB as PostgreSQL
  end
  Operator->>Page: Select Archive
  Page->>API: POST archive
  API->>Orders: Archive active order
  Orders->>DB: Lock order, set archive flag, and commit with current BOM retained
  Orders-->>API: Archived order detail
  API-->>Page: Show archived order
  Admin->>Page: Select Unarchive
  Page->>API: POST unarchive
  API->>Orders: Unarchive after Admin check
  Orders->>DB: Lock archived order and clear archive flag
  Orders->>Slot: Find current Implementation
  opt Slot is free
    Orders->>Slot: Recover latest deleted Implementation if available
    Slot->>DB: Select and lock candidate, then restore it if found
  end
  Orders->>DB: Commit order and BOM changes together
  Orders-->>API: Active order and optional recovered BOM reference
  API-->>Page: Show result and identify any recovered BOM
```

## Focused Coverage

- Authenticated API tests cover archive visibility, read-only access, role checks, retention of the current BOM, and a free slot with zero, one, or several deleted Implementations. One case deletes the oldest-created BOM last. Another sends detail requests during unarchive and checks that each response contains a consistent order and BOM. [Archive lifecycle tests](apps/api/tests/functional/production_orders/archiving.spec.ts)
- Web tests exercise the Operator's Archive action and resulting controls, the Admin's recovery notice, and catalog access to current and deleted Implementations on archived orders. [Production Order route tests](apps/web/src/routes/-production-orders.test.tsx) · [BOM route tests](apps/web/src/routes/-bills-of-materials.test.tsx)

## Focused Verification

| Check run during implementation | Result |
| --- | --- |
| Selected API functional tests | 25 passed |
| Production Order and BOM web route suites | 54 passed |
| Type checks for the API, web client, shared types, and shared validation | All four passed |
| Changed-file lint and `git diff --check` | Passed |
| Local development migration status | Archive migration applied in batch 27 |

The full `pnpm quality` gate remains for the human reviewer and CI.
