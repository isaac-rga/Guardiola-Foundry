# 05: Derive a standalone Template from an Implementation

**What to build:** Let an Operator save reusable construction from a piece-specific BOM Implementation as its own named, standalone Template for future orders.

**Blocked by:** 02 — Move BOM Implementation ownership to Production Orders.

**Status:** ready-for-agent

- [ ] From a current Implementation, the Operator can choose to derive a standalone Template and give the Template its own name.
- [ ] The Template gets its own identity and independently owned lines, with the source Implementation as immediate BOM Origin. Pending requirements can be copied and existing derivation rules apply to verification.
- [ ] Editing the Template leaves the Implementation intact, and editing the Implementation leaves the Template intact.
- [ ] The Template retains its BOM Origin when the source Implementation is later soft-deleted.
- [ ] Authenticated API tests cover derivation, incomplete lines, independence, and retained Origin. A focused web test covers opening and saving the derivation flow from an Implementation.
