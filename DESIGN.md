# Design system

Tokens live at the top of [src/styles.css](src/styles.css). Shared components live in [src/components/ui.tsx](src/components/ui.tsx).

## Tokens

| Group | Values | Use |
| --- | --- | --- |
| Surfaces | `--bg`, `--surface`, `--surface-2` | Canvas, panels, table headers and hover |
| Text | `--text`, `--muted` | Primary and supporting text |
| Lines | `--line`, `--control-line` | Panel hairlines, control borders |
| Accent | `--accent`, `--accent-strong`, `--accent-soft`, `--accent-text` | Actions, links, focus, selection, tasks |
| Danger | `--danger`, `--danger-soft` | Errors, overdue, destructive actions |
| GPA | `--accent`, `--accent-text`, `--hatch` | GPA page and the course bar reuse the accent; `--hatch` is the striped plot fill |
| Event | `--event`, `--event-soft` | Google events only (also rounded, so colour is not the only cue) |
| Type | 16 / 14 / 12 px; weights 400, 500, 600 | Body, secondary, meta |
| Spacing | Multiples of 4 and 8 px | |
| Radius | `--radius` 8 px, `--radius-small` 4 px | |
| Motion | `--press` 100 ms, `--fast` 150 ms, `--enter` 200 ms, `--ease-out` | Entry of pages, menu, dialogs and drawer; button press. Transform and opacity only; reduced motion keeps the fade |

Light and dark are set by `data-theme` on the root. The first visit follows the system setting; the sidebar button switches and remembers the choice.

## Components

| Component | Use | Behaviour |
| --- | --- | --- |
| Button (`.btn`, `primary`, `quiet`, `danger`, `danger-quiet`) | Actions, labelled verb-first | 44 px minimum height |
| `Field` | Every labelled input | Validates on blur or submit; clears while typing |
| `Drawer` | Create and edit | Traps focus, Escape closes, focus returns, draft is kept |
| `ConfirmDialog` | Destructive actions | Names the item; Cancel is focused first |
| `EmptyState` | No content | Title, one sentence, an action |
| `PageHeader` | Page title and primary action | One per page |
| `Pagination` | Lists | Always shown |
| `TaskTable` | Tasks on the Tasks and course pages | Checkbox completes, title opens the drawer |

## Page patterns

| Route | Pattern |
| --- | --- |
| Today | Dashboard (read-only) |
| GPA | `--accent`, `--accent-text`, `--hatch` | GPA page and the course bar reuse the accent; `--hatch` is the striped plot fill |
| Tasks, Courses | List |
| Course | Detail with Grades, Homework and Details tabs |
| Calendar | Month calendar |
| Settings | Settings |

Breakpoints: narrow below 768 px, medium below 1024 px, wide above.

## Grades layout

Two bars: the sidebar on the left (semester, sections, account) and the course bar along the bottom (home, GPA, one tab per course). `/courses` is the grades home, a row of gauges. Cards with `--radius-card` and pill header bands follow the gradebook recording.

## Colour themes

Settings → Appearance sets the mode (light, dark, match device) and the accent: Plum (default), Ocean, Forest, Teal, Rose or Graphite. Each theme overrides only the accent tokens (`data-accent` on the root element); surfaces, text and danger colours stay the same. The choice is stored per device.

