# Toast Standard

Use this guide when a feature needs to report the outcome of a user action on the current screen or after navigation.

## Choosing the feedback

| What happened | Where to report it |
| --- | --- |
| The server confirmed an explicit save, including creation or editing | Show one `success` toast naming the record and action. Include related changes in the same notice when the server confirms them. Keep saved values visible and remove redundant temporary success messages. |
| The server confirmed another change, but its result is easy to miss | Show a `success` toast. For example, when archiving removes a row, identify the order and confirm that it was archived. |
| For an action other than an explicit save, the screen already identifies the record and confirms its new state | Let the screen provide the confirmation. |
| A direct action failed and there is no better place for recovery | Show an `error` toast with the reason and next step when available. |
| A write might have succeeded despite a lost response | Say what could not be confirmed. Preserve the draft and offer a way to check the current state before retrying. Keep recovery in the active dialog or form when applicable. |
| A field needs correction or content failed to load | Place the message beside the field or within the affected content. |
| An error needs attention inside an open dialog | Place the notice inside the dialog. Follow the [Dialog Error Standard](dialog-errors.md). |

## Implementation

- Import `useNotice` from `@/hooks/use-notice` and call it in the component or feature hook that owns the action. When an action removes a row, let the list own the notice. Unmounting the owner dismisses its notices.
- When a successful action navigates or remounts the current screen, use `const { notify } = useAppShell()` from `@/features/app-shell/authenticated-app-shell`. The authenticated session owns this notice. Emit it once at the action and avoid repeating it at the destination. Keep recovery actions that depend on the current screen local to that screen.
- After a dialog closes or a row disappears, move keyboard focus to a useful control or heading.
- Call the returned `notify` function from the mutation callback once the outcome is known. Supply a `type` and a short `title`, for example `notify({ type: 'success', title: 'Order 01042 archived.' })`.
- Add a `description` when the user needs to know a consequence or next step. Include an `action` when the screen can perform that step, for example `action: { label: 'Refresh list', onClick: refreshList }`. When recovery requires an administrator, explain that in the description.

## Reference implementation

The production order archive action confirms the new state on success, offers a refresh when the order status is uncertain, and gives a next step when permissions prevent the change. [Production order archive source](../../apps/web/src/features/production-orders/use-order-archive-action.ts) · [Shared hook source](../../apps/web/src/hooks/use-notice.tsx)
