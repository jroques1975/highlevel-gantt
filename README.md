# HighLevel Gantt

A Gantt-style roadmap timeline web app built with React + Vite + SVG.

## Stack

- **React 18** + **Vite 5**
- **date-fns 3** — date parsing and formatting
- **jsPDF** — PDF export
- Pure SVG rendering (no canvas, no D3)

## Dev server

```bash
npm install
npm run dev        # runs on port 4000
```

## Build

```bash
npm run build      # output → dist/
```

## Input formats

### Structured text

Paste directly into the textarea:

```
Title: My Roadmap
Time Scale: Monthly

Workstreams:

Engineering:
- Feature A | Mar 2026 | Jun 2026
- Feature B | Apr 2026 | Aug 2026 | 60%

Design:
- UX Research | Mar 2026 | Apr 2026 | 100%
- Visual Design | May 2026 | Jul 2026 | 30%
```

Task lines follow the format:
```
- Task Name | Start | End | Completion%
```
`Completion%` is optional (0–100, or decimal 0–1). Omitting it renders no progress line.

Dates accept: `Mar 2026`, `March 2026`, `Mar 26`, `2026-03`, `2026-03-15`, `2026.03.15`, `20260315`.

### CSV

Supported columns (header row auto-detected, order flexible):

| Column | Aliases |
|--------|---------|
| `Section` | — |
| `Task` | — |
| `Task Label` | `Label`, `Task Name` |
| `Start Date` | `Start` |
| `End Date` | `End` |
| `Completion %` | `Completion`, `Percent Complete`, `Progress` |

`Task Label` and `Completion %` are optional. Without `Task Label` the `Task` value is used as the bar label.

### JSON

Use **Save JSON** / **Load JSON** to persist and restore full roadmap state including colors and the "We Are Here" date.

## File structure

```
src/
  main.jsx                React entry point
  App.jsx                 Root state: input text, parsed data, controls
  App.css                 All styles (no CSS modules)
  utils/
    parseRoadmap.js       Text → roadmap object; CSV import; JSON serialize/deserialize
    dateUtils.js          Timeline bounds, month list, packTasksIntoRows, dateToX/xToDate
    exportUtils.js        PNG + PDF export via SVG → Canvas → Blob
  components/
    RoadmapChart.jsx      Core SVG chart; DEFAULT_COLORS palette
    InputPanel.jsx        Textarea + file upload/save buttons
    ControlPanel.jsx      Colors, WAH line, display toggles, export buttons
```

## Features

- **Completion % progress line** — a 3px darkened-color bar rendered below each task bar
- **We Are Here line** — draggable date indicator; color configurable
- **Responsive** — SVG scales to container width via ResizeObserver
- **Export** — PNG and PDF (progress lines included)
- **Keyboard shortcut** — Ctrl+Enter to re-parse
