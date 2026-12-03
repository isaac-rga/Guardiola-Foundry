# Action notices

Use a toast to confirm an action that moves a record out of view, or to explain an action failure that the user can address. Wait for the server to confirm success. Keep field validation next to the field and load failures with the affected content. For errors in a dialog, follow the [dialog error standard](dialog-errors.md).

Call the shared [useNotice hook](../../apps/web/src/components/app/use-notice.tsx) in the component that owns the action. Supply a type and a short title. Include a description when it explains a consequence or next step. Add at most one action with a short label and a callback supported by that screen.

```tsx
const notify = useNotice()

// After the server confirms the update
notify({ type: 'success', title: 'Product saved.' })

// When the list may be stale
notify({
  type: 'error',
  title: 'Could not confirm the update.',
  description: 'Refresh the list to check the current status.',
  action: { label: 'Refresh list', onClick: () => void products.refetch() },
})
```

A success without an action lasts four seconds. Errors and notices with an action last eight seconds. The bar at the top shows the time left. Hover or move keyboard focus into the notice to pause it. Click the bar or activate its dismiss button with the keyboard to close it early. A new notice from the same hook replaces its previous notice and restarts the countdown. Leaving the owning component dismisses its notice.

The shared Sonner presentation centers notices at the top, with a 480 px width on desktop and margins on mobile. It controls the icon, color, motion, countdown, and dismissal for both variants.
