# Search & Custom Filters

Taskora pairs a **SQLite FTS5 full-text index** (`tasks_fts` maintained automatically by insert/update/delete triggers) with a parameterized query compiler supporting **12 search operators** and boolean expressions.

Press `Ctrl+F` to open **Global Search** or `Ctrl+Shift+F` to open the **Custom Filter Builder**.

## Supported Search Operators

Verified directly against `src-tauri/src/services/search/query_parser.rs` and `query_validator.rs`:

| Operator | Aliases | Valid Values & Examples |
| :--- | :--- | :--- |
| `priority:` | `p:` | `p1`/`1`/`urgent`, `p2`/`2`/`high`, `p3`/`3`/`medium`, `p4`/`4`/`low`/`none` |
| `status:` | `is:` | `active`/`todo`/`open`/`incomplete`, `completed`/`complete`/`done`, `overdue`, `archived` |
| `due:` | — | `today`, `tomorrow`, `yesterday`, `overdue`, `overdue>3d`, `thisweek`, `nextweek`, `thismonth`, `nextmonth`, `next7days`, `next<N>days`, `none`/`unscheduled`, `YYYY-MM-DD`, `<YYYY-MM-DD`, `>YYYY-MM-DD`, `YYYY-MM-DD..YYYY-MM-DD` |
| `project:` | — | Project name (quote multi-word names: `project:"Mobile App"`) |
| `section:` | — | Section name (supports quotes) |
| `label:` | `tag:` | Label name (leading `#` or `@` stripped automatically) |
| `recurring:` | — | `true`/`yes`/`1` or `false`/`no`/`0` |
| `has:` | — | `reminder`/`reminders` or `no-reminder`/`none` |
| `favorite:` | `fav:` | `true`/`yes`/`1` or `false`/`no`/`0` |
| `duration:` | — | `=`, `>`, `>=`, `<`, `<=` with minutes/hours (e.g. `>30m`, `<=2h`, `1h30m`) |
| `created:` | — | Date keywords or `YYYY-MM-DD` ranges (same as `due:`, excluding `overdue`) |
| `completed:` | — | Date keywords or `YYYY-MM-DD` ranges (same as `due:`, excluding `overdue`) |

## Boolean Logic, Phrases & Negation

- Combine terms with **`AND`**, **`OR`**, **`NOT`**, and parentheses `(...)` (implicit `AND` between adjacent terms).
- Wrap exact phrases in double quotes: `"design review"`.
- Prefix terms or operators with `-` to negate: `-label:waiting`, `-"draft"`.
- Parser safety limits: maximum nesting depth of **12 levels** and **80 conditions** per query.

```text
priority:p1 due:overdue
(project:"Backend API" OR label:security) AND status:active
duration:>=1h has:reminder -favorite:false
due:2026-12-01..2026-12-31 completed:none
```

## Saved Custom Filters

- Build nested `AND`/`OR` condition groups visually in **Filters** (`/filters`).
- Preview results live before saving (`preview_custom_filter`).
- Assign colors, icons, favorites, and custom order.
- Soft-delete, restore, and duplicate saved filters.
- View recent searches and convert any search directly into a saved filter (`mark_search_saved_as_filter`).

## Search Settings

Under **Settings → Search** (`search_settings`): toggle search history, choose default scope (`all`, `tasks`, `projects`, `sections`, `labels`), set result limit (`5–500`), include/exclude descriptions or completed tasks, toggle autocomplete suggestions, and enable/disable advanced query syntax.

## Related Pages

- [Labels](/features/labels)
- [Views & Calendar](/features/views)
- [Tauri Commands Reference](/development/commands)
