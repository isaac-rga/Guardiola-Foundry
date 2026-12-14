# Protect open BOM drafts during automatic refreshes

Status: ready-for-agent

## Problem Statement

An Operator changes the tulle quantity from 4 to 6 meters in a BOM Implementation and switches tabs to check the Production Order’s specifications. Another User changes the lining and saves. When the Operator returns, an automatic refresh can replace the open form and erase the 6 meters before the Operator ever clicks Save. The same risk applies to a BOM Template.

Keeping just the visible fields would leave a second risk. If Save used the newer record’s revision with the original draft, it could overwrite the other User’s lining change without triggering the server’s concurrency check.

## Solution

The beta covers two behaviors. Keep the draft and its original revision together across refreshes. When a newer version arrives or the server rejects a stale Save, tell the Operator and offer a deliberate reload. The Operator can keep editing or choose when to discard unsaved work.

## User Stories

### 01 — Protect open BOM drafts on refresh

1. As an Operator, I want to return to a BOM Template after checking a Material and find my edits intact, so I can continue where I left off.
2. As an Operator, I want the same protection for a Production Order’s BOM Implementation, so I can consult production specifications while editing.
3. As an Operator, I want the version I opened to stay on screen even before my first change, so the construction I am reviewing stays consistent.
4. As an Operator, I want my additions, removals and line order preserved, so quantities, Line Notes and verification stay with the right BOM Lines.
5. As an Operator, I want to keep my selected line and incomplete input during a refresh, so I can finish entering a value.
6. As an Operator, I want Save to detect changes since I opened the BOM, so I cannot silently overwrite someone else’s work.
7. As an Operator, I want a successful Save to show the saved quantities and current BOM Cost Projection, so I can verify the result and continue editing.
8. As an Operator, I want the warning before leaving to apply again after my next edit, so a previous Save cannot authorize discarding later work.

### 02 — Offer deliberate reload for newer BOM versions

9. As an Operator, I want to know when another User saves a newer version, so I can decide when to review it.
10. As an Operator, I want the notice to stay available while I work, so I can finish checking my changes before acting.
11. As an Operator, I want to dismiss the notice and continue editing without repeated reminders about the same version.
12. As an Operator, I want a fresh notice when another revision arrives, so I know the saved construction changed again.
13. As an Operator, I want a stale Save to preserve my draft and bring back the reload option, so I can decide what to copy before reloading.
14. As an Operator, I want to cancel a reload and keep editing, so I can review my work before giving it up.
15. As an Operator, I want a confirmed reload to fetch the latest saved version, so I can start from changes made since the notice appeared.

## Implementation Decisions

### 01 — Draft and revision

- The existing BOM Builder owns the open draft for both BOM kinds. Keep its BOM identity, original `updatedAt`, editable values, baseline for detecting unsaved changes and persisted BOM Line IDs together. Preserve the existing authenticated cache and automatic refresh policy.
- A background response can reveal a newer version. It cannot reset the open form, change the active line, clear validation or advance the draft’s revision, even on a clean form. A failed background read also leaves the open form in place.
- Save uses the original revision and current line order. Retained lines keep their IDs through moves. New and repeated lines have no persisted ID. Removed lines stay omitted. The server’s existing concurrency check protects the newer saved version.
- Only a successful Save or deliberate reload may replace the draft it belongs to. Accept the returned values, revision, line IDs, verification and projections together. Mark the accepted values clean. Subsequent edits use that revision and reactivate the existing unsaved navigation warning.
- Preserve existing conflict recovery in the first ticket. The second ticket adds the notice and confirmation.

### 02 — Notice and reload

| Event | Builder behavior |
| --- | --- |
| A newer revision arrives | Show one persistent toast with **Reload latest version** and an accessible dismiss action. Leave focus in the Builder. |
| The Operator dismisses the toast | Keep editing and Save available. Silence repeats for this revision. A later revision warrants a new notice. |
| The same revision returns, a projection changes or the Operator’s Save appears in the cache | Avoid duplicate or false notices. |
| Save returns a stale conflict (409 with `currentUpdatedAt`) | Keep the draft and base revision. Show one notice explaining the rejected Save and offering reload, including after dismissal or without a prior refresh. Preserve existing handling of deleted records. |
| The Operator requests reload | Ask **Discard unsaved changes?** when there are local edits. Offer **Continue editing** and an explicit discard-and-reload action. A clean form can reload on request. |
| The Operator cancels | Preserve the edits, revision, exit warning and reload option. |
| The Operator confirms | Fetch the current detail. Keep the draft until the request succeeds. Accept the latest saved values and revision together, then clear the notice. |

The newer-version toast has no countdown. Keep ordinary toast timing unchanged. Remove the Builder’s notice when the Operator leaves.

## Testing Decisions

Exercise the authenticated Bills of Materials route with the actual Builder, session cache, dialogs and notifications. Control HTTP responses and assert visible values, actions and outgoing requests. Extend the existing stale Save and canonical Implementation projection cases.

### 01 — Draft and revision

- Open revision A, change tulle from 4 to 6 meters and move a lace line. With the current 30-second freshness setting, advance the clock to 31 seconds and return to the tab. Verify the second GET returns B with a changed lining quantity. The draft still shows 6 meters and the local line order. No automatic Save occurs.
- Save and inspect the PUT for A’s revision and the correct line IDs. Return a stale 409 and verify the draft survives. Cover both BOM kinds, a clean form and a failed background read.
- Accept a successful Save with a newly assigned line ID and updated projection. Edit again and verify the exit warning, new revision and assigned ID on the next Save.

### 02 — Notice and reload

- Dismiss the notice for B, repeat B and then receive C. Verify only C prompts again. Dismiss C and reject Save with a stale 409. Verify one persistent notice returns. Also cover a stale Save without prior refresh and absence of notices for projection-only changes or the Operator’s own Save.
- Choose **Continue editing** and verify the 6 meters remain. Confirm reload later and return a version newer than the notice. Verify the next Save uses its revision and line IDs. A failed reload preserves the draft.

## Out of Scope

- Offline recovery, custom retries, verification of uncertain saves and new flows for deletion or access changes.
- Autosave, persistent drafts, merging versions, server changes or a global cache or notification redesign.

## Further Notes

The beta consists of two tickets. Ticket 01 can start immediately. Ticket 02 depends on 01. ADR 0004 governs the authenticated cache and ADR 0005 governs BOM Implementation ownership.
