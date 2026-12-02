# Production Orders and Material Requirements

Status: ready-for-agent

## Problem Statement

The production team receives sales orders that may cover a single garment, several identical pieces, or a mix of dresses and accessories. The production specifications in Monday.com describe what to make and what to change, including fabrics, lace, lining, construction, and measurements. The team still needs to translate those instructions into the Materials and quantities required for each individual piece. Some requirements are known before construction. Others, especially for fitted dresses, only become known after the team runs trials.

Foundry currently uses BOM Implementation for a Product Variant. That model puts the concrete requirements on the catalog configuration even when two pieces made from that configuration need different Materials. The team needs to keep reusable construction in the catalog, prepare requirements for one sold piece at a time, and carry useful work back into the catalog when a custom construction becomes reusable.

## Solution

Add a Production Orders module in the authenticated Foundry app. A Production Order represents one sold dress or accessory and can be registered as soon as the piece is known. From the order, the Operator can create a BOM Implementation from scratch or start with a copy of a BOM Template and adjust the lines before saving. The order owns its own Material Requirements, including work in progress with quantities still pending. Monday.com remains the system where the team manages production and consults the specifications.

BOM Templates hold reusable construction. A Template may stand alone or belong directly to a Product or Product Variant. The team can also derive a Template from an Implementation, including using **Save as product or variant** to create a catalog record and its associated Template in one step. A finished Production Order can be archived for reference. A cancelled order and its current Implementation are soft-deleted together and can be restored by an Admin.

## User Stories

1. As an Operator, I want to open a Production Orders list in Foundry, so that I can find the pieces whose requirements I need to prepare.
2. As an Operator, I want to register one Production Order per physical piece, so that a dress and veil from the same sale can have separate requirements.
3. As an Operator, I want two identical pieces to receive distinct consecutive order numbers, so that I can distinguish their records even if their descriptive names match.
4. As an Operator, I want to give an order a descriptive name, so that I can recognize the piece from its detail and the order list.
5. As an Operator, I want to record the Store Reference as text, so that I can enter either the bride's name or the retailer's order number, including leading zeroes.
6. As an Operator, I want a Store Reference to be optional and reusable across orders, so that I can register a piece while the reference is pending or enter several pieces from the same sale.
7. As an Operator, I want to correct the descriptive name or Store Reference, so that I can amend an order while keeping its original Production Order Number.
8. As an Operator, I want to register a custom piece before identifying any catalog configuration or preparing its BOM, so that I can capture the sale while the construction is being worked out.
9. As an Operator, I want to see whether an order has a current BOM Implementation from its detail, so that I can create it when missing or open it when present.
10. As an Operator, I want to start a BOM Implementation from scratch, so that I can document a one-off piece whose requirements have no useful starting Template.
11. As an Operator, I want to choose a BOM Template for an order, so that I can start from a reusable construction when one is applicable.
12. As an Operator, I want to find Templates by name or by their associated Product or Product Variant, so that I can distinguish a general Template from a Variant-specific or standalone one.
13. As an Operator, I want to adjust copied lines before saving the Implementation, so that I can add, omit, or replace a Material and set the quantities for the sold piece.
14. As an Operator, I want the Implementation to retain the Template as its BOM Origin, so that I can see which construction was used as a starting point.
15. As an Operator, I want each Implementation to own its lines, so that a change to one piece or to the Template leaves the other piece's requirements intact.
16. As an Operator, I want the web app to suggest the Implementation name using the order number and descriptive name, so that I can save it without entering the same description twice.
17. As an Operator, I want to edit the suggested name before saving, so that I can describe the construction more precisely when needed.
18. As an Operator, I want the saved Implementation name to survive a rename of the order, so that I can retain the wording chosen for the BOM.
19. As an Operator, I want to save a line whose Material or quantity is still being decided, so that I can resume work on a fitted dress after construction trials.
20. As an Operator, I want completeness and verification to work per BOM Line, so that I can tell which requirements are defined and which lines someone has reviewed.
21. As an Operator, I want to define a Material Requirement independently of stock availability, so that the BOM records what the piece needs.
22. As an Operator, I want to remove an Implementation prepared from the wrong starting point and create another, so that the order has one current BOM with the correct requirements.
23. As an Admin, I want to restore a previously removed Implementation into an active order whose BOM slot is free, so that I can recover it if needed.
24. As an Operator, I want to keep a standalone Template, so that I can develop a reusable construction before deciding where it belongs in the catalog.
25. As an Operator, I want a Product to have its own Template, so that I can keep construction shared across its variants in one place.
26. As an Operator, I want a Product Variant to have its own Template, so that I can keep construction specific to that configuration.
27. As an Operator, I want to register a Product or Variant while its BOM is pending, so that the catalog can reflect a design whose Material Requirements still depend on trials.
28. As an Operator, I want to derive a named Template from an Implementation, so that I can refine a construction originally developed for a single piece and reuse it later.
29. As an Operator, I want **Save as product or variant** to create a new Product and associate the Template with it in one operation, so that a custom design can enter the catalog without a separate linking step.
30. As an Operator, I want **Save as product or variant** to create a Variant of an existing Product and associate the Template with that Variant, so that a reusable configuration can enter the correct Product's catalog.
31. As an Operator, I want to use that action with an incomplete Implementation, so that I can carry forward the requirements already known and fill in the rest later.
32. As an Operator, I want archiving to remove a completed order from the active list while keeping its BOM available for reference, so that finished production remains consultable.
33. As an Operator, I want cancelling an order to soft-delete both the order and its current Implementation, so that cancelled work leaves the active lists together.
34. As an Admin, I want restoring a cancelled order to restore the exact BOM removed with it, so that reactivated work keeps the same order number and requirements.
35. As an Admin, I want to unarchive an order that was marked complete too soon, so that work can continue on the same record.
36. As an Admin, I want unarchiving to keep an existing current Implementation, so that a previous version cannot replace the current requirements.
37. As an Admin, I want unarchiving an order with only deleted Implementations to recover the most recently deleted one automatically, so that the order returns with its latest recoverable BOM.
38. As an Admin, I want an explicit notice when unarchiving recovers a BOM, so that I know which Implementation became current.
39. As an Admin, I want to unarchive an order with no recoverable BOM, so that work can resume even if requirements have yet to be defined.
40. As an Operator, I want a Template to keep its BOM Origin when its source Implementation is soft-deleted, so that the catalog retains its provenance after the originating order is cancelled or its BOM is replaced.
41. As an Operator, I want to associate a standalone Template with an existing Product or Variant that has a free slot, so that a configuration developed before its catalog destination was known can be used there.

## Implementation Decisions

### Production Orders

- Introduce an authenticated Production Orders list and detail flow. The active list includes active orders. Archived orders are available for consultation, including their current BOM. Deleted records follow the existing Admin recovery convention.
- Persist a stable, unique, generated numeric Production Order Number, a required descriptive name, and an optional text Store Reference. Names and Store References can repeat. Only the descriptive name and Store Reference are editable after creation.
- Persist one order per sold piece. It can exist with zero or one current BOM Implementation. Association to the order is part of Implementation creation and stays fixed for the life of that BOM.
- The Operator consults the production specification in Monday.com and records the resulting Material Requirements in Foundry. The association to a sold catalog item belongs to the OMS. A Template's catalog association can help find a Template, while BOM Origin records where the operator actually started.

### Bills of Materials

- Keep `Template` and `Implementation` as the two BOM kinds. A Template stands alone or has one direct association to a Product or Product Variant. A standalone Template can be associated with an existing Product or Variant that has a free slot. Each Product and each Product Variant has at most one non-deleted Template. A Product and one of its Variants may each have their own Template at the same time.
- Move Implementation ownership from Product Variant to Production Order. Update existing BOM creation, details, catalog, and lifecycle behavior to use the new owners. Retain BOM identity and the existing independent, one-time copy behavior.
- The primary Implementation creation entry point is the Production Order detail. Offer **From template** and **From scratch**. The Template picker supports any non-deleted Template, searches by name or associated Product or Variant, and shows the association or standalone state. Load copied lines into the form for review and adjustment before the initial save.
- Pre-fill the editable Implementation name as `order number / descriptive name`. Store the name selected at creation as the BOM's own name. The previous uniqueness rule for Product-scoped Implementation typifications retires with Variant ownership.
- Reuse the existing BOM builder and its per-line completeness and verification rules. A completed Material Requirement identifies a Material and quantity. A saved BOM may contain empty or incomplete lines while requirements are being prepared. Copying produces independent lines with the existing derivation behavior, including fresh verification for copied lines.
- Keep derivation in both directions. Template-to-Implementation preserves the Template as immediate BOM Origin. Implementation-to-Template preserves the Implementation as immediate BOM Origin. Changes to either record do not propagate through the origin relationship.
- Provide **Save as product or variant** on the Implementation. **Product** creates the Product with its existing initial `Base` Variant and associates the derived Template directly to the Product. **Variant** selects an existing eligible Product, creates the new Variant, and associates the derived Template directly to that Variant. Use the existing catalog creation rules. Save the catalog record, initial Variant where applicable, Template, association, and copied lines atomically. An Implementation with incomplete requirements can be used. Ordinary Product and Variant creation continues to allow catalog registration before a Template exists.
- Enforce BOM ownership and the one-current-BOM rules on the server, including concurrent creates, associations, and restorations. The rollout assumption agreed during discovery is that there are no existing BOM Implementations requiring conversion. The data model still needs the structural change in ownership.

### Lifecycle

- On an active order, **Archive** means production has finished and **Delete** means the sale was cancelled. There is no separate reason field. An archived order and its BOM are available for reference until unarchived.
- An active order's current Implementation can be soft-deleted independently to free the slot. Preserve its ID, lines, and BOM Origin relationships. The Admin can restore a deleted Implementation when its order is active and the slot is free.
- Deleting an order soft-deletes the order and its current Implementation in one operation. Restoring the order is an Admin action. Restore the Implementation deleted by that cancellation, if any, together with the order. Earlier deleted Implementations remain in history. An order deleted while it had no current BOM can be restored with no current BOM.
- Unarchiving is an Admin action in every case. Keep the current Implementation if one exists. If the slot is free, recover the most recently soft-deleted Implementation automatically when one exists, and identify it in the success notice. An order with no eligible Implementation is unarchived by itself. Recovering a BOM and unarchiving the order take effect together.

## Testing Decisions

- Test observable behavior through authenticated API requests and responses, including authorization, persisted state observable through later reads, and the results of rejected operations. Use focused route or component tests for web behavior that the API cannot express.
- For Production Orders, exercise registration without a BOM, repeat descriptive names and Store References, preservation of leading zeroes and the Production Order Number, editing, active and archived visibility, and role restrictions.
- For BOMs, exercise both creation paths, an incomplete save, edited copied lines, origin and copy independence, ownership and slot enforcement, and restore conflicts. Cover parallel creation or restoration attempts at the API seam so at most one BOM becomes current. Use the BOM catalog relationship, whole-BOM update, and lifecycle suites as prior art.
- For cancellation and archiving, cover cancellation with and without a current BOM, restoration of only the BOM removed by that cancellation, archival for consultation, and unarchiving with an existing BOM, one or several deleted BOMs, or no recoverable BOM. Assert that the latest deletion wins when recovery is needed and that a non-Admin cannot unarchive.
- For **Save as product or variant**, exercise both destinations, the initial `Base` Variant rule, copying incomplete requirements, preserving Origin, and rollback if the combined operation fails. Use existing Product creation and Product Variant functional tests as prior art.
- In the web app, cover the entry point from the order detail, choosing and adjusting a starting Template, the editable pre-filled name, and the notice after automatic BOM recovery. Use the existing Product routes and BOM dialog tests as prior art for focused presentation and interaction tests.

## Out of Scope

- Monday.com references, synchronization, import, or storage of production PDFs in Foundry.
- Sales-order or OMS features, including a direct association from the Production Order to a sold Product or Product Variant.
- Scheduling, production status tracking, and production specification fields such as fit measurements, delivery dates, or alterations unrelated to Material Requirements.
- Inventory availability checks, Material Assignment, reservation, picking, and tracking actual consumption.
- Reclassifying old BOM Implementation records, based on the agreed rollout assumption that there are none.

## Further Notes

- The glossary defines Production Order, Production Order Number, Store Reference, Material Requirement, and Material Assignment. The ownership decision is recorded in [ADR 0005](../../docs/adr/0005-own-bom-implementations-by-production-order.md). The initial `Base` Variant rule remains governed by [ADR 0003](../../docs/adr/0003-require-product-variants-and-separate-availability-actions.md).
- Discovery reviewed 90 sales orders in 19 Retailer boards, 14 local orders, and two production specification PDFs. The sample included orders for several pieces and accessory-only orders. The two specifications described construction choices and changes without a consumption breakdown by Material. [Retailers](https://guardiola-bridal-team.monday.com/workspaces/2421226) · [Órdenes MTY](https://guardiola-bridal-team.monday.com/boards/3985440986) · [Vestidos](https://guardiola-bridal-team.monday.com/boards/3321584727)
