# 03: Associate BOM Templates with Product Variants

**What to build:** Let an Operator associate a reusable BOM Template with a Product Variant when the construction applies to that configuration. A Product can keep its own Template for shared construction.

**Blocked by:** 02 — Move BOM Implementation ownership to Production Orders.

**Status:** ready-for-agent

- [ ] The Operator can associate a standalone Template with an existing eligible Product or Product Variant and see the direct association in BOM detail and catalog views.
- [ ] A Template has at most one direct association. Product and Variant associations are mutually exclusive on the same Template.
- [ ] Each Product and each Product Variant has at most one non-deleted Template. A Product and its Variant can each hold a different Template at the same time.
- [ ] An occupied slot rejects another association or restoration, including competing requests. An unavailable destination follows the applicable catalog availability rules.
- [ ] Standalone Templates and ordinary Product and Variant creation remain available while the BOM is pending.
- [ ] Authenticated API tests cover association, slot conflicts, and independent Product and Variant ownership. A focused web test covers selecting and displaying a Variant association.
