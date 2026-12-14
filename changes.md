# Keep open BOM drafts intact during automatic refreshes

An Operator can leave the tab and return to the same BOM Template or BOM Implementation in the Builder. If another User saves a change, the Operator can keep editing or reload the latest version. The draft exists only while the Builder stays open. [Beta scope](.scratch/bom-draft-protection/PRD.md)

## Keep the draft and its revision together

Suppose an Operator changes tulle from 4 to 6 meters in revision A. Another User changes the lining and saves revision B. When the tab regains focus, the cache can receive B. The Builder still shows 6 meters and sends A’s `updatedAt` on Save. This lets the [API](apps/api/app/modules/bills_of_materials/services/update_bill_of_materials.ts) detect the conflict and protect the lining change.

The [open draft](apps/web/src/features/bills-of-materials/builder/existing-bom-builder.tsx) keeps the version that the Operator opened, even before the first edit. A refresh can update the read-only and deletion status. It leaves the selected BOM Line, incomplete input and validation messages in place.

[Save](apps/web/src/features/bills-of-materials/builder/use-bom-builder-persistence.ts) sends BOM Lines in the order on screen. A moved line keeps its ID. A new or duplicate line sends a null ID. Removed lines stay out of the request. Replacing a line with an identical copy counts as an edit because its ID changes.

## Choose when to reload

The [revision notice](apps/web/src/features/bills-of-materials/builder/use-bom-revision-notice.ts) stays visible without moving focus. Dismiss it to silence reminders for that revision. A later revision triggers a new notice. A [409 response with a valid currentUpdatedAt](apps/web/src/features/bills-of-materials/api/endpoints.ts) also restores the notice and explains why Save failed. Deleted records follow a separate path.

Select **Reload latest version** to request the current BOM. If the draft has edits, the [Builder](apps/web/src/features/bills-of-materials/builder/bom-builder-page.tsx) asks **Discard unsaved changes?**

- **Continue editing** keeps the draft, the exit warning and the reload option.
- **Discard and reload** fetches the BOM again. The saved version can have changed since the notice appeared. If the request fails, the Builder shows an error and keeps the draft.

A successful Save or reload replaces the values, revision, BOM Line IDs, verification and BOM Cost Projection together. The response must belong to the same BOM and open draft. The next edit activates the exit warning again.

## Architecture Views

### C4 Level 3 — Web client

```mermaid
flowchart TD
  subgraph Web["Web client (React)"]
    Existing["ExistingBomBuilder"] -->|Latest BOM detail| Draft["OpenBomDraft"]
    Draft -->|Accepted detail and latest revision| Page["BomBuilderPage"]
    Page -->|Saved detail or reload request| Draft
    Page -->|New revision or rejected Save| Notice["Revision notice"]
    Notice -->|Reload with unsaved edits| Dialog["Discard dialog"]
    Dialog -->|Continue or confirm| Page
  end
```

### C4 Dynamic — Recover from a stale Save

```mermaid
sequenceDiagram
  box Frontend
    participant D as OpenBomDraft
    participant B as BomBuilderPage
  end
  box Backend
    participant API as BOM API
    participant U as BOM update service
    participant DB as PostgreSQL
  end
  D->>B: Keep draft A and report revision B
  B->>API: Save local edits with revision A
  API->>U: Check revision A
  U->>DB: Lock and read the BOM
  DB-->>U: Revision B
  U-->>API: Stale revision
  API-->>B: 409 with currentUpdatedAt for B
  B->>B: Keep edits and show reload action
  opt Operator confirms discard
    B->>D: Request latest version
    D->>API: Fetch current BOM
    alt Read succeeds
      API-->>D: Revision C with current BOM Lines
      D->>B: Open C as a clean draft
    else Read fails
      API-->>D: Read error
      D-->>B: Keep A and report failure
    end
  end
```

## Focused Coverage

The [route tests](apps/web/src/routes/-bills-of-materials.test.tsx) control HTTP responses and inspect Save requests.

- [Issue 01](.scratch/bom-draft-protection/issues/01-protect-open-bom-drafts-on-refresh.md) covers focus, validation, a failed refresh and reordered line IDs. The Implementation case checks the saved projection, the exit warning after another edit and the new line ID on the next Save.
- [Issue 02](.scratch/bom-draft-protection/issues/02-offer-deliberate-reload-for-newer-bom-versions.md) covers dismissal, repeated and later revisions, a conflict without a prior refresh, cancellation and failed reload. After a confirmed reload, the next Save uses the revision and IDs from the new response.

## Focused Verification

- From `apps/web`, `node_modules/.bin/vitest run src/routes/-bills-of-materials.test.tsx` — all 52 tests passed. The session expiry test logged a route warning for `/sign-in`.
- `git diff --check -- changes.md` — passed.

## Scope Boundaries

The beta keeps the existing cache policy and server concurrency check. It does not add autosave, offline recovery or a way to merge revisions.
