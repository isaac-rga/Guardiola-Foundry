# 07: Confirm BOM association, catalog copy and lifecycle actions

**What to build:** Confirm Template association, saving an Implementation as a Product or Product Variant, and BOM deletion or restoration from the catalog.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**PRD user stories:** 1, 3–7, 30–32.

- [ ] Associating a BOM Template with a Product or Product Variant shows one toast identifying its destination after the picker closes.
- [ ] Saving a BOM Implementation as a Product or Product Variant shows one toast naming the resulting destination. Keep the existing atomic creation and Template association behavior.
- [ ] Deleting or restoring a BOM Template or BOM Implementation shows one toast naming the affected Bill of Materials, even when the action removes its row from the current view.
- [ ] Keep errors inside the active picker, form or confirmation dialog. Preserve selections, and keep the link to a conflicting Bill of Materials when available. Offer to verify an uncertain write before retrying.
- [ ] Verify association, saving as a Product or Product Variant, deletion, successful restoration and a restore conflict through the authenticated routes. Keep keyboard focus useful after dialogs close or rows disappear.
