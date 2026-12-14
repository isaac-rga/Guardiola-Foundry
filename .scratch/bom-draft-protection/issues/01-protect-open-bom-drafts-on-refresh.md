# 01: Protect open BOM drafts on refresh

**What to build:** Keep an Operator’s work in the Builder when the app refreshes an existing BOM Template or BOM Implementation. Save against the revision the Operator opened so a concurrent edit cannot be overwritten silently.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**PRD user stories:** 1, 2, 3, 4, 5, 6, 7, 8.

**Beta scope:** Use the existing Builder and server contract. Defer offline recovery, retry workflows, verification of uncertain saves and new access or deletion flows. Preserve existing read-only restrictions and navigation safeguards.

- [ ] Keep the open draft, its original `updatedAt` and persisted BOM Line IDs together. A background refresh, including one that fails, leaves the current form, active line, validation and unsaved changes intact. A clean form also stays on the version opened.
- [ ] Save sends the original revision and current values in local line order. Retained lines keep their IDs after reordering, new or repeated lines have no persisted ID, and removed lines stay omitted. A stale 409 leaves the draft intact and the existing reload action usable.
- [ ] A successful Save or deliberate reload may replace only the draft it belongs to. Accept the returned values, line IDs, revision and BOM Cost Projection together. The next edit uses that revision and restores the warning before leaving with unsaved work.
- [ ] In the authenticated Builder route, open A, change tulle from 4 to 6 meters and move a lace line. Return to the tab after 31 seconds with the 30-second freshness setting. Verify a second GET returns B with a different lining quantity. The form still shows 6 meters, no automatic Save occurs and the next PUT carries A with the correct line IDs. A stale 409 keeps the draft intact.
- [ ] Cover both BOM kinds, a clean form, a failed background read and a successful Save followed by another edit. Check visible values, the outgoing revision and the exit warning. Keep the existing cache policy.
