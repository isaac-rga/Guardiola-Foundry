# Toast Standard

Use this guide when a feature needs to report the outcome of a user action while the user stays on the current screen.

## Choosing the feedback

| What happened | Where to report it |
| --- | --- |
| The server confirmed a change, but its result is easy to miss | Show a `success` toast. For example, when archiving removes a row, identify the order and confirm that it was archived. |
| The screen already identifies the record and confirms its new state | Let the screen provide the confirmation. |
| An action failed, or the server response left its outcome uncertain | Show an `error` toast. If the result is uncertain, say what could not be confirmed and offer a way to check the current state. |
| A field needs correction or content failed to load | Place the message beside the field or within the affected content. |
| An error needs attention inside an open dialog | Place the notice inside the dialog. Follow the [Dialog Error Standard](dialog-errors.md). |

## Implementation

- Import `useNotice` from `@/hooks/use-notice` and call it in the component or feature hook that owns the action. When an action removes a row, let the list own the notice. Unmounting the owner dismisses its notices.
- Call the returned `notify` function from the mutation callback once the outcome is known. Supply a `type` and a short `title`, for example `notify({ type: 'success', title: 'Order 01042 archived.' })`.
- Add a `description` when the user needs to know a consequence or next step. Include an `action` when the screen can perform that step, for example `action: { label: 'Refresh list', onClick: refreshList }`. When recovery requires an administrator, explain that in the description.

## Reference implementation

The production order archive action confirms the new state on success, offers a refresh when the order status is uncertain, and gives a next step when permissions prevent the change. [Production order archive source](../../apps/web/src/features/production-orders/use-order-archive-action.ts) · [Shared hook source](../../apps/web/src/hooks/use-notice.tsx)
