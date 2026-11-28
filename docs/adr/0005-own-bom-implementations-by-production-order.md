---
status: accepted
---

# Give each Production Order its own BOM Implementation

Production specifications can change the materials needed for an individual sold piece, and some quantities only become known after construction trials. Foundry uses BOM Templates for reusable construction and a Production Order's own BOM Implementation for that piece's Material Requirements. Monday.com remains the production management system, and Foundry defines requirements independently of Inventory.

## Consequences

- A BOM Template may stand alone or have one direct association to a Product or Product Variant. Each Product and Product Variant may have at most one non-deleted Template. Catalog records can be created while their material requirements are still being worked out.
- A Production Order represents one sold garment or accessory. It has a generated sequential number, a descriptive name, and an optional Store Reference. It can be registered before preparing its BOM and may have at most one non-deleted Implementation. The operator consults production specifications in Monday.com. Product and Variant associations belong to the Templates, while identifying the catalog piece sold belongs to the OMS.
- Archive a Production Order when production is complete. Unarchiving is an Admin action. When unarchiving an order with no current Implementation, automatically restore its most recently soft-deleted Implementation, if any, and notify the user. An order with a current Implementation retains it when unarchived.
- If the sale is cancelled, soft-delete the order and its current BOM Implementation together. An Admin can restore the order and the Implementation deleted with it, preserving the order number and BOM Origin relationships.
- The operator prepares an Implementation from the order, either from scratch or by choosing any current Template and adjusting the copied lines before saving. The web app suggests a name from the order number and descriptive name, and the operator can edit it. The Implementation can be saved with incomplete lines. A BOM Origin records which Template was copied, and the two BOMs evolve independently. An active order's Implementation may be soft-deleted and restored while the order has no other non-deleted Implementation.
- A reusable configuration can be copied from an Implementation to a Template. **Save as product or variant** creates a new Product or a new Variant of an existing Product and associates the copied Template in a single operation. The Template is associated directly with the new catalog record, and incomplete lines may carry over. The initial `Base` Variant is still created for a new Product. [ADR 0003](0003-require-product-variants-and-separate-availability-actions.md)

This decision supersedes the earlier rule that a BOM Implementation belongs to a Product Variant.
