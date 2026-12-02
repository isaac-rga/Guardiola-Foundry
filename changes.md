# Register, browse, and edit Production Orders

Operators can register one Production Order for each sold dress or accessory. They can open the saved order from the list and correct its name or Store Reference. An order can be registered before a BOM Implementation or a catalog association is available. [Completed issue](.scratch/production-orders/issues/01-register-and-browse-production-orders.md) · [Domain glossary](GLOSSARY.md)

## Register a piece and assign its order number

The registration dialog requires a descriptive name. Store Reference is optional text, so `0042` keeps its leading zeroes. The shared schema trims both fields. The API stores an omitted or blank reference as `null`. Names and Store References can repeat. [Order dialog](apps/web/src/features/production-orders/components/production-order-dialog.tsx) · [Shared validation](packages/shared-validation/src/production-orders.ts)

PostgreSQL assigns the integer primary key from a sequence during insert. The API returns this key as the Production Order Number. Two concurrent registrations get distinct numbers, even when their names and Store References match. [Migration](apps/api/database/migrations/1789956800000_create_production_orders_table.ts) · [Order service](apps/api/app/modules/production_orders/services/production_orders_service.ts)

## Browse orders and open the detail

The authenticated menu opens the Production Orders list. The API returns orders by number in descending order. The list uses the same card inset as Materials and Sources. The shared table supplies cell spacing and horizontal scrolling. Names and references can wrap, and row height follows the content. [App menu](apps/web/src/features/app-shell/authenticated-app-shell.tsx) · [Orders page](apps/web/src/features/production-orders/production-orders-page.tsx) · [Data Table Standard](docs/ui/data-tables.md)

The list and detail display at least five digits. For example, order `1` shows as `00001`, and `100042` shows in full. The detail link still uses `/app/production-orders/1`. The detail route removes leading zeroes from a numeric path parameter before it loads the order. [Number format](apps/web/src/features/production-orders/format-production-order-number.ts) · [Detail route](apps/web/src/routes/app.production-orders_.$orderNumber.tsx) · [Detail page](apps/web/src/features/production-orders/production-order-detail-page.tsx)

## Save corrections and refresh the list

The detail page opens the same dialog with the saved name and Store Reference. The API update writes these two fields and keeps the assigned number. All four order endpoints require authentication. Invalid save data returns `422`. A numeric order lookup outside the stored range, or for a missing record, returns `404`. [API routes](apps/api/start/routes.ts) · [Order controller](apps/api/app/modules/production_orders/controllers/production_orders_controller.ts) · [Order service](apps/api/app/modules/production_orders/services/production_orders_service.ts)

After a save, the Web app cancels a pending list read before it requests fresh rows. For an edit, it also cancels a pending detail read before it stores the saved response in the detail cache. This keeps a response that started before the save from hiding the new order or restoring old values on screen. [Order queries](apps/web/src/features/production-orders/api/queries.ts) · [API requests](apps/web/src/features/production-orders/api/endpoints.ts)

## Architecture Views

### C4 Level 3 — Web

```mermaid
flowchart LR
  subgraph Web[Web application]
    List[Production Orders list]
    Detail[Production Order detail]
    Dialog[Register and edit dialog]
    List -->|Open order| Detail
    List -->|Register piece| Dialog
    Detail -->|Edit order metadata| Dialog
  end
  API[Production Orders API]
  List -->|Read orders| API
  Detail -->|Read one order| API
  Dialog -->|Save name and Store Reference| API
```

### C4 Level 3 — API

```mermaid
flowchart LR
  Web[Web application]
  subgraph API[AdonisJS API]
    Auth[Bearer authentication middleware]
    Orders[Production Orders controller]
    Service[Production Orders service]
    Auth -->|Allow authenticated requests| Orders
    Orders -->|Pass validated save fields or order number| Service
  end
  DB[(PostgreSQL production_orders)]
  Web -->|Send order request| Auth
  Service -->|Read or save through Lucid| DB
```

### C4 Dynamic — Register, open, and edit an order

```mermaid
sequenceDiagram
  actor Operator
  box Web application
    participant List as Production Orders list
    participant Dialog as Register and edit dialog
    participant Detail as Production Order detail
  end
  box AdonisJS API
    participant Controller as Production Orders controller
    participant Service as Production Orders service
  end
  participant DB as PostgreSQL
  Operator->>List: Open Production Orders
  Operator->>List: Select Register Production Order
  List->>Dialog: Open registration
  Operator->>Dialog: Submit name and optional Store Reference
  Dialog->>Controller: POST /production-orders
  Controller->>Service: Pass validated fields
  Service->>DB: Insert order and assign number
  DB-->>Service: Saved order
  Service-->>Controller: Order with assigned number
  Controller-->>Dialog: 201 Created
  Dialog-->>List: Save cancels an older list read
  List->>Controller: GET /production-orders with a fresh request
  Controller-->>List: List includes the saved order
  Dialog-->>List: Close after save
  Operator->>List: Open the saved order
  List->>Detail: Navigate with the numeric order number
  Detail->>Controller: GET /production-orders/{number}
  Controller-->>Detail: Saved order
  Operator->>Detail: Select Edit Production Order
  Detail->>Dialog: Open with saved fields
  Operator->>Dialog: Submit corrections
  Dialog->>Controller: PUT /production-orders/{number}
  Controller->>Service: Pass validated fields and order number
  Service->>DB: Update name and Store Reference
  DB-->>Service: Updated order
  Service-->>Controller: Order with the same number
  Controller-->>Dialog: 200 OK
  Dialog-->>Detail: Cancel an older detail read and show saved values
```

## Focused Coverage

- The API tests cover registration without a BOM or catalog association, persistence, concurrent numbering, required name, text Store Reference, editing, authentication, and numeric lookups outside the stored range. [API tests](apps/api/tests/functional/production_orders/registration.spec.ts)
- The Web test registers, opens, and edits an order. It checks leading zeroes in both views, a six-digit number in the list, the numeric link, and stale list and detail reads during a save. [Web test](apps/web/src/routes/-production-orders.test.tsx)

## Focused Verification

- The focused API registration suite passed 6 tests. The migration applied in an isolated PostgreSQL 14 database. The local development database also reported the migration complete.
- `node_modules/.bin/vitest run src/routes/-production-orders.test.tsx` passed after the number format change. Web type checking and lint for the changed presentation files passed.
- `pnpm test` passed 219 API tests and 217 Web tests. The API tests used isolated PostgreSQL 14.
- In the local browser, a demonstration order kept its number after an edit, showed `00001` in the list and detail, and opened through the numeric link. The list margin matched Materials. On a narrow screen, overflow stayed inside the table.

## Scope Boundaries

This issue covers registration and order metadata. BOM Implementation ownership, archival, and cancellation are separate issues. [Production Orders specification](.scratch/production-orders/PRD.md)
