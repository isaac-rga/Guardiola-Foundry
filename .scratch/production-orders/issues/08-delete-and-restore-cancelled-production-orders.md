# 08: Delete and restore cancelled Production Orders

**What to build:** Let an Operator remove a cancelled piece from active work together with its current BOM, and let an Admin recover the same order if the sale is reactivated.

**Blocked by:** 02 — Move BOM Implementation ownership to Production Orders.

**Status:** ready-for-agent

- [ ] **Delete** soft-deletes the order and its current Implementation in one operation. Both leave active listings and the order number, lines, and BOM lineage are retained. The action requires no separate cancellation reason.
- [ ] An Admin can restore the order with its original identifier and data. If a BOM was soft-deleted by that cancellation, the same Implementation is restored with it atomically.
- [ ] Implementations removed before cancellation stay deleted. Restoring an order that had no current Implementation at cancellation restores only the order.
- [ ] BOM Templates derived from the cancelled order's Implementation retain their Origin relationship through deletion and restoration.
- [ ] Authenticated API tests cover both cancellation paths, exact BOM recovery, permissions, and atomicity. A focused web test covers the delete and Admin restore actions.
