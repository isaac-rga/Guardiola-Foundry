# 06: Save an Implementation as a Product or Variant

**What to build:** Let an Operator take a reusable construction from a Production Order into the catalog in one step with **Save as product or variant**. The action creates the chosen catalog record and its associated Template together.

**Blocked by:** 03 — Associate BOM Templates with Product Variants; 05 — Derive a standalone Template from an Implementation.

**Status:** ready-for-agent

- [ ] From an Implementation, **Product** creates a Product and its usual initial `Base` Variant. The derived Template belongs directly to the Product.
- [ ] **Variant** lets the Operator select an eligible existing Product and name a new Variant. The derived Template belongs directly to that new Variant.
- [ ] The derived Template has its own name and records the source Implementation as BOM Origin. Incomplete lines can be carried over and the new Template can evolve independently.
- [ ] Existing Product and Variant creation rules apply. A failure leaves no partial Product, Variant, Template, or association from the action.
- [ ] Authenticated API tests cover both destinations, `Base` creation, incomplete requirements, lineage, and rollback. A focused web test covers the two choices and confirms the resulting catalog association.
