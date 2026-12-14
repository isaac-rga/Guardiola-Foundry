# 02: Confirm Product and Product Variant actions

**What to build:** Make Product and Product Variant saves explicit and surface lifecycle errors where Operators and Admins can recover.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**PRD user stories:** 1–7, 8–15.

- [ ] Creating or editing a Product shows one success toast naming it, including when a Product Image is uploaded or removed in the same save. A failed save keeps the draft and any selected file available.
- [ ] Activation and inactivation retain clear on-screen confirmation. Inactivation communicates whether Product Variants were affected in the same confirmation. A direct activation failure shows an error toast, and an inactivation error stays inside its dialog.
- [ ] Product deletion and restoration keep clear existing confirmations and use one toast when the result would otherwise be easy to miss. List deletion errors stay in the confirmation dialog. Detail deletion and direct restoration failures show an error toast.
- [ ] Adding or editing a Product Variant, including status changes in its form, shows one success toast naming it. Save errors stay inside its form or by the affected field.
- [ ] Product Variant delete and restore keep clear existing confirmations. A deletion rejection, including a concurrent attempt to delete the last Variant, appears inside the open dialog. Direct restoration failure shows an error toast.
- [ ] Verify saves, direct failures and focus after a dialog closes or a deleted row disappears in the authenticated Products and Product Variants routes.
