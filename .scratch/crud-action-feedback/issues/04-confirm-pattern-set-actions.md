# 04: Confirm Pattern Set saves and lifecycle actions

**What to build:** Confirm successful Pattern Set actions and keep errors visible throughout the edit and retirement workflows.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**PRD user stories:** 1, 3–7, 22–25.

- [ ] Creating or editing a Pattern Set shows one success toast naming it, including saves that change quantity proposals or require confirmation because the Pattern Set is referenced.
- [ ] An edit usage-check failure appears in the active form. A rejected confirmed edit appears inside its confirmation dialog. The edited values remain available.
- [ ] Retirement shows one success toast naming the Pattern Set. A failure to check usage before opening the dialog shows an error toast. A rejected retirement stays visible inside its confirmation dialog.
- [ ] Restoration shows one success toast naming the Pattern Set. A direct restoration failure shows an error toast. If the outcome is uncertain, offer to check the catalog before repeating the action.
- [ ] Verify saves, retirement, restoration, and a confirmed-action rejection through the authenticated Pattern Sets route.
