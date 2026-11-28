# 02: Move BOM Implementation ownership to Production Orders

**What to build:** Let an Operator create a BOM Implementation from scratch from the Production Order detail, reopen it to finish pending Material Requirements, and replace it if necessary. A BOM Implementation now belongs to a Production Order. The Product Variant workflow and Product-scoped Implementation typification rule are retired as part of this change.

**Blocked by:** 01 — Register and browse Production Orders.

**Status:** ready-for-agent

- [ ] A saved Implementation belongs permanently to one Production Order. Active orders can have zero or one current Implementation. Conflicting creates and restores leave at most one current Implementation, including when requests overlap.
- [ ] The order detail offers creation from scratch when its slot is free and shows the current BOM when occupied. The editable name starts as `order number · descriptive name`. Renaming the order preserves the saved Implementation name.
- [ ] The existing BOM builder can save and edit incomplete lines for the order, retains per-line completeness and verification behavior, and defines requirements independently of Inventory.
- [ ] The Operator can soft-delete a current Implementation and create a replacement. The Admin can restore an earlier Implementation into an active order with a free slot. BOM identity, lines, and origin relationships survive soft deletion.
- [ ] BOM creation, detail, catalog, and lifecycle behavior represent order ownership. Legacy Product Variant destinations and Product-scoped Implementation name uniqueness no longer apply. Existing standalone and Product Template behavior is preserved.
- [ ] The structural ownership change follows the agreed rollout assumption that no existing Implementation records need reclassification.
- [ ] Authenticated API tests cover ownership, incomplete saves, name behavior, replacement, restore conflicts, and concurrency. A focused web test covers the order detail entry point and editable name suggestion.
