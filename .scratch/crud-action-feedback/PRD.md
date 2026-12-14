# Feedback for catalog and production actions

Status: ready-for-agent

## Problem Statement

An Operator registers a Production Order, the dialog closes, and the new order is hidden by the current list view. The Operator has no visible confirmation that the order was registered. Other flows confirm saves within the page, and some failures appear behind the dialog that needs the Operator's attention. When a response is lost, repeating a create can be risky because the original request may already have succeeded.

## Solution

Confirm each explicit save with one toast naming the result. Use the same feedback for other actions when the outcome is easy to miss, and let clear on-screen state confirm actions whose effects remain visible. Show failures where the User can act on them. If the outcome is uncertain, keep the draft and offer to check the saved state before retrying.

## User Stories

1. As an Operator, I want one confirmation after saving a record, so that I can tell when the server accepted my changes.
2. As an Operator, I want the confirmation to remain visible when an action takes me to another screen, so that I can tell what happened even when the destination is filtered.
3. As an Operator, I want each toast to identify the action and record, so that I can tell which result it refers to.
4. As an Operator, I want validation beside the field I need to correct, so that I can fix it without losing my other inputs.
5. As an Operator, I want an error inside the dialog that remains open, so that I can recover with my values and selections intact.
6. As an Operator, I want to know when a lost response leaves a write uncertain, so that I can check the current state before retrying.
7. As a keyboard User, I want focus to land on a useful control or heading after a dialog closes or a row disappears, so that I can continue working.
8. As an Operator, I want confirmation after creating a Product, so that I can proceed even if the current filters hide it.
9. As an Operator, I want a single confirmation when I save Product details and a Product Image together, so that I know the changes were accepted.
10. As an Operator, I want an availability confirmation to reflect whether Product Variants were affected, so that I can tell the scope of the change.
11. As an Operator, I want a failed Product deletion to be visible from either the list or the detail, so that I know what to check before trying again.
12. As an Admin, I want feedback when restoring a Product fails, so that I can check whether the Product is available again.
13. As an Operator, I want confirmation when a Product Variant is added or edited, so that I can tell which Variant was saved.
14. As an Operator, I want a rejected Product Variant deletion reported inside its confirmation dialog, so that I can understand why the deletion remains blocked.
15. As an Admin, I want a failed Product Variant restoration reported from the list of Variants, so that I can check its current state.
16. As an Operator, I want a confirmation when I link or unlink a Source, so that I can tell which Material relationship changed.
17. As an Operator, I want the Preferred Source section to show the result of a replacement, so that I can see the current purchasing and cost basis.
18. As an Operator, I want confirmation after creating or saving a Source with its Vendor Shades, so that I can tell which Source was saved.
19. As an Operator, I want confirmation when Source retirement returns me to the catalog, so that the disappearance of the Source is clear.
20. As an Operator, I want retirement conflicts to identify the Materials that need a replacement Preferred Source, so that I can resolve the block.
21. As an Admin, I want a failed Source restoration to be visible, so that I can check whether the Source returned to Active status.
22. As an Operator, I want confirmation after creating or editing a Pattern Set, so that I know its quantity proposals were saved with it.
23. As an Operator, I want a failed usage check or rejected edit to be visible before leaving the Pattern Set workflow, so that I can recover without reentering the changes.
24. As an Operator, I want clear feedback when retiring a Pattern Set succeeds or fails, so that I can tell whether it remains available for new selections.
25. As an Admin, I want feedback when a Pattern Set restoration succeeds or fails, so that I can tell whether it returned to the Active catalog.
26. As an Operator, I want confirmation when a BOM Template is created or derived, so that I know which reusable definition was saved.
27. As an Operator, I want confirmation when a BOM Implementation is created from scratch or from a Template, so that I can tell what was saved for the Production Order.
28. As an Operator, I want confirmation to survive when the Builder accepts a new saved revision, so that I can continue editing with confidence.
29. As an Operator, I want stale-save recovery to keep my edits and offer deliberate reload, so that I can decide when to replace my draft.
30. As an Operator, I want the Template association or save-as result to identify its destination, so that I can verify the Product or Product Variant involved.
31. As an Operator, I want confirmation when deleting a Bill of Materials removes it from my view, so that I can tell the action completed.
32. As an Admin, I want restoration feedback or a link to the conflicting Bill of Materials, so that I can verify the result or resolve the conflict.
33. As an Operator, I want registration and editing confirmations to identify the Production Order Number, so that similar order names are easy to distinguish.
34. As an Admin, I want Production Order restoration to identify a recovered BOM Implementation when the result confirms one, so that I can verify what came back in the same notification.

## Implementation Decisions

### Feedback rules

- Show one success toast after an explicit save, including creation and editing. If the flow already displays a transient success message, replace it with the toast. Keep the saved values and persistent record state visible.
- For other actions, show a success toast when the result is easy to miss, such as when a row disappears, a dialog closes without confirmation, or the operator returns to a filtered catalog. A visible state change or persistent confirmation can provide the feedback when it identifies the record and the outcome clearly.
- Identify the record and the completed action. When a single action changes multiple records, use one toast and describe any material consequence confirmed by the server.
- Keep validation beside the relevant field and keep recoverable dialog errors inside the active dialog. Preserve values and selections. Follow the Dialog Error Standard.
- Use an error toast for a failed action outside a dialog when the action has no more useful place to show recovery. A confirmed rejection should explain the reason and the next step when known.
- If a write may have succeeded despite a lost response, say that the outcome could not be confirmed. Preserve the draft and offer to check the current list or record before retrying. Keep this recovery inside the dialog if the dialog owns the action.
- Keep a toast visible through navigation caused by the successful action. Announce each result once, and keep keyboard focus in a useful place after a dialog or row disappears. Reuse the existing toast standard and its presentation.

- Keep feedback in the Web app and reuse the existing notification mechanism. The notice owner must survive any navigation or Builder remount that the saved action triggers. For a disappearing row, use an owner outside that row.
- Report success only once the write is confirmed. Where a read is available to verify an uncertain write, offer that read as recovery and keep the current context and draft available. Refresh alone does not authorize replacing a dirty BOM draft.
- Preserve existing permissions, authenticated session handling, lifecycle semantics, and API contracts.

### Action matrix

| Module | Action | Success | Failure |
| --- | --- | --- | --- |
| Products | Create or save edits, including a Product Image upload or removal | One toast for the saved Product | Field or dialog feedback for corrections. Preserve the form and selected file on failure. |
| Products | Activate or inactivate on the list or detail | Retain visible confirmation where it already clearly identifies the result. If inactivation also affects Product Variants, explain the chosen scope in the same confirmation. | Use the active confirmation dialog for inactivation failures. Use a toast for a direct activation failure. |
| Products | Delete or restore on the list or detail | Preserve clear existing confirmations, including when delete returns to the list. Confirm a result with a toast where the list or detail cannot clearly show it. | Keep list deletion failures in the confirmation dialog. Show a toast for detail deletion and direct restoration failures, which can currently go unseen. |
| Product Variants | Add or edit, including availability changes saved in the form | One toast naming the saved Product Variant | Preserve the dialog and show the error there or beside the affected field. |
| Product Variants | Delete or restore | Preserve the existing confirmation when it clearly identifies the Product Variant and outcome. Use a toast when the result would otherwise be easy to miss. | Put delete errors in the active confirmation dialog, including concurrent rejection of the last Variant. Use a toast for direct restore failures. |
| Materials | Link or unlink a Source | One toast naming the Material and Source | Keep errors in the relationship dialog near the affected action. |
| Materials | Replace the Preferred Source | The updated Preferred Source section confirms the change | Keep the error in the relationship dialog. |
| Sources | Create or save edits, including Vendor Shades | One toast naming the Source. The create toast remains visible on its detail page. | Keep validation by the affected fields and preserve the draft on request failure. |
| Sources | Retire or restore | Confirm retirement with a toast when the operator returns to the catalog. The visible Source Status confirms changes that stay on detail. | Keep retirement conflicts and affected Materials in the dialog. Use an error toast for a direct restoration failure. |
| Pattern Sets | Create or edit, including a referenced Pattern Set or its quantity proposals | One toast naming the Pattern Set | Keep failures visible in the active form or confirmation dialog, including a failed usage check before editing and a rejected confirmed edit. |
| Pattern Sets | Retire or restore | One toast naming the Pattern Set | Keep rejection inside the retirement dialog. Use a toast for a failed usage check before the dialog opens and for a failed direct restoration. |
| Bills of Materials | Create a BOM Template, create a BOM Implementation from scratch or from a Template, derive a Template, or save an existing BOM | One toast naming the saved BOM. Keep it visible after returning to the catalog or Production Order, or when the Builder remounts with the saved revision. | Preserve the draft. Keep field errors and conflict recovery in the Builder. The existing newer-version warning handles stale saves. Offer a way to verify an uncertain create before retrying it. |
| Bills of Materials | Associate a Template with a Product or Product Variant, or save an Implementation as a Product or Product Variant | One toast identifying the destination after the dialog closes | Keep the error in the picker or form. Preserve the current selection. |
| Bills of Materials | Delete or restore a BOM Template or BOM Implementation | One toast naming the affected BOM | Keep the dialog open and preserve the link to the conflicting BOM when available. |
| Production Orders | Register or edit | One toast identifying the order by its Production Order Number | Preserve the form and report the error inside the dialog. |
| Production Orders | Archive, unarchive, delete or restore | Reuse the existing toasts. When restoration recovers a BOM Implementation, identify it in the same toast if the response confirms it. Unarchive already confirms a recovered BOM when applicable. | Reuse the existing action feedback and recovery, including refresh for an uncertain outcome and Admin guidance when permissions block the action. |

## Testing Decisions

- Exercise the existing authenticated Web routes with the real notification rendering and controlled HTTP responses. Drive the flow through the same controls a User uses. Assert visible content, dialog state, the destination screen, focus and draft values where relevant.
- Cover all six operational modules through their existing route suites. Extend the Production Order archive and lifecycle cases for toast and cascade feedback, Source creation for a toast that survives navigation, and the Product deletion case for keyboard focus after a row disappears.
- Extend the existing BOM Builder draft cases to cover a successful save through a Builder remount and a lost response during creation. For the uncertain result, verify that the draft stays intact, the recovery check does not repeat the mutation, and the UI reports the uncertainty once.
- Use the referenced Pattern Set workflow and Product Variant deletion workflow to verify failure placement in the active dialog. Check that the draft or selection remains available for the next attempt.
- Verify one success toast per explicit save and one toast for a confirmed multi-record change. Assert the Order Number and the recovered BOM only when the response confirms both.
- Keep the shared notice tests for notification mechanics. Route tests cover the action outcomes and carry the feature's acceptance criteria.

## Out of Scope

- Ordinary reads, filters, local draft edits, cancelled actions and authentication flows.
- New Material identity actions, new CRUD endpoints, permission changes and lifecycle changes.
- Automatic retries of uncertain writes, changes to BOM stale-draft recovery, and a redesign of the shared toast.

## Further Notes

- The [Toast Standard](../../docs/ui/toasts.md) and [Dialog Error Standard](../../docs/ui/dialog-errors.md) define presentation. This spec records the agreed addition of success toasts for explicit saves.
- ADRs 0003, 0004 and 0005 govern Product and Product Variant availability, the authenticated query cache and BOM Implementation ownership.
