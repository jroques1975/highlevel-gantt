/**
 * Org Chart parser, serializer, and validator.
 * Completely separate from the Gantt/roadmap data model.
 *
 * Text format:
 *   Title: My Org Chart
 *   Chart Type: Org
 *
 *   People:
 *   - id | Name | Title | Department | managerId (or NONE) | dottedLineManagerIds (or NONE, semicolon-separated)
 */

// ── Private helpers ───────────────────────────────────────────────────────────

/** Parse a raw dotted-manager string like "cio;cfo" into a de-duped id array. */
function parseDottedIds(raw) {
  if (!raw || raw.trim().toUpperCase() === 'NONE') return [];
  return [...new Set(raw.split(';').map((s) => s.trim()).filter(Boolean))];
}

// ── Text parser ───────────────────────────────────────────────────────────────

/**
 * Parse org chart text into a data object.
 * @param {string} text
 * @returns {{ chartType: 'org_chart', title: string, people: Array }}
 */
export function parseOrgText(text) {
  const lines = text.split('\n');
  const result = {
    chartType: 'org_chart',
    title: 'Untitled Org Chart',
    people: [],
  };

  let inPeople = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (/^title\s*:/i.test(line)) {
      result.title = line.replace(/^title\s*:\s*/i, '').trim();
      continue;
    }

    if (/^chart\s*type\s*:/i.test(line)) continue; // recognized, skip

    if (/^people\s*:/i.test(line)) {
      inPeople = true;
      continue;
    }

    if (!inPeople) continue;

    if (line.startsWith('-')) {
      const body = line.slice(1).trim();
      const parts = body.split('|').map((p) => p.trim());
      if (parts.length < 5) continue; // skip malformed lines silently

      const [id, name, title, department, rawManager, rawDotted = ''] = parts;
      const managerId = rawManager.toUpperCase() === 'NONE' ? null : rawManager;
      const dottedLineManagerIds = parseDottedIds(rawDotted);
      result.people.push({ id, name, title, department, managerId, dottedLineManagerIds });
    }
  }

  return result;
}

// ── Validator ─────────────────────────────────────────────────────────────────

/**
 * Validate org chart data. Returns an array of error strings (empty = valid).
 * @param {{ people: Array }} data
 * @returns {string[]}
 */
export function validateOrgData(data) {
  const errors = [];
  const people = data.people || [];

  if (people.length === 0) {
    errors.push('No people found. Add at least one person under "People:".');
    return errors;
  }

  const ids = new Set();

  for (const p of people) {
    if (!p.id) { errors.push('A person entry is missing an id.'); continue; }
    if (ids.has(p.id)) errors.push(`Duplicate id: "${p.id}"`);
    ids.add(p.id);
    if (!p.name) errors.push(`Person "${p.id}" is missing a name.`);
    if (!p.title) errors.push(`Person "${p.id}" is missing a title.`);
    if (!p.department) errors.push(`Person "${p.id}" is missing a department.`);
    if (p.managerId === p.id) errors.push(`Person "${p.id}" references themselves as manager.`);
  }

  // Validate solid manager references
  for (const p of people) {
    if (p.managerId !== null && !ids.has(p.managerId)) {
      errors.push(`Person "${p.id}" references unknown managerId "${p.managerId}".`);
    }
  }

  // Validate dotted-line manager references
  for (const p of people) {
    for (const did of p.dottedLineManagerIds || []) {
      if (did === p.id) {
        errors.push(`Person "${p.id}" references themselves as a dotted-line manager.`);
      } else if (!ids.has(did)) {
        errors.push(`Person "${p.id}" references unknown dottedLineManagerId "${did}".`);
      }
    }
  }

  // Detect management cycles (walk upward via managerId)
  const cycleDetected = new Set();
  for (const p of people) {
    if (cycleDetected.has(p.id)) continue;
    const seen = new Set();
    let current = p.id;
    while (current !== null) {
      if (seen.has(current)) {
        errors.push(`A management cycle was detected involving "${current}".`);
        cycleDetected.add(current);
        break;
      }
      seen.add(current);
      const node = people.find((x) => x.id === current);
      current = node?.managerId ?? null;
    }
  }

  // Must have at least one root
  const roots = people.filter((p) => p.managerId === null);
  if (roots.length === 0) {
    errors.push('No top-level person found. At least one person must have managerId NONE.');
  }

  return errors;
}

// ── Serialization ─────────────────────────────────────────────────────────────

/**
 * Serialize org chart data object to JSON string.
 */
export function serializeOrgChart(data) {
  return JSON.stringify({ chartType: 'org_chart', ...data }, null, 2);
}

/**
 * Deserialize org chart from JSON string.
 * Throws if the JSON is not a valid org chart.
 * Backward-compatible: people without dottedLineManagerIds get an empty array.
 */
export function deserializeOrgChart(json) {
  const parsed = JSON.parse(json);
  if (parsed.chartType !== 'org_chart') {
    throw new Error(
      'This JSON file is a Gantt chart, not an Org Chart. Switch to Gantt mode to open it.'
    );
  }
  // Back-compat: ensure every person has the dotted field
  if (parsed.people) {
    parsed.people = parsed.people.map((p) => ({
      ...p,
      dottedLineManagerIds: p.dottedLineManagerIds ?? [],
    }));
  }
  return parsed;
}

// ── Template download ─────────────────────────────────────────────────────────

const SAMPLE_ROWS = [
  { id: 'ceo',  Name: 'Maria Lopez',    Title: 'Chief Executive Officer',   Department: 'Executive',        managerId: 'NONE', dottedLineManagerIds: 'NONE' },
  { id: 'cfo',  Name: 'Daniel Reed',    Title: 'Chief Financial Officer',   Department: 'Finance',          managerId: 'ceo',  dottedLineManagerIds: 'NONE' },
  { id: 'cio',  Name: 'Sarah Kim',      Title: 'Chief Information Officer', Department: 'IT',               managerId: 'ceo',  dottedLineManagerIds: 'NONE' },
  { id: 'pm1',  Name: 'Ana Rivera',     Title: 'Program Manager',           Department: 'Transformation',   managerId: 'cfo',  dottedLineManagerIds: 'cio'  },
  { id: 'ba1',  Name: 'James Patel',    Title: 'Business Analyst',          Department: 'Transformation',   managerId: 'pm1',  dottedLineManagerIds: 'cfo;cio' },
];

const CSV_HEADERS = ['id', 'Name', 'Title', 'Department', 'managerId', 'dottedLineManagerIds'];

/** Download a blank (with sample rows) CSV template. */
export function downloadOrgCsvTemplate() {
  const lines = [CSV_HEADERS.join(',')];
  for (const row of SAMPLE_ROWS) {
    lines.push(CSV_HEADERS.map((h) => row[h]).join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'org-chart-template.csv';
  a.click();
  URL.revokeObjectURL(url);
}

// ── CSV import ────────────────────────────────────────────────────────────────

/**
 * Parse an array of plain row objects (from CSV) into org chart people.
 * Columns are matched case-insensitively.
 * Returns { people, errors } — errors are row-indexed strings.
 */
export function parseOrgRows(rows) {
  const errors = [];
  const people = [];
  const seenIds = new Set();

  const col = (row, ...keys) => {
    for (const k of keys) {
      const found = Object.keys(row).find((rk) => rk.trim().toLowerCase() === k.toLowerCase());
      if (found !== undefined && row[found] !== undefined && row[found] !== '') {
        return String(row[found]).trim();
      }
    }
    return '';
  };

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNum = i + 2; // row 1 is the header

    const id              = col(row, 'id');
    const name            = col(row, 'Name', 'name');
    const title           = col(row, 'Title', 'title');
    const department      = col(row, 'Department', 'department');
    const rawManager      = col(row, 'managerId', 'manager_id', 'managerid', 'ManagerId');
    const rawDotted       = col(row, 'dottedLineManagerIds', 'dottedlinemanagerids', 'dotted_line_manager_ids', 'dottedLineManagerId');

    if (!id) {
      errors.push(`Row ${rowNum}: id is required`);
      continue;
    }
    if (!name) {
      errors.push(`Row ${rowNum}: Name is required`);
    }
    if (seenIds.has(id)) {
      errors.push(`Row ${rowNum}: duplicate id '${id}'`);
      continue;
    }
    seenIds.add(id);

    const managerId = !rawManager || rawManager.toUpperCase() === 'NONE' ? null : rawManager;
    const dottedLineManagerIds = parseDottedIds(rawDotted);

    if (managerId !== null && managerId === id) {
      errors.push(`Row ${rowNum}: id '${id}' references itself as manager`);
    }
    for (const did of dottedLineManagerIds) {
      if (did === id) {
        errors.push(`Row ${rowNum}: person cannot have themselves as a dotted-line manager`);
      }
    }

    people.push({ id, name, title, department, managerId, dottedLineManagerIds });
  }

  // Cross-validate all manager references after all rows are read
  const allIds = new Set(people.map((p) => p.id));
  people.forEach((p, i) => {
    const rowNum = i + 2;
    if (p.managerId !== null && !allIds.has(p.managerId)) {
      errors.push(`Row ${rowNum}: managerId '${p.managerId}' does not match any id`);
    }
    for (const did of p.dottedLineManagerIds) {
      if (!allIds.has(did)) {
        errors.push(`Row ${rowNum}: dottedLineManagerId '${did}' does not match any id`);
      }
    }
  });

  return { people, errors };
}

/**
 * Read a .csv File and return Promise<{ data, errors }>.
 */
export async function importOrgFile(file, title = 'Org Chart') {
  const ext = file.name.split('.').pop().toLowerCase();

  if (ext !== 'csv') {
    throw new Error(`Unsupported file type: .${ext}. Use .csv.`);
  }

  const text = await file.text();
  const rows = _parseCsvToRows(text);

  if (!rows || rows.length === 0) {
    return { data: null, errors: ['File is empty or has no data rows.'] };
  }

  const { people, errors } = parseOrgRows(rows);

  if (people.length === 0) {
    return { data: null, errors: errors.length ? errors : ['No valid rows found in file.'] };
  }

  return { data: { chartType: 'org_chart', title, people }, errors };
}

// ── Private CSV helpers ───────────────────────────────────────────────────────

function _parseCsvToRows(text) {
  const lines = text.split(/\r?\n/);
  const nonEmpty = lines.filter((l) => l.trim());
  if (nonEmpty.length < 2) return [];

  const headers = _parseCsvLine(nonEmpty[0]);
  const rows = [];
  for (let i = 1; i < nonEmpty.length; i++) {
    const values = _parseCsvLine(nonEmpty[i]);
    const obj = {};
    headers.forEach((h, idx) => { obj[h.trim()] = (values[idx] ?? '').trim(); });
    rows.push(obj);
  }
  return rows;
}

function _parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { current += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

// ── Text serialization ────────────────────────────────────────────────────────

/**
 * Convert org chart data back to the text input format.
 */
export function orgChartToText(data) {
  const lines = [];
  lines.push(`Title: ${data.title}`);
  lines.push('Chart Type: Org');
  lines.push('');
  lines.push('People:');
  for (const p of data.people) {
    const mgr = p.managerId === null ? 'NONE' : p.managerId;
    const dotted = (p.dottedLineManagerIds || []).length > 0
      ? p.dottedLineManagerIds.join(';')
      : 'NONE';
    lines.push(`- ${p.id} | ${p.name} | ${p.title} | ${p.department} | ${mgr} | ${dotted}`);
  }
  return lines.join('\n');
}
