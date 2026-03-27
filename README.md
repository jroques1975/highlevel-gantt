# HighLevel Gantt

A Gantt-style roadmap timeline web app built with React + Vite + pure SVG.
No canvas, no D3 — everything is rendered as scalable SVG for crisp exports at any size.

---

## Quick start

```bash
npm install
npm run dev        # dev server on http://localhost:4000
npm run build      # production build → dist/
```

---

## Input formats

Three ways to get data in:

### 1. Structured text

Paste directly into the **Input** panel, then click **▶ Parse & Render** (or press `Ctrl+Enter`):

```
Title: Q1–Q3 Product Roadmap
Time Scale: Monthly

Workstreams:

Engineering:
- API design & review    | Mar 2026 | Apr 2026 | 100%
- Backend implementation | Apr 2026 | Jun 2026 | 60%
- Performance tuning     | Jun 2026 | Jul 2026

Design:
- UX research       | Mar 2026 | Apr 2026 | 100%
- Visual design     | Apr 2026 | May 2026 | 80%
- Design QA         | Jun 2026 | Jul 2026
```

**Task line syntax:**
```
- Task Name | Start | End
- Task Name | Start | End | Completion%
```

`Completion%` is optional (0–100 or decimal 0–1). Omitting it renders no progress line.

**Accepted date formats:**

| Format | Example |
|--------|---------|
| `MMM YYYY` | `Mar 2026` |
| `MMMM YYYY` | `March 2026` |
| `MMM YY` | `Mar 26` |
| `YYYY-MM` | `2026-03` |
| `YYYY-MM-DD` | `2026-03-15` |
| `YYYY.MM.DD` | `2026.03.15` |
| `YYYYMMDD` | `20260315` |
| `MM/YYYY` | `03/2026` |

All dates are snapped to the first of their month for timeline placement.

---

### 2. CSV

Upload a `.csv` file via the **Upload** button or drag-and-drop onto the textarea.
A ready-to-use template is included at [`templates/roadmap-template.csv`](templates/roadmap-template.csv).

**Supported column headers** (case-insensitive, order flexible):

| Column | Accepted header names |
|--------|-----------------------|
| Workstream / section | `Section` |
| Task internal name | `Task` |
| Bar display label | `Task Label`, `Label`, `Task Name` |
| Start date | `Start Date`, `Start` |
| End date | `End Date`, `End` |
| Completion | `Completion %`, `Completion`, `Percent Complete`, `Progress` |

- `Task Label` and `Completion %` are optional.
- If `Task Label` is omitted the `Task` value is used as the bar label.
- Dates follow the same formats as structured text above.

**Minimal CSV example:**
```csv
Section,Task,Start,End
Engineering,API design,Mar 2026,Apr 2026
Engineering,Backend build,Apr 2026,Jun 2026
Design,UX research,Mar 2026,Apr 2026
```

**Full CSV example (all columns):**
```csv
Section,Task,Task Label,Start Date,End Date,Completion %
Engineering,api-design,API Design & Review,Mar 2026,Apr 2026,100%
Engineering,backend,Backend Implementation,Apr 2026,Jun 2026,60%
Design,ux-research,UX Research,Mar 2026,Apr 2026,100%
Design,visual-design,Visual Design,Apr 2026,May 2026,80%
```

---

### 3. JSON

Use **💾 Save JSON** (top bar) to download the full chart state as a `.json` file.
Load it back via the **Upload** button. The JSON round-trip preserves everything — after
importing a file the chart will look exactly as it did when saved.

**What is saved:**

| Category | Fields |
|----------|--------|
| Roadmap data | Title, time scale, all workstreams and tasks |
| Colors | Per-workstream bar + lane colors, "We Are Here" line color |
| Labels | Label mode (In Bar / In Column) |
| Timeline | Timeline scale (Weeks / Months / Quarters / Years), Period to Show window |
| Time Labels | Label mode (Calendar / Y1 / M1 / W1) — always synced with Scale |
| We Are Here | Date position |
| Display | Grid lines toggle, lane backgrounds toggle, row height |
| View | Active view (Gantt / Scorecard) |
| Scorecard | Column count |

The file uses a versioned schema (`schemaVersion: "1.0"`) so older JSON files without
settings are still supported — they load the roadmap data and apply default control values.

---

## Org Chart engine

Switch between **Gantt** and **Org Chart** using the engine buttons in the top bar.

The Org Chart engine renders a hierarchical org chart as a pure SVG, supporting both solid (direct report) and dotted (indirect/matrix) reporting lines.

### Input format

Paste into the **Input** panel and click **▶ Parse & Render** (or press `Ctrl+Enter`):

```
Title: Finance Transformation Org Chart
Chart Type: Org

People:
- ceo  | Maria Lopez    | Chief Executive Officer   | Executive              | NONE | NONE
- cfo  | Daniel Reed    | Chief Financial Officer   | Finance                | ceo  | NONE
- cio  | Sarah Kim      | Chief Information Officer | IT                     | ceo  | NONE
- pm1  | Ana Rivera     | Program Manager           | Digital Transformation | cfo  | cio
- ba1  | James Patel    | Business Analyst          | Transformation         | pm1  | cfo;cio
```

**People line syntax:**
```
- id | Full Name | Job Title | Department | managerId | dottedLineManagerIds
```

| Field | Description |
|-------|-------------|
| `id` | Unique short identifier (no spaces) |
| `Full Name` | Display name on the card |
| `Job Title` | Shown below the name |
| `Department` | Controls the card accent color |
| `managerId` | Solid-line manager's `id`, or `NONE` for top-level |
| `dottedLineManagerIds` | Dotted-line manager(s), or `NONE`. Separate multiple with `;` |

### CSV import

Click **Import File** to load a `.csv` file. Download a ready-to-use template with the **⬇ CSV Template** button.

**Supported column headers** (case-insensitive):

| Column | Accepted header names |
|--------|-----------------------|
| ID | `id` |
| Name | `Name`, `name` |
| Title | `Title`, `title` |
| Department | `Department`, `department` |
| Manager | `managerId`, `manager_id`, `ManagerId` |
| Dotted-line managers | `dottedLineManagerIds`, `dotted_line_manager_ids` |

**Minimal CSV example:**
```csv
id,Name,Title,Department,managerId,dottedLineManagerIds
ceo,Maria Lopez,Chief Executive Officer,Executive,NONE,NONE
cfo,Daniel Reed,Chief Financial Officer,Finance,ceo,NONE
pm1,Ana Rivera,Program Manager,Transformation,cfo,cio
```

### Validation & error handling

Before loading, imports are validated for:

- Missing required fields (`id`, `Name`)
- Duplicate IDs
- Unknown manager references
- Self-referencing managers
- **Management cycles** (e.g. A manages B and B manages A) — these would cause the renderer to hang, so they are blocked

If errors are found they appear in a red box below the textarea. Click **⬇ Download Errors** to save them as `import-errors.txt` for offline review or sharing.

> **Note:** The chart only loads if there are no validation errors. Fix the issues in your file and re-import.

### JSON save / load

Use **💾 Save JSON** (top bar) to download the org chart as a `.json` file. Load it back via **Upload JSON**. JSON files are also validated before loading.

### Export

Export options are in the **Controls** tab when the Org Chart engine is active:

| Button | Output |
|--------|--------|
| **⬇ SVG** | Downloads the chart as a scalable SVG |
| **⬇ PDF** | Embeds the chart in a landscape PDF |

---

## Scorecard view

Switch between **Gantt** and **Scorecard** using the tab bar above the chart.

The Scorecard renders the same roadmap data as an executive-ready slide artifact:

- **Section cards** — one card per workstream, laid out top-to-bottom then left-to-right across columns.
- **Card header** — section title (primary), section completion % (average of all tasks), and a progress bar.
- **Project rows** — task name | due date (MM/DD/YYYY from end date) | donut chart showing completion.
- **Donut chart** — green arc = completed, amber track = remaining, percentage in center. Static, no hover required.
- **Paging** — if cards overflow one page, Prev / Next navigation appears. Each page exports as a separate file.

### Scorecard controls (Controls tab, when Scorecard is active)

| Control | Description |
|---------|-------------|
| **Columns** | Slider 1–4 — number of card columns per page (default 3) |
| **⬇ PNG** | Exports each page as a separate PNG file |
| **⬇ SVG** | Exports each page as a separate SVG file |

Scorecard settings (`columns`) are saved in JSON exports and restored on load.

---

## Controls panel

Open the sidebar and switch to the **Controls** tab.

### Labels

Choose how task names are displayed:

| Mode | Behaviour |
|------|-----------|
| **In Bar** | Task name printed inside the bar (outside if bar is narrow). Non-overlapping tasks are packed into shared horizontal rows to save space. |
| **In Column** | A dedicated **TASK** column appears to the left of the timeline. Each task gets its own row — labels wrap to 2 lines with ellipsis, and hovering shows the full name. |

### Period to Show

Crop the visible timeline to a specific date window without changing the underlying data.

- Set **Start** and/or **End** dates.
- The timeline axis, bars, and the "We Are Here" line all clip to the window.
- Click **Clear period** to restore the full data range.
- The period is saved in JSON exports and restored on load.

### We Are Here

A draggable vertical line marking today (or any date):

- **Date** — set via the date picker.
- **Line color** — pick any color.
- Drag the line directly on the chart to move it.

### Time Labels

Controls how tick labels in the timeline header are displayed:

| Option | Labels shown | Auto-sets Scale to |
|--------|--------------|--------------------|
| **Calendar** (default) | `Mar '26`, `Apr`, … | — (no change) |
| **Y1, Y2…** | `Y1`, `Y2`, `Y3`, … | Years |
| **M1, M2…** | `M1`, `M2`, `M3`, … | Months |
| **W1, W2…** | `W1`, `W2`, `W3`, … | Weeks |

Relative numbering starts from the visible timeline start (Period to Show Start if set, otherwise the earliest task date). Tasks retain their real calendar dates internally. This setting is saved in JSON exports and restored on import.

### Display

| Control | Description |
|---------|-------------|
| **Show grid lines** | Toggle vertical/horizontal grid lines |
| **Lane background colors** | Toggle workstream lane tinting |
| **Row height** | Slider 20–60 px — controls bar row height |
| **Scale** | Timeline header unit: **Weeks**, **Months** (default), **Quarters**, **Years** |

### Workstream Colors

Per-workstream color pickers for bar fill and lane background. Click **↺** to reset a workstream to its default palette color.

### Export (Gantt view)

| Button | Output |
|--------|--------|
| **⬇ PNG** | Rasterizes the SVG to a PNG at 2× resolution |
| **⬇ PDF** | Embeds the chart in a landscape PDF |

---

## Resizable columns

The **WORKSTREAM** and **TASK** columns can be resized by dragging the grip handle on the right edge of each column header.

- **Min width:** 140 px — **Max width:** 500 px
- Column widths are **persisted in `localStorage`** and restored on next load.
- Text in both columns wraps when it exceeds the column width (workstream names wrap without limit; task column labels wrap to 2 lines then truncate with `…`).

---

## Keyboard shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+Enter` / `⌘+Enter` | Re-parse the input text and re-render |

---

## File structure

```
src/
  main.jsx                    React entry point
  App.jsx                     Root state: Gantt + Org Chart engines, all controls
  App.css                     All styles (no CSS modules)
  utils/
    parseRoadmap.js           Text → roadmap object; CSV import; JSON serialize/deserialize
    parseOrgChart.js          Org chart text/CSV/JSON parse, validate, serialize
    dateUtils.js              Timeline bounds, tick generation, packTasksIntoRows, dateToX/xToDate
    exportUtils.js            PNG + PDF + SVG export via SVG → Canvas → Blob
  components/
    RoadmapChart.jsx          Core SVG Gantt chart; resizable columns; DEFAULT_COLORS palette
    ScorecardView.jsx         Executive scorecard SVG view; donut charts; multi-page export
    InputPanel.jsx            Gantt textarea + file upload/save/drag-drop
    ControlPanel.jsx          Gantt display controls + export buttons
    OrgChartInputPanel.jsx    Org chart textarea + CSV import + JSON upload/drag-drop
    OrgChartView.jsx          Org chart SVG renderer; tree layout; dotted-line connectors
    OrgChartControlPanel.jsx  Org chart export controls
templates/
  roadmap-template.csv        Ready-to-use Gantt CSV template
```

---

## Stack

| Library | Version | Role |
|---------|---------|------|
| React | 18 | UI framework |
| Vite | 5 | Build tool / dev server |
| date-fns | 3 | Date parsing, formatting, tick generation |
| jsPDF | — | PDF export |
| html2canvas | — | SVG → canvas rasterisation for PNG/PDF |
