# 06: Confirm BOM Builder saves and recover uncertain outcomes

**What to build:** Give Operators confirmation for BOM Builder saves and a way to verify an uncertain result while keeping their draft available.

**Blocked by:** 01 — Confirm Source saves and lifecycle actions

**Status:** ready-for-agent

**PRD user stories:** 1–7, 26–29.

- [ ] Creating a BOM Template or BOM Implementation, applying a Template to prepare an Implementation and saving it, or deriving a Template shows one success toast identifying the saved BOM.
- [ ] The confirmation survives the return to the BOM catalog or Production Order, including filtered catalog views. Reuse the confirmation that survives successful navigation delivered by ticket 01.
- [ ] Saving an existing BOM Template or BOM Implementation shows one toast that remains visible when the Builder adopts the saved revision. Subsequent edits use the accepted revision and re-enable the existing unsaved-work safeguard.
- [ ] Keep field validation and recoverable server errors with the draft. The existing newer-version warning and deliberate reload continue to handle stale saves.
- [ ] On an uncertain response to a write, preserve the draft and explain that success could not be confirmed. Offer to check the current catalog or record, as appropriate to the action, before retrying. The check does not repeat the write or replace a dirty draft.
- [ ] Verify creation with a navigation transition, save in place with a Builder remount, uncertain creation, and stale-save recovery in the authenticated BOM and Production Order routes.
