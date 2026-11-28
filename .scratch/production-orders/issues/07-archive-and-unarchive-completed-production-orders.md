# 07: Archive and unarchive completed Production Orders

**What to build:** Let the Operator archive a completed piece for reference and let an Admin unarchive it when work needs to resume. Foundry automatically recovers the latest deleted BOM when the order's slot is free.

**Blocked by:** 02 — Move BOM Implementation ownership to Production Orders.

**Status:** ready-for-agent

- [ ] **Archive** moves a completed order out of the active list and keeps the order and its current BOM available for consultation. The action requires no separate archive reason.
- [ ] Only an Admin can unarchive any order. Unarchiving returns the same order and number to active use and keeps its current Implementation when one exists.
- [ ] If the order has no current Implementation and has a previously soft-deleted one, unarchiving automatically recovers the most recently soft-deleted Implementation. The order and BOM become active together, and the web app identifies the recovered BOM in a notice.
- [ ] An archived order with no recoverable BOM returns to active use with its BOM slot free.
- [ ] Authenticated API tests cover permissions, archived visibility, retention of a current BOM, selection among multiple deleted BOMs, and absence of a recoverable BOM. A focused web test covers the recovery notice.
