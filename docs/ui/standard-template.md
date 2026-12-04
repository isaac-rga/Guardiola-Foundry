# Writing a UI standard

Use this template when documenting a recurring interface decision in the web app. A contributor should be able to tell when the pattern applies, what the user should experience, and how to implement it with the existing components.

## Template

Copy the outline into a file named for the pattern. Replace the placeholders and keep the sections that help a contributor make a decision.

```markdown
# <Pattern name> Standard

Use this guide when <specific situation>. <State the intended outcome for the user.>

## <Decision the contributor needs to make>

| Situation | Expected behavior |
| --- | --- |
| <Observable condition> | <What the user should see or be able to do> |

## <Implementation topic>

- Use <shared component or hook> in <the part of the feature that owns the behavior>.
- When <relevant condition>, <implementation rule and its user-visible consequence>.

## Reference implementation

<Describe the decision illustrated by the example.> [Source](<relative path to the implementation>)
```

## Choosing what to include

- **Scope.** Open with the situation that brings someone to this guide. Link a neighboring standard when it covers a likely alternative.
- **Decisions.** Use a table when different conditions lead to different outcomes. For a single rule, use a sentence. Give sections concrete names such as “Placement” or “Message and recovery.” The [Dialog Error Standard](dialog-errors.md) illustrates both.
- **Implementation.** Name the shared API, where to call it, and any ownership or lifecycle rule that affects the result. A short call is enough when it shows the intended use. The [Toast Standard](toasts.md) pairs a call with a working reference.
- **Additional sections.** Include accessibility, state, recovery, or verification when the pattern has specific requirements in those areas. The [Table Filter Standard](table-filters.md) covers URL history because it affects what users see when navigating back.
- **References.** Link to an existing implementation when seeing it in context helps. Say what to look for and verify that each relative link resolves from the new document. The [Data Table Standard](data-tables.md) gives separate examples for page listings and embedded tables.
