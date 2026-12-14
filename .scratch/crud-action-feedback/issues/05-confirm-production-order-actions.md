# 05: Confirm Production Order saves and restored BOMs

**What to build:** Confirm registration and editing by Production Order Number and identify any BOM Implementation recovered by a restoration.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**PRD user stories:** 1, 3–7, 33–34.

- [ ] Registering or editing a Production Order shows one visible success toast with its Production Order Number, even when the list filters hide the record.
- [ ] When registration or editing fails, the error stays inside the active dialog and the entered values remain available. Offer a way to check the saved state before repeating an uncertain write.
- [ ] Keep the existing archive, unarchive, delete and restore notifications and their refresh or Admin guidance. Preserve the existing unarchive notice for a recovered BOM.
- [ ] Restoring a Production Order reports the recovered BOM Implementation in the same toast when the response identifies it. Other restores simply confirm the order.
- [ ] Verify registration, editing, rejected saves and restoration with and without a recovered BOM in the authenticated Production Orders routes.
