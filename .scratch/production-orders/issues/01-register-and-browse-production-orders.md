# 01: Register and browse Production Orders

**What to build:** Let an Operator register, find, and edit one Production Order per sold dress or accessory in the authenticated app. The order can be saved before its material requirements are known.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The Operator can open the Production Orders list, register a piece, and return to its detail from the list.
- [ ] A new order has a required descriptive name and a unique, generated numeric Production Order Number. Two identical pieces can have the same name and distinct numbers, including when registered concurrently.
- [ ] Store Reference is optional text and can repeat across orders. A reference such as `0042` retains its leading zeroes.
- [ ] The Operator can edit the name and Store Reference. The Production Order Number stays fixed, and creation requires neither a catalog association nor a BOM.
- [ ] Authenticated API tests cover registration, persistence, validation, and editing. A focused web test covers registration and opening the saved order.
