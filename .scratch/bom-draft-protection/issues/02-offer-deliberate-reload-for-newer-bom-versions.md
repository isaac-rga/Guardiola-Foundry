# 02: Offer deliberate reload for newer BOM versions

**What to build:** Give Operators editing an existing BOM Template or BOM Implementation a choice when a newer saved version appears. They can keep editing or explicitly reload after reviewing their work.

**Blocked by:** 01 — Protect open BOM drafts on refresh

**Status:** ready-for-agent

**PRD user stories:** 9, 10, 11, 12, 13, 14, 15.

**Beta scope:** Use the existing Builder and server contract. Defer offline recovery, retry workflows, verification of uncertain saves and new access or deletion flows. Preserve existing read-only restrictions and navigation safeguards.

- [ ] A newer BOM revision shows one persistent, dismissible toast with **Reload latest version**. Keep keyboard focus in the Builder. A repeated revision, a projection-only change or the current Save’s own response produces no duplicate or false notice. Keep ordinary toast timing unchanged.
- [ ] Dismissal keeps editing and Save available with the original revision. Suppress repeats for that revision. A later revision or a stale Save conflict (409 with `currentUpdatedAt`) shows the notice again. A stale Save also explains the rejection and offers reload if no refresh preceded it. Keep the existing deleted-record handling separate.
- [ ] When there are unsaved changes, **Reload latest version** asks **Discard unsaved changes?**. **Continue editing** keeps the draft and the recovery action. A clean form can reload on request without confirmation.
- [ ] Fetch the latest detail on confirmed reload. Keep the draft until the request succeeds. Success adopts the returned revision and lines and clears the notice. A failed reload keeps the edits. Leaving the Builder clears its notice.
- [ ] In the authenticated Builder route, edit tulle to 6 meters on A, dismiss the notice for B, receive B again, then C. Dismiss C and trigger a stale 409 on Save. Verify a single actionable notice. **Continue editing** keeps 6 meters. Confirming a later reload accepts the latest saved quantity and uses the returned revision and line IDs on the next Save.
- [ ] Check the stale Save path without a prior refresh, a failed reload that preserves edits and the absence of a warning after the Operator’s own successful Save.
