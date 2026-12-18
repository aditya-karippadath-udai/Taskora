# Labels

Labels let you tag tasks across different projects using shared contexts such as `urgent`, `reading`, `backend`, `meeting`, or `errands`.

## Key Features

- **Case-Insensitive Unique Names:** The `labels` table enforces `UNIQUE COLLATE NOCASE` on label names to prevent accidental duplicates.
- **Custom Colors & Descriptions:** Assign distinct colors and optional descriptions to keep tags readable across views.
- **Multi-Label Tagging:** Assign any number of labels to a task via the `task_labels` join table (`ON DELETE CASCADE`).
- **Quick Keyboard Assignment:** Focus any task and press `L` to toggle labels without opening the editor.
- **Natural Language Tagging:** Use `#label` / `@label` or phrase syntax during Quick Add to tag tasks automatically.

## Filtering by Labels

- Open the **Labels** workspace (`/labels` or `/labels/:labelId`) to browse all tasks carrying a specific label across all projects.
- Combine labels with other criteria in Global Search (`Ctrl+F`) using the `label:` (or alias `tag:`) operator:

```text
label:backend priority:p1 status:active
(tag:meeting OR tag:review) due:thisweek
```

## Related Pages

- [Search & Custom Filters](/features/search-and-filters)
- [Natural Language Input](/features/natural-language-input)
- [Tasks](/features/tasks)
