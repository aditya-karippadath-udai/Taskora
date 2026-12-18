# Natural Language Input

Taskora includes a deterministic, **100% offline natural-language parser** implemented in Rust (`src-tauri/src/services/natural_language/`) with a matching web parity parser for browser testing.

It extracts structured task attributes directly from plain text while stripping recognized metadata out of the final task title.

## Supported Modules

The Rust parser is split into focused modules:

- `date_parser` — relative dates, weekdays, calendar boundaries, and ranges
- `time_parser` — 12-hour and 24-hour times
- `duration_parser` — estimated task durations
- `priority_parser` — `P1`–`P4` and priority words (preserving ordinary prose words when non-command)
- `project_parser` — project and section matching with ambiguity detection
- `label_parser` — label/tag matching with ambiguity detection
- `reminder_parser` — inline reminder expressions
- `title_extractor` — strips recognized metadata phrases cleanly
- `confidence` — assigns confidence scores and flags ambiguous references

## Example Inputs

```text
Fix authentication bug tomorrow at 10am p1 in Backend project
Build OAuth endpoint next Monday 2:30pm for 90m under Engineering in API section tag as Backend
Study Java every day 9am p2
Pay rent on the first day of every month
Exercise every Monday, Wednesday, and Friday
Practice coding every weekday
Renew subscription every year on December 15
Complete a task every 10 days
```

## Ambiguity & Disambiguation

When a phrase matches multiple projects, sections, or labels (or uses a vague date/reminder expression), Taskora returns candidate matches and warnings rather than guessing silently. In **Quick Add**, you can confirm the intended reference before saving.

## Natural-Language Updates

You can also apply natural-language changes to an existing task using `preview_natural_language_update` (shows the exact field diff first) followed by `apply_natural_language_update`.

::: tip Offline Guarantee
No external LLM or cloud API is ever called when parsing tasks. Every parse runs locally in microseconds using your cached project, section, and label references.
:::

## Related Pages

- [Tasks](/features/tasks)
- [Recurring Tasks](/features/recurring-tasks)
- [Scheduling Guide](/guides/scheduling)
