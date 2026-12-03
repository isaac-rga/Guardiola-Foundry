# Dialog Error Standard

Use this guide whenever a dialog reports an error. The notice identifies what failed, makes clear which part of the dialog is affected, and gives the user a next step when one is available.

## Placement

Keep the notice inside the dialog that owns the error. Its position follows the scope of the failure.

| What failed | Where the notice belongs |
| --- | --- |
| The dialog cannot load its main content | In the dialog body, below the title and description. Keep the close action available. |
| One section cannot load or complete an operation | Within that section, where the affected content or action appears. Keep independent sections usable. |
| Validation or an action blocks completion of the dialog | After the dialog content and immediately before the action buttons. Align the notice with the content edges. |

## Appearance and accessibility

Use the app’s semantic error colors for a softly tinted surface, subtle border, and dark error text. Match the dialog’s typography and rounded corners. Use 12 px of padding, an 8 px gap between icon and text, and 16 px between the notice and adjacent content.

Align a 16 px alert icon with the first line. Let long messages wrap inside the dialog. Use text that communicates the failure on its own. Announce the notice with `role="alert"` and hide the decorative icon from assistive technology.

## Message and recovery

State what failed in plain language. When the user can take a specific next step, put the failure in a short semibold title and the instruction on a second line. A single sentence is sufficient when it conveys all the available information. Offer recovery actions only when the dialog supports them.

Keep the dialog open and preserve the user’s input and selections. Keep the notice visible while the failure still applies. Clear it when the cause is corrected, the affected operation succeeds, or the user leaves the affected context. Editing unrelated content should preserve the notice.
