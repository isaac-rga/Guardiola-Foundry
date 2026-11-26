# Search and filter the Materials catalog

Admins and Operators can find active Materials by name, Material ID, Material Color, and Material Use. The API returns one row per matching Material, in name order. The Bill of Materials (BOM) Material picker continues to use its own search.

## Search and filter the active catalog

The Materials page uses the shared `TableFilters` toolbar that Sources uses. The search input stays visible. The Filter menu accepts one Material Color and one Material Use. Remove a chip to clear one criterion or use `Clear all` to clear the search and all criteria. If the API returns no matches, the page prompts the user to clear search or filters. [Materials page](apps/web/src/features/materials/materials-page.tsx) · [Table filter standard](docs/ui/table-filters.md)

`GET /materials` accepts the optional parameters `search`, `materialColor`, and `materialUse`. The API validates the parameters and returns `422` for invalid filter values. The service finds the search text as a contiguous substring of the Material Name or Material ID. The comparison ignores case and ignores accents in names. For example, `sïlk crepe` finds `Ivory Silk Crepe`, and `ivory crepe` does not match it. A Material must satisfy each criterion that the user sets. The existing query excludes soft-deleted Materials and keeps the Preferred Source summary in each row. [Query schema](packages/shared-validation/src/materials.ts) · [Controller](apps/api/app/modules/materials/controllers/materials_controller.ts) · [List service](apps/api/app/modules/materials/materials_service.ts)

## Keep the applied view in the URL

The route validates the search, filters, and selected Material ID. It removes invalid and unsupported parameters from the URL. Search input updates as the user types. After a 250 ms pause, the page replaces the current history entry with the applied search. Filter changes create history entries. Back and Forward restore the applied state and discard pending search text. Opening or closing the relationship dialog changes only `materialId`. [Materials route](apps/web/src/routes/app.materials.tsx) · [Materials page](apps/web/src/features/materials/materials-page.tsx)

The list query uses the applied criteria as part of its cache key. During a refresh, the table keeps its previous rows and announces `Updating Materials`. The API request contains the search and filter parameters. [List query](apps/web/src/features/materials/api/queries.ts) · [API client](apps/web/src/features/materials/api/endpoints.ts)

## Architecture Views

### C4 Level 3 — Web

```mermaid
flowchart LR
  subgraph Web[Web application]
    Toolbar["TableFilters<br/>Search, criteria, and active chips"]
    Page["MaterialsPage<br/>URL state and catalog results"]
    Dialog["MaterialRelationshipDialog<br/>Selected Material and Sources"]
    Toolbar -->|Search and filter changes| Page
    Page -->|Selected Material ID| Dialog
    Dialog -->|Close| Page
  end
  API[Materials API]
  Page -->|Request matching rows| API
```

### C4 Level 3 — API

```mermaid
flowchart LR
  subgraph API[Materials API]
    Controller["Materials controller<br/>Validate list parameters"]
    Service["Materials service<br/>Search and filter active Materials"]
    Controller -->|Validated criteria| Service
  end
  Database[(PostgreSQL)]
  Service -->|Query matching Materials and Source links| Database
```

### C4 Dynamic — Filter the catalog and open a Material

```mermaid
sequenceDiagram
  actor User
  box Web application
    participant Filters as TableFilters
    participant Page as MaterialsPage
    participant Dialog as MaterialRelationshipDialog
  end
  box Materials API
    participant Controller as Materials controller
    participant Service as Materials service
  end
  participant DB as PostgreSQL
  User->>Filters: Enter search text or select a criterion
  Filters->>Page: Update the draft or applied criterion
  Page->>Page: Update the URL and retain rows during refresh
  Page->>Controller: GET /materials with applied criteria
  Controller->>Service: Pass validated criteria
  Service->>DB: Query active Materials and Source links
  DB-->>Service: Matching rows in name order
  Service-->>Controller: Material summaries
  Controller-->>Page: Filtered Material list
  User->>Page: Open a matching Material
  Page->>Dialog: Set materialId and keep the applied criteria
  User->>Dialog: Close the detail
  Dialog->>Page: Clear materialId and keep the applied criteria
```

## Focused Coverage

- The list endpoint matches accented names and partial IDs, combines color and use, and treats `%` as literal text. It excludes a match based only on a Vendor name or on words that are not contiguous. The existing list suite also checks access and soft-deleted Materials. [API tests](apps/api/tests/functional/materials/list_materials.spec.ts)
- The route sends search, color, and use to the API. It retains a space when the user pauses between words, restores the applied state on Back and Forward, and keeps filters when the detail opens and closes. The tests also check `Clear all` and a direct link with an unquoted numeric Material ID fragment. [Web tests](apps/web/src/routes/-materials.test.tsx)

## Focused Verification

- `node ace test functional --files=list_materials --reporter=dot` in `apps/api` passed 13 tests.
- `vitest run src/routes/-materials.test.tsx src/features/materials/api/queries.test.tsx` in `apps/web` passed 20 tests.
- The complete API and web suites passed 213 tests each. API and web type checks and lint for the changed files passed.
- The local browser found `Ivory Silk Crepe` for `sïlk crepe`. Both filter chips remained visible after opening and closing the Material detail.

## Scope Boundaries

- Material Unit stays fixed to Meter. The catalog supports the two Material criteria above. The separate BOM Material picker keeps its existing search and ranking.
- TanStack Router can change unquoted numeric notation in a hand-written URL before validation. For example, `?search=1e3` can become `1000`. Links generated by the toolbar preserve the entered text.
