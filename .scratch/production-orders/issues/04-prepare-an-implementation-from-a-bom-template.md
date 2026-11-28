# 04: Prepare an Implementation from a BOM Template

**What to build:** Let an Operator choose a reusable starting point from the Production Order detail and adjust its Material Requirements before saving a new Implementation for that piece.

**Blocked by:** 02 — Move BOM Implementation ownership to Production Orders; 03 — Associate BOM Templates with Product Variants.

**Status:** ready-for-agent

- [ ] **From template** opens a picker for any non-deleted Template, including standalone, Product, and Variant Templates. Results can be found by Template name or associated Product or Variant, and show the association or standalone state.
- [ ] Selecting a Template loads its ordered lines into the builder and pre-fills the editable name from the order. Before the initial save, the Operator can add, omit, or substitute Materials and adjust quantities.
- [ ] Save creates the Implementation and its independently owned lines together, recording the selected Template as immediate BOM Origin. Copied lines use the existing derivation rules, including starting Unverified.
- [ ] Later edits to the Template and Implementation are independent. An occupied order slot or invalid save leaves no partial Implementation and preserves the builder draft.
- [ ] Authenticated API tests cover the edited copy, Origin, independence, and conflict rollback. A focused web test covers picking a Template and adjusting copied lines before saving.
