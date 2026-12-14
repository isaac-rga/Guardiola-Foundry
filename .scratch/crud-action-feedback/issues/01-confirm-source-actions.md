# 01: Confirm Source saves and lifecycle actions

**What to build:** Give Operators a clear result when they create, edit, retire or restore a Source, including when the successful action opens another screen.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**PRD user stories:** 1–7, 18–21.

- [ ] Creating a Source shows one success toast naming the saved Source. The toast stays visible on the Source detail after navigation, even when Vendor Shades were saved in the same request.
- [ ] Editing a Source shows one success toast and keeps the saved values visible. Field errors stay beside the affected fields and a failed request preserves the draft.
- [ ] Retiring a Source shows one toast when the Operator returns to the catalog. When the detail stays open, Source Status confirms the change. A retirement conflict stays in the dialog and identifies Materials that need replacement Preferred Sources.
- [ ] Restoring a Source updates Source Status on detail. A failed direct restore shows an error toast with the reason or available recovery. If the outcome is uncertain, offer to check the current state before retrying.
- [ ] Reuse the existing toast presentation. Make confirmation across a successful route transition reusable by other authenticated workflows, with no duplicate notice at the destination.
- [ ] Verify creation, editing, operator retirement, a retirement conflict and a failed restoration through the authenticated Source routes.
