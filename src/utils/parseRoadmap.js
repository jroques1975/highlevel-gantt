import { parse, isValid, startOfMonth, format } from 'date-fns';

// Full-date formats (day precision) — tried before month-only formats
const FULL_DATE_FORMATS = [
  'yyyy-MM-dd',  // "2026-03-15"
  'yyyy.MM.dd',  // "2026.03.15"
  'yyyyMMdd',    // "20260315"
];

// Month-year formats — result is snapped to start of month
const MONTH_FORMATS = [
  'MMM yyyy',    // "Mar 2026"
  'MMMM yyyy',   // "March 2026"
  'MMM yy',      // "Mar 26"
  'MMMM yy',     // "March 26"
  'MMMMM yy',    // narrow month + 2-digit year
  'MM/yyyy',     // "03/2026"
  'yyyy-MM',     // "2026-03"
];

function parseMonthYear(str) {
  const s = str.trim();
  const ref = new Date();
  for (const fmt of FULL_DATE_FORMATS) {
    try {
      const d = parse(s, fmt, ref);
      if (isValid(d)) return startOfMonth(d);
    } catch { /* continue */ }
  }
  for (const fmt of MONTH_FORMATS) {
    try {
      const d = parse(s, fmt, ref);
      if (isValid(d)) return startOfMonth(d);
    } catch { /* continue */ }
  }
  return null;
}

function parseCompletion(str) {
  if (!str) return 0;
  const s = str.trim().replace('%', '');
  const n = parseFloat(s);
  if (isNaN(n)) return 0;
  const pct = n > 0 && n <= 1 ? n * 100 : n;   // 0.7 → 70
  return Math.max(0, Math.min(100, pct));
}

/**
 * Parse structured roadmap text into a roadmap data object.
 *
 * Expected format:
 *   Title: My Roadmap
 *   Time Scale: Monthly
 *
 *   Workstreams:
 *
 *   WorkstreamName:
 *   - Task label | Start Mon YYYY | End Mon YYYY
 */
export function parseRoadmapText(text) {
  const lines = text.split('\n');

  const result = {
    title: 'Untitled Roadmap',
    timeScale: 'monthly',
    workstreams: [],
  };

  let currentWorkstream = null;
  let inWorkstreams = false;

  for (let raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    // Skip "See file..." reference lines
    if (/^see file/i.test(line)) continue;

    if (/^title\s*:/i.test(line)) {
      result.title = line.replace(/^title\s*:\s*/i, '').trim();
      continue;
    }

    if (/^time\s*scale\s*:/i.test(line)) {
      const ts = line.replace(/^time\s*scale\s*:\s*/i, '').trim().toLowerCase();
      result.timeScale = ts.includes('quarter') ? 'quarterly' : 'monthly';
      continue;
    }

    if (/^workstreams\s*:/i.test(line)) {
      inWorkstreams = true;
      continue;
    }

    if (!inWorkstreams) continue;

    // Workstream header: ends with ":" and doesn't start with "-"
    if (line.endsWith(':') && !line.startsWith('-')) {
      currentWorkstream = {
        name: line.slice(0, -1).trim(),
        tasks: [],
      };
      result.workstreams.push(currentWorkstream);
      continue;
    }

    // Task line: starts with "-"
    if (line.startsWith('-') && currentWorkstream) {
      const taskBody = line.slice(1).trim();
      const parts = taskBody.split('|').map((p) => p.trim());

      if (parts.length >= 3) {
        const [rawName, rawStart, rawEnd, rawCompletion] = parts;
        const startDate = parseMonthYear(rawStart);
        const endDate = parseMonthYear(rawEnd);

        if (startDate && endDate) {
          currentWorkstream.tasks.push({
            name: rawName,
            startDate,
            endDate,
            completion: parseCompletion(rawCompletion),
          });
        }
      }
    }
  }

  return result;
}

/**
 * Convert a roadmap data object back into the structured input text format.
 * Used to populate the textarea after loading a JSON file.
 */
export function roadmapToText(data) {
  const lines = [];
  lines.push(`Title: ${data.title}`);
  lines.push(`Time Scale: ${data.timeScale === 'quarterly' ? 'Quarterly' : 'Monthly'}`);
  lines.push('');
  lines.push('Workstreams:');

  for (const ws of data.workstreams) {
    lines.push('');
    lines.push(`${ws.name}:`);
    for (const task of ws.tasks) {
      const start = format(new Date(task.startDate), 'MMM yyyy');
      const end = format(new Date(task.endDate), 'MMM yyyy');
      const comp = task.completion ? ` | ${task.completion}%` : '';
      lines.push(`- ${task.name} | ${start} | ${end}${comp}`);
    }
  }

  return lines.join('\n');
}

/**
 * Parse a CSV file with the format:
 *   Section, task, task label, start date, end date
 *
 * - The first row is treated as a header and skipped.
 * - Sections are turned into workstreams, preserving insertion order.
 * - "task label" is used as the bar display name; falls back to "task" if blank.
 * - Dates are parsed the same way as in the text format (e.g. "Mar 2026").
 *
 * Returns a roadmap data object (same shape as parseRoadmapText).
 */
export function parseCSV(text) {
  const rows = splitCSV(text);
  if (rows.length === 0) throw new Error('CSV file is empty.');

  function findCol(headers, names) {
    for (const n of names) {
      const i = headers.indexOf(n);
      if (i !== -1) return i;
    }
    return -1;
  }

  const headerRow = rows[0].map(c => c.toLowerCase().trim());
  const colIdx = {
    section:    findCol(headerRow, ['section']),
    task:       findCol(headerRow, ['task']),
    taskLabel:  findCol(headerRow, ['task label', 'label', 'task name']),
    start:      findCol(headerRow, ['start date', 'start']),
    end:        findCol(headerRow, ['end date', 'end']),
    completion: findCol(headerRow, ['completion', 'completion %', 'percent complete', 'progress']),
  };
  const hasHeader = Object.values(colIdx).some(i => i !== -1);
  const dataRows  = hasHeader ? rows.slice(1) : rows;

  const wsMap = new Map(); // section name → workstream object (preserves order)

  for (const row of dataRows) {
    const get = (idx, fallback = '') =>
      idx !== -1 && idx < row.length ? row[idx].trim() : fallback;

    // positional fallback only when no header was detected
    const section   = get(colIdx.section,   row[0]?.trim() ?? '');
    const task      = get(colIdx.task,      row[1]?.trim() ?? '');
    const taskLabel = get(colIdx.taskLabel, !hasHeader && row.length >= 5 ? row[2]?.trim() ?? '' : '');
    const rawStart  = get(colIdx.start,     !hasHeader ? (row.length >= 5 ? row[3]?.trim() ?? '' : row[2]?.trim() ?? '') : '');
    const rawEnd    = get(colIdx.end,       !hasHeader ? (row.length >= 5 ? row[4]?.trim() ?? '' : row[3]?.trim() ?? '') : '');
    const rawComp   = get(colIdx.completion, '');

    if (!section) continue;

    const displayName = taskLabel || task;
    if (!displayName) continue;

    const startDate = parseMonthYear(rawStart);
    const endDate   = parseMonthYear(rawEnd);
    if (!startDate || !endDate) continue;

    if (!wsMap.has(section)) {
      wsMap.set(section, { name: section, tasks: [] });
    }
    wsMap.get(section).tasks.push({
      name: displayName,
      startDate,
      endDate,
      completion: parseCompletion(rawComp),
    });
  }

  if (wsMap.size === 0) {
    throw new Error('No valid rows found. Check that dates use a recognised format, e.g. "Mar 2026", "March 2026", "Mar 26", "2026-03-15", "2026.03.15", or "20260315".');
  }

  return {
    title: 'Imported from CSV',
    timeScale: 'monthly',
    workstreams: Array.from(wsMap.values()),
  };
}

/**
 * Minimal RFC-4180-compatible CSV splitter.
 * Returns an array of rows, each row being an array of field strings.
 */
function splitCSV(text) {
  const rows = [];
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  let current = [];
  let inQuotes = false;
  let field = '';

  const pushField = () => { current.push(field); field = ''; };
  const pushRow = () => { if (current.length > 0) rows.push(current); current = []; };

  for (const line of lines) {
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"') {
          if (line[i + 1] === '"') { field += '"'; i++; } // escaped quote
          else inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          pushField();
        } else {
          field += ch;
        }
      }
    }
    if (inQuotes) {
      // newline inside a quoted field
      field += '\n';
    } else {
      pushField();
      pushRow();
    }
  }
  // flush last row if file doesn't end with newline
  if (field || current.length) { pushField(); pushRow(); }

  return rows;
}

/**
 * Serialize roadmap data to JSON string for save/load.
 */
export function serializeRoadmap(roadmapData) {
  return JSON.stringify(
    {
      ...roadmapData,
      workstreams: roadmapData.workstreams.map((ws) => ({
        ...ws,
        tasks: ws.tasks.map((t) => ({
          ...t,
          startDate: t.startDate.toISOString(),
          endDate: t.endDate.toISOString(),
        })),
      })),
    },
    null,
    2
  );
}

/**
 * Deserialize roadmap data from JSON string.
 * Supports both the new versioned format { schemaVersion, data, settings }
 * and the legacy flat format.
 */
export function deserializeRoadmap(json) {
  const parsed = JSON.parse(json);
  // New versioned format uses a `data` key; legacy format is flat
  const raw = parsed.schemaVersion ? parsed.data : parsed;
  return {
    ...raw,
    workstreams: raw.workstreams.map((ws) => ({
      ...ws,
      tasks: ws.tasks.map((t) => ({
        ...t,
        startDate: new Date(t.startDate),
        endDate: new Date(t.endDate),
        completion: t.completion ?? 0,
      })),
    })),
  };
}
