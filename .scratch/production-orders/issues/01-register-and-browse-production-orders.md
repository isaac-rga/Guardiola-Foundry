# 01: Register and browse Production Orders

**What to build:** Let an Operator register, find, and edit one Production Order per sold dress or accessory in the authenticated app. The order can be saved before its material requirements are known.

**Blocked by:** None (can start immediately).

**Status:** done

- [x] The Operator can open the Production Orders list, register a piece, and return to its detail from the list.
- [x] A new order has a required descriptive name and a unique, generated numeric Production Order Number. Two identical pieces can have the same name and distinct numbers, including when registered concurrently.
- [x] Store Reference is optional text and can repeat across orders. A reference such as `0042` retains its leading zeroes.
- [x] The Operator can edit the name and Store Reference. The Production Order Number stays fixed, and creation requires neither a catalog association nor a BOM.
- [x] Authenticated API tests cover registration, persistence, validation, and editing. A focused web test covers registration and opening the saved order.

## Completed follow-up changes

- [x] Display Production Order Numbers with leading zeroes to a minimum of five digits in the list and detail. For example, show order `1` as `00001`. Display longer numbers in full. Keep stored values, links, and the API unchanged.
- [x] Use the same card inset for the Production Orders table as in Materials and Sources. Keep the shared header and cell spacing, let row height follow content, and preserve text wrapping on narrow screens.
