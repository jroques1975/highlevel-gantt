import React, { useState, useEffect, useImperativeHandle, forwardRef, useRef } from 'react';
import { format } from 'date-fns';
import { exportToPNG } from '../utils/exportUtils.js';

// ---------------------------------------------------------------------------
// Layout constants
// ---------------------------------------------------------------------------
const PAGE_W   = 1100;
const PAGE_H   = 760;
const MARGIN   = 24;
const COL_GAP  = 18;
const CARD_GAP = 16;
const HEADER_H = 86;   // title row + pct + progress bar (stacked)
const ROW_H    = 60;
const CARD_PAD = 12;

// Donut geometry
const DONUT_R  = 15;   // stroke-circle radius
const DONUT_SW = 7;    // stroke width
const DONUT_RIGHT_PAD = DONUT_R + DONUT_SW / 2 + 12; // cx offset from right card edge

// Color palette — calm, professional
const C_GREEN  = '#16A34A';
const C_ORANGE = '#F59E0B';
const C_TEXT   = '#111827';
const C_MUTED  = '#6B7280';
const C_BORDER = '#E5E7EB';
const C_PAGE   = '#F9FAFB';

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------
function wrapText(text, maxChars, maxLines = 2) {
  const words = text.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? current + ' ' + word : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (lines.length >= maxLines) break;
      current = word;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (lines.length === maxLines) {
    const last = lines[maxLines - 1];
    if (!text.endsWith(last.replace(/…$/, ''))) {
      lines[maxLines - 1] = last.replace(/\s?\S+$/, '…');
    }
  }
  return lines;
}

// ---------------------------------------------------------------------------
// Donut chart  (stroke-dasharray technique — clean, no arc math)
// ---------------------------------------------------------------------------
function DonutChart({ cx, cy, pct }) {
  const r = DONUT_R;
  const sw = DONUT_SW;
  const circ = 2 * Math.PI * r;
  const rounded = Math.round(pct);
  const greenLen = circ * (rounded / 100);

  return (
    <g>
      {/* Track — shows orange (remaining) */}
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={C_ORANGE} strokeWidth={sw} />
      {/* Completed arc — green, starting from top */}
      {rounded > 0 && rounded < 100 && (
        <circle
          cx={cx} cy={cy} r={r}
          fill="none"
          stroke={C_GREEN}
          strokeWidth={sw}
          strokeDasharray={`${greenLen.toFixed(2)} ${circ.toFixed(2)}`}
          strokeLinecap="butt"
          transform={`rotate(-90 ${cx} ${cy})`}
        />
      )}
      {/* Full circle cases */}
      {rounded >= 100 && (
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={C_GREEN} strokeWidth={sw} />
      )}
      {rounded <= 0 && (
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={C_ORANGE} strokeWidth={sw} />
      )}
      {/* Center % label */}
      <text
        x={cx} y={cy}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={8.5}
        fontWeight="700"
        fill={C_TEXT}
        fontFamily="sans-serif"
      >
        {rounded}%
      </text>
    </g>
  );
}

// ---------------------------------------------------------------------------
// Section card
// ---------------------------------------------------------------------------
function SectionCard({ section, x, y, cardW, uid }) {
  const tasks = section.tasks || [];
  const sectionPct = tasks.length
    ? Math.round(tasks.reduce((s, t) => s + (t.completion ?? 0), 0) / tasks.length)
    : 0;

  const cardH = HEADER_H + tasks.length * ROW_H + 2 * CARD_PAD;

  // Header: title chars available across full card width
  const titleChars = Math.max(14, Math.floor((cardW - 32) / 8));
  const titleLines = wrapText(section.name, titleChars, 1); // single line, truncate

  // Progress bar: full-width below the pct text
  const barX     = 16;
  const barW     = cardW - 32;
  const barH     = 8;
  const barFillW = Math.max(0, Math.min(barW, barW * sectionPct / 100));

  return (
    <g transform={`translate(${x},${y})`}>
      {/* Drop shadow */}
      <rect
        width={cardW} height={cardH}
        fill="white"
        stroke={C_BORDER} strokeWidth={1}
        rx={12}
        filter="url(#card-shadow)"
      />

      {/* ── Card Header ─────────────────────────────────── */}

      {/* Row 1: Section title — primary visual anchor */}
      <text
        x={16} y={32}
        fontSize={16} fontWeight="600"
        fill={C_TEXT} fontFamily="sans-serif"
      >
        {titleLines[0]}
      </text>

      {/* Row 2 left: Percentage */}
      <text
        x={16} y={63}
        fontSize={24} fontWeight="700"
        fill={C_GREEN} fontFamily="sans-serif"
      >
        {sectionPct}%
      </text>

      {/* Row 2: Progress bar — below pct, 8px gap */}
      {/* Track */}
      <rect x={barX} y={71} width={barW} height={barH} fill={C_BORDER} rx={4} />
      {/* Fill */}
      {barFillW > 0 && (
        <rect x={barX} y={71} width={barFillW} height={barH} fill={C_GREEN} rx={4} />
      )}

      {/* Header / body divider (hairline) */}
      <line
        x1={0} y1={HEADER_H}
        x2={cardW} y2={HEADER_H}
        stroke={C_BORDER} strokeWidth={0.5}
      />

      {/* ── Task rows ───────────────────────────────────── */}
      {tasks.map((task, i) => {
        const rowY    = HEADER_H + CARD_PAD + i * ROW_H;
        const dateStr = task.endDate ? format(new Date(task.endDate), 'MM/dd/yyyy') : '';
        const pieCx   = cardW - DONUT_RIGHT_PAD;
        const pieCy   = rowY + ROW_H / 2;

        // Date sits between name and donut
        const dateRightX = pieCx - DONUT_R - DONUT_SW / 2 - 8;

        // Name gets remaining space
        const nameChars = Math.max(10, Math.floor((dateRightX - 60 - 16) / 6.5));
        const taskLines = wrapText(task.name, nameChars, 2);

        // Vertical centering for 1-line vs 2-line names
        const lineCount  = taskLines.length;
        const nameStartY = lineCount === 1
          ? rowY + ROW_H / 2 - 5
          : rowY + ROW_H / 2 - 10;

        return (
          <g key={i}>
            {/* Light row separator (skip first) */}
            {i > 0 && (
              <line
                x1={16} y1={rowY}
                x2={cardW - 16} y2={rowY}
                stroke="#F3F4F6" strokeWidth={0.5}
              />
            )}

            {/* Task name */}
            {taskLines.map((line, li) => (
              <text
                key={li}
                x={16}
                y={nameStartY + li * 15}
                fontSize={11.5}
                fontWeight="500"
                fill={C_TEXT}
                fontFamily="sans-serif"
              >
                {line}
              </text>
            ))}

            {/* Due date — right-aligned before donut */}
            <text
              x={dateRightX}
              y={pieCy}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={10.5}
              fill={C_MUTED}
              fontFamily="sans-serif"
            >
              {dateStr}
            </text>

            {/* Donut chart */}
            <DonutChart cx={pieCx} cy={pieCy} pct={task.completion ?? 0} />
          </g>
        );
      })}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Layout computation  (unchanged — data logic only)
// ---------------------------------------------------------------------------
function computeLayout(workstreams, columns) {
  const cardW = (PAGE_W - 2 * MARGIN - (columns - 1) * COL_GAP) / columns;
  const colX  = Array.from({ length: columns }, (_, i) => MARGIN + i * (cardW + COL_GAP));

  const pages = [];
  let pageCards = [];
  const colY = Array(columns).fill(MARGIN);

  const newPage = () => {
    if (pageCards.length) pages.push(pageCards);
    pageCards = [];
    colY.fill(MARGIN);
  };

  for (const ws of workstreams) {
    const cardH = HEADER_H + ws.tasks.length * ROW_H + 2 * CARD_PAD;
    let placed = false;
    for (let col = 0; col < columns; col++) {
      if (colY[col] + cardH <= PAGE_H - MARGIN) {
        pageCards.push({ section: ws, x: colX[col], y: colY[col], cardW, cardH });
        colY[col] += cardH + CARD_GAP;
        placed = true;
        break;
      }
    }
    if (!placed) {
      newPage();
      pageCards.push({ section: ws, x: colX[0], y: colY[0], cardW, cardH });
      colY[0] += cardH + CARD_GAP;
    }
  }
  if (pageCards.length) pages.push(pageCards);
  return pages;
}

// ---------------------------------------------------------------------------
// SVG export helpers  (unchanged)
// ---------------------------------------------------------------------------
function serializeSvgWithBg(svgEl) {
  const clone = svgEl.cloneNode(true);
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg.setAttribute('width', PAGE_W);
  bg.setAttribute('height', PAGE_H);
  bg.setAttribute('fill', 'white');
  clone.insertBefore(bg, clone.firstChild);
  return new XMLSerializer().serializeToString(clone);
}

async function downloadSvg(svgEl, filename) {
  const data = serializeSvgWithBg(svgEl);
  const blob = new Blob([data], { type: 'image/svg+xml' });
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: filename,
  });
  a.click();
  URL.revokeObjectURL(a.href);
}

// ---------------------------------------------------------------------------
// ScorecardView  (forwardRef → imperative export API — unchanged)
// ---------------------------------------------------------------------------
const ScorecardView = forwardRef(function ScorecardView(
  { roadmapData, columns = 3, onTotalPagesChange },
  ref
) {
  const svgRef = useRef(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [exportPage, setExportPage] = useState(null);

  const workstreams = roadmapData?.workstreams || [];
  const pages       = computeLayout(workstreams, columns);
  const totalPages  = Math.max(1, pages.length);

  useEffect(() => { onTotalPagesChange?.(totalPages); }, [totalPages, onTotalPagesChange]);

  useEffect(() => {
    if (currentPage >= totalPages) setCurrentPage(Math.max(0, totalPages - 1));
  }, [totalPages, currentPage]);

  useImperativeHandle(ref, () => ({
    getTotalPages: () => totalPages,
    exportAllPNG: async () => {
      for (let i = 0; i < totalPages; i++) {
        setExportPage(i);
        await new Promise(r => setTimeout(r, 80));
        if (svgRef.current) await exportToPNG(svgRef.current, `scorecard-page-${i + 1}.png`);
      }
      setExportPage(null);
    },
    exportAllSVG: async () => {
      for (let i = 0; i < totalPages; i++) {
        setExportPage(i);
        await new Promise(r => setTimeout(r, 80));
        if (svgRef.current) await downloadSvg(svgRef.current, `scorecard-page-${i + 1}.svg`);
      }
      setExportPage(null);
    },
  }), [totalPages]);

  const renderIndex = exportPage !== null ? exportPage : currentPage;
  const pageCards   = pages[renderIndex] || [];

  if (!roadmapData || workstreams.length === 0) {
    return (
      <div className="chart-empty">
        <p>No roadmap data yet. Enter data in the Input tab and click Parse.</p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      {/* Page navigation */}
      {totalPages > 1 && exportPage === null && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '6px 12px', flexShrink: 0,
          borderBottom: `1px solid ${C_BORDER}`,
        }}>
          <button
            className="btn btn-ghost btn-sm"
            disabled={currentPage === 0}
            onClick={() => setCurrentPage(p => p - 1)}
          >← Prev</button>
          <span style={{ fontSize: 12, color: C_MUTED }}>
            Page {currentPage + 1} / {totalPages}
          </span>
          <button
            className="btn btn-ghost btn-sm"
            disabled={currentPage === totalPages - 1}
            onClick={() => setCurrentPage(p => p + 1)}
          >Next →</button>
        </div>
      )}

      {/* SVG canvas */}
      <div style={{ flex: 1, overflow: 'auto', padding: '8px 0 12px' }}>
        <svg
          ref={svgRef}
          xmlns="http://www.w3.org/2000/svg"
          viewBox={`0 0 ${PAGE_W} ${PAGE_H}`}
          width={PAGE_W}
          height={PAGE_H}
          style={{ display: 'block', background: C_PAGE }}
        >
          <defs>
            {/* Subtle card drop-shadow */}
            <filter id="card-shadow" x="-4%" y="-4%" width="108%" height="116%">
              <feDropShadow
                dx="0" dy="1" stdDeviation="2"
                floodColor="#000000" floodOpacity="0.07"
              />
            </filter>
          </defs>

          {pageCards.map((card, i) => (
            <SectionCard
              key={`${renderIndex}-${i}`}
              section={card.section}
              x={card.x}
              y={card.y}
              cardW={card.cardW}
              uid={`${renderIndex}-${i}`}
            />
          ))}
        </svg>
      </div>
    </div>
  );
});

export default ScorecardView;
