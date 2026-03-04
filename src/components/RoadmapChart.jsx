import React, { useRef, useState, useCallback, useEffect } from 'react';
import { format } from 'date-fns';
import {
  dateToX,
  xToDate,
  getTicks,
  formatTickLabel,
  formatTickLabelRelative,
  packTasksIntoRows,
  formatWAHDate,
} from '../utils/dateUtils.js';

// ---------------------------------------------------------------------------
// Layout constants
// ---------------------------------------------------------------------------
const DEFAULT_LABEL_WIDTH    = 190;
const DEFAULT_TASK_COL_WIDTH = 160;
const MIN_COL_WIDTH          = 140;
const MAX_COL_WIDTH          = 500;

const HEADER_HEIGHT   = 44;
const TITLE_HEIGHT    = 38;
const ROW_HEIGHT      = 28;
const WS_PADDING_V    = 8;
const BAR_HEIGHT      = 20;
const BAR_RADIUS      = 6;
const PROGRESS_OFFSET = 3;
const PROGRESS_HEIGHT = 3;
const BAR_FONT_SIZE   = 10.5;
const LABEL_FONT_SIZE = 12;
const HEADER_FONT_SIZE = 10;
const TITLE_FONT_SIZE  = 17;
const TODAY_LINE_WIDTH = 2;
const SEPARATOR_COLOR  = '#e2e8f0';
const GRID_COLOR       = '#e5e7eb';

// ---------------------------------------------------------------------------
// Text-wrap helper (character-count approximation)
// ---------------------------------------------------------------------------
// maxLines: max lines before ellipsis truncation (Infinity = no limit)
function wrapText(text, maxWidth, fontSize, fontWeight = 'normal', maxLines = Infinity) {
  if (!text) return [''];
  if (maxWidth <= 20) return [text];
  const isBold = fontWeight === '600' || fontWeight === '700' || fontWeight === 'bold';
  const charWidth = fontSize * (isBold ? 0.62 : 0.56);
  const charsPerLine = Math.max(4, Math.floor(maxWidth / charWidth));

  const words = text.split(' ');
  const allLines = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (test.length > charsPerLine && current !== '') {
      allLines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) allLines.push(current);
  if (allLines.length === 0) return [''];

  if (maxLines === Infinity || allLines.length <= maxLines) return allLines;

  // Truncate to maxLines, ellipsize last line
  const result = allLines.slice(0, maxLines);
  const last = result[result.length - 1];
  result[result.length - 1] = last.slice(0, Math.max(1, charsPerLine - 1)) + '\u2026';
  return result;
}

// ---------------------------------------------------------------------------
// Color helpers
// ---------------------------------------------------------------------------
function darkenColor(hex, amount = 25) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h, s;
  let l = (max + min) / 2;

  if (max === min) {
    h = s = 0;
  } else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      default: h = ((r - g) / d + 4) / 6;
    }
  }

  l = Math.max(0, l - amount / 100);

  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };

  let r2, g2, b2;
  if (s === 0) {
    r2 = g2 = b2 = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r2 = hue2rgb(p, q, h + 1 / 3);
    g2 = hue2rgb(p, q, h);
    b2 = hue2rgb(p, q, h - 1 / 3);
  }

  const toHex = n => Math.round(n * 255).toString(16).padStart(2, '0');
  return `#${toHex(r2)}${toHex(g2)}${toHex(b2)}`;
}

export const DEFAULT_COLORS = [
  { bar: '#3b82f6', bg: '#eff6ff', text: '#fff' },
  { bar: '#10b981', bg: '#ecfdf5', text: '#fff' },
  { bar: '#8b5cf6', bg: '#f5f3ff', text: '#fff' },
  { bar: '#f59e0b', bg: '#fffbeb', text: '#fff' },
  { bar: '#ef4444', bg: '#fef2f2', text: '#fff' },
  { bar: '#06b6d4', bg: '#ecfeff', text: '#fff' },
  { bar: '#ec4899', bg: '#fdf2f8', text: '#fff' },
  { bar: '#84cc16', bg: '#f7fee7', text: '#1a2e05' },
];

// ---------------------------------------------------------------------------
// RoadmapChart
// ---------------------------------------------------------------------------
export default function RoadmapChart({
  roadmapData,
  timelineBounds,
  weAreHereDate,
  weAreHereColor,
  workstreamColors,
  showGrid,
  showBackground,
  rowHeight,
  onWeAreHereChange,
  svgRef: externalSvgRef,
  containerWidth,
  labelMode,
  timelineScale,
  timeLabelMode,
}) {
  const internalRef = useRef(null);
  const svgRef = externalSvgRef || internalRef;

  // WAH drag
  const [isDragging, setIsDragging]   = useState(false);
  const [hovering,   setHovering]     = useState(false);

  // Resizable column widths — persisted in localStorage
  const [labelWidth, setLabelWidth] = useState(() => {
    const v = localStorage.getItem('roadmap-label-width');
    return v ? Math.max(MIN_COL_WIDTH, Math.min(MAX_COL_WIDTH, Number(v))) : DEFAULT_LABEL_WIDTH;
  });
  const [customTaskColWidth, setCustomTaskColWidth] = useState(() => {
    const v = localStorage.getItem('roadmap-task-col-width');
    return v ? Math.max(MIN_COL_WIDTH, Math.min(MAX_COL_WIDTH, Number(v))) : DEFAULT_TASK_COL_WIDTH;
  });

  // Active resize column: null | 'label' | 'task'
  const [resizing, setResizing]           = useState(null);
  const [hoveringHandle, setHoveringHandle] = useState(null);
  // Ref holds start-of-drag values to avoid stale closures in the effect
  const resizeDragRef = useRef({ startX: 0, startWidth: 0, which: null });

  const effectiveRowHeight = rowHeight || ROW_HEIGHT;

  // ── Bail out early if no data ─────────────────────────────────────────────
  if (!roadmapData || !timelineBounds || roadmapData.workstreams.length === 0) {
    return (
      <div className="chart-empty">
        <p>Paste your roadmap text and click <strong>Parse</strong> to generate the chart.</p>
      </div>
    );
  }

  const { start: tlStart, end: tlEnd } = timelineBounds;
  const ticks = getTicks(tlStart, tlEnd, timelineScale || 'months');

  // ── Derived dimensions ────────────────────────────────────────────────────
  const totalWidth = Math.max(containerWidth || 900, 600);
  const taskColW   = labelMode === 'column' ? customTaskColWidth : 0;
  const chartWidth = totalWidth - labelWidth - taskColW;

  // ── Layout: per-workstream, per-row heights with text-wrap awareness ──────
  const wsLayouts = roadmapData.workstreams.map((ws) => {
    let taskRows, n, taskLines, rowHeights;

    if (labelMode === 'column') {
      // ── Column mode: one dedicated row per task (sequential order).
      //    This guarantees every label lands at a unique y — no overlap.
      n         = Math.max(ws.tasks.length, 1);
      taskRows  = ws.tasks.map((_, i) => i);   // task i → row i
      taskLines = ws.tasks.map((t) =>
        wrapText(t.name, taskColW - 12, BAR_FONT_SIZE, '500', 2)
      );
      // Each row is tall enough for its task's (max-2-line) label text
      rowHeights = ws.tasks.length > 0
        ? ws.tasks.map((_, i) => {
            const th = Math.ceil(taskLines[i].length * BAR_FONT_SIZE * 1.4) + 10;
            return Math.max(effectiveRowHeight, th);
          })
        : [effectiveRowHeight];
    } else {
      // ── Bar mode: horizontal packing to save vertical space (unchanged)
      const packed = packTasksIntoRows(ws.tasks);
      n         = Math.max(packed.numRows, 1);
      taskRows  = packed.taskRows;
      taskLines = ws.tasks.map(() => []);
      rowHeights = Array.from({ length: n }, () => effectiveRowHeight);
    }

    // Cumulative y-offsets: rowYOffsets[r] = start of row r relative to (lane_y + WS_PADDING_V)
    const rowYOffsets = rowHeights.reduce((acc, h) => {
      acc.push(acc[acc.length - 1] + h);
      return acc;
    }, [0]); // rowYOffsets[n] = total row area height

    // Workstream label wrapping (left-aligned, 8px pad each side)
    const wsLines    = wrapText(ws.name, labelWidth - 16, LABEL_FONT_SIZE, '600');
    const wsTextH    = Math.ceil(wsLines.length * LABEL_FONT_SIZE * 1.4);
    const wsMinLaneH = wsTextH + WS_PADDING_V * 2 + 8;

    const laneHeight = Math.max(rowYOffsets[n] + WS_PADDING_V * 2, wsMinLaneH);

    return { numRows: n, taskRows, rowHeights, rowYOffsets, laneHeight, wsLines, taskLines };
  });

  const totalHeight =
    TITLE_HEIGHT +
    HEADER_HEIGHT +
    wsLayouts.reduce((sum, l) => sum + l.laneHeight, 0) +
    4;

  // ── Date → x coordinate ───────────────────────────────────────────────────
  const dx = (date) => labelWidth + taskColW + dateToX(date, tlStart, tlEnd, chartWidth);

  // ── Clamped bar coords (null if fully outside view window) ───────────────
  const getBarCoords = (task) => {
    const s = task.startDate < tlStart ? tlStart : task.startDate;
    const e = task.endDate   > tlEnd   ? tlEnd   : task.endDate;
    if (s >= tlEnd || e <= tlStart) return null;
    const x1 = dx(s), x2 = dx(e);
    return { x1, x2, bw: Math.max(2, x2 - x1) };
  };

  // ── Resize start handler ──────────────────────────────────────────────────
  const handleResizeStart = useCallback((which, e) => {
    e.preventDefault();
    e.stopPropagation();
    resizeDragRef.current = {
      startX:     e.clientX,
      startWidth: which === 'label' ? labelWidth : customTaskColWidth,
      which,
    };
    setResizing(which);
  }, [labelWidth, customTaskColWidth]);

  // ── WAH drag start ────────────────────────────────────────────────────────
  const handleMouseDown = useCallback((e) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  // ── SVG x from mouse event (accounts for SVG scaling) ────────────────────
  const svgXFromEvent = useCallback((e) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const scaleX = totalWidth / rect.width;
    const rawX   = (e.clientX - rect.left) * scaleX;
    return Math.max(labelWidth + taskColW, Math.min(totalWidth, rawX));
  }, [svgRef, totalWidth, labelWidth, taskColW]);

  // ── Window listeners: WAH drag ────────────────────────────────────────────
  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e) => {
      const svgX = svgXFromEvent(e);
      if (svgX === null) return;
      const newDate = xToDate(svgX - labelWidth - taskColW, tlStart, tlEnd, chartWidth);
      onWeAreHereChange?.(newDate);
    };
    const onUp = () => setIsDragging(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup',   onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup',   onUp);
    };
  }, [isDragging, svgXFromEvent, labelWidth, taskColW, tlStart, tlEnd, chartWidth, onWeAreHereChange]);

  // ── Window listeners: column resize ──────────────────────────────────────
  useEffect(() => {
    if (!resizing) return;
    document.body.style.cursor     = 'col-resize';
    document.body.style.userSelect = 'none';
    const onMove = (e) => {
      const { startX, startWidth, which } = resizeDragRef.current;
      const newW = Math.max(MIN_COL_WIDTH, Math.min(MAX_COL_WIDTH, startWidth + e.clientX - startX));
      if (which === 'label') {
        setLabelWidth(newW);
        localStorage.setItem('roadmap-label-width', newW);
      } else {
        setCustomTaskColWidth(newW);
        localStorage.setItem('roadmap-task-col-width', newW);
      }
    };
    const onUp = () => setResizing(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup',   onUp);
    return () => {
      document.body.style.cursor     = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup',   onUp);
    };
  }, [resizing]);

  // ── Render helpers ────────────────────────────────────────────────────────
  const getWSColor = (ws, index) =>
    workstreamColors?.[ws.name] || DEFAULT_COLORS[index % DEFAULT_COLORS.length];

  // Build y-offset per workstream
  let currentY = TITLE_HEIGHT + HEADER_HEIGHT;
  const wsRows = roadmapData.workstreams.map((ws, wsIdx) => {
    const layout = wsLayouts[wsIdx];
    const y = currentY;
    currentY += layout.laneHeight;
    return { ws, wsIdx, layout, y };
  });

  const wahX    = weAreHereDate ? dx(weAreHereDate) : null;
  const wahLabel = weAreHereDate ? formatWAHDate(weAreHereDate) : '';

  // Line heights for text rendering
  const wsLineH   = LABEL_FONT_SIZE * 1.4;
  const taskLineH = BAR_FONT_SIZE   * 1.4;

  return (
    <svg
      ref={svgRef}
      width={totalWidth}
      height={totalHeight}
      viewBox={`0 0 ${totalWidth} ${totalHeight}`}
      style={{
        display: 'block',
        fontFamily: 'Inter, Arial, sans-serif',
        cursor: isDragging ? 'ew-resize' : 'default',
      }}
    >
      {/* ── Defs: clip paths ─────────────────────────────────────────────── */}
      <defs>
        {wsRows.map(({ ws, wsIdx, layout, y }) =>
          ws.tasks.map((task, tIdx) => {
            const coords = getBarCoords(task);
            if (!coords) return null;
            const { x1, bw } = coords;
            const row    = layout.taskRows[tIdx];
            const rowYOff = layout.rowYOffsets[row];
            const rowH   = layout.rowHeights[row];
            const by     = y + WS_PADDING_V + rowYOff + (rowH - BAR_HEIGHT) / 2;
            return (
              <clipPath key={`clip-${wsIdx}-${tIdx}`} id={`clip-${wsIdx}-${tIdx}`}>
                <rect x={x1 + 3} y={by} width={Math.max(0, bw - 6)} height={BAR_HEIGHT} />
              </clipPath>
            );
          })
        )}
        {labelMode === 'column' && (
          <clipPath id="task-col-clip">
            <rect x={labelWidth} y={0} width={taskColW - 6} height={totalHeight} />
          </clipPath>
        )}
      </defs>

      {/* ── White background ─────────────────────────────────────────────── */}
      <rect width={totalWidth} height={totalHeight} fill="white" />

      {/* ── Title ────────────────────────────────────────────────────────── */}
      <text
        x={totalWidth / 2} y={TITLE_HEIGHT / 2 + 7}
        textAnchor="middle" fontSize={TITLE_FONT_SIZE} fontWeight="700" fill="#1e293b"
      >
        {roadmapData.title}
      </text>

      {/* ── Timeline header background ────────────────────────────────────── */}
      <rect x={labelWidth + taskColW} y={TITLE_HEIGHT} width={chartWidth} height={HEADER_HEIGHT} fill="#f8fafc" />
      <line x1={labelWidth} y1={TITLE_HEIGHT}              x2={totalWidth} y2={TITLE_HEIGHT}              stroke={SEPARATOR_COLOR} />
      <line x1={labelWidth} y1={TITLE_HEIGHT + HEADER_HEIGHT} x2={totalWidth} y2={TITLE_HEIGHT + HEADER_HEIGHT} stroke={SEPARATOR_COLOR} />

      {/* ── Tick labels + vertical grid lines ────────────────────────────── */}
      {ticks.map((tick, i) => {
        const x     = dx(tick);
        const nextX = ticks[i + 1] ? dx(ticks[i + 1]) : labelWidth + taskColW + chartWidth;
        const cellW = nextX - x;
        const label = timeLabelMode && timeLabelMode !== 'calendar'
          ? formatTickLabelRelative(i, timelineScale || 'months')
          : formatTickLabel(tick, i, timelineScale || 'months', ticks[i - 1]);
        return (
          <g key={i}>
            {i % 2 === 1 && (
              <rect x={x} y={TITLE_HEIGHT} width={cellW} height={HEADER_HEIGHT} fill="#f1f5f9" />
            )}
            {cellW >= 20 && (
              <text
                x={x + cellW / 2} y={TITLE_HEIGHT + HEADER_HEIGHT / 2 + 4}
                textAnchor="middle" fontSize={HEADER_FONT_SIZE} fontWeight="500" fill="#64748b"
              >
                {label}
              </text>
            )}
            {showGrid && (
              <line x1={x} y1={TITLE_HEIGHT} x2={x} y2={totalHeight} stroke={GRID_COLOR} strokeWidth={1} />
            )}
          </g>
        );
      })}
      {showGrid && (
        <line x1={totalWidth} y1={TITLE_HEIGHT} x2={totalWidth} y2={totalHeight} stroke={GRID_COLOR} strokeWidth={1} />
      )}

      {/* ── Workstream column header ──────────────────────────────────────── */}
      <rect x={0} y={TITLE_HEIGHT} width={labelWidth} height={HEADER_HEIGHT} fill="#f8fafc" />
      <text
        x={labelWidth / 2} y={TITLE_HEIGHT + HEADER_HEIGHT / 2 + 4}
        textAnchor="middle" fontSize={HEADER_FONT_SIZE} fontWeight="600" fill="#64748b"
      >
        WORKSTREAM
      </text>
      {/* Separator */}
      <line x1={labelWidth} y1={TITLE_HEIGHT} x2={labelWidth} y2={totalHeight} stroke={SEPARATOR_COLOR} strokeWidth={1} />

      {/* ── Workstream column resize handle ───────────────────────────────── */}
      <line
        x1={labelWidth - 0.5} y1={TITLE_HEIGHT + 10}
        x2={labelWidth - 0.5} y2={TITLE_HEIGHT + HEADER_HEIGHT - 10}
        stroke={hoveringHandle === 'label' || resizing === 'label' ? '#475569' : '#cbd5e1'}
        strokeWidth={3} strokeLinecap="round"
        style={{ pointerEvents: 'none' }}
      />
      <rect
        x={labelWidth - 5} y={TITLE_HEIGHT} width={10} height={HEADER_HEIGHT}
        fill="transparent" style={{ cursor: 'col-resize' }}
        onMouseDown={(e) => handleResizeStart('label', e)}
        onMouseEnter={() => setHoveringHandle('label')}
        onMouseLeave={() => setHoveringHandle(null)}
      />

      {/* ── Task column header + resize handle (conditional) ─────────────── */}
      {labelMode === 'column' && (
        <>
          <rect x={labelWidth} y={TITLE_HEIGHT} width={taskColW} height={HEADER_HEIGHT} fill="#f8fafc" />
          <text
            x={labelWidth + taskColW / 2} y={TITLE_HEIGHT + HEADER_HEIGHT / 2 + 4}
            textAnchor="middle" fontSize={HEADER_FONT_SIZE} fontWeight="600" fill="#64748b"
          >
            TASK
          </text>
          {/* Separator */}
          <line x1={labelWidth + taskColW} y1={TITLE_HEIGHT} x2={labelWidth + taskColW} y2={totalHeight} stroke={SEPARATOR_COLOR} strokeWidth={1} />
          {/* Grip */}
          <line
            x1={labelWidth + taskColW - 0.5} y1={TITLE_HEIGHT + 10}
            x2={labelWidth + taskColW - 0.5} y2={TITLE_HEIGHT + HEADER_HEIGHT - 10}
            stroke={hoveringHandle === 'task' || resizing === 'task' ? '#475569' : '#cbd5e1'}
            strokeWidth={3} strokeLinecap="round"
            style={{ pointerEvents: 'none' }}
          />
          <rect
            x={labelWidth + taskColW - 5} y={TITLE_HEIGHT} width={10} height={HEADER_HEIGHT}
            fill="transparent" style={{ cursor: 'col-resize' }}
            onMouseDown={(e) => handleResizeStart('task', e)}
            onMouseEnter={() => setHoveringHandle('task')}
            onMouseLeave={() => setHoveringHandle(null)}
          />
        </>
      )}

      {/* ── Workstream lanes ──────────────────────────────────────────────── */}
      {wsRows.map(({ ws, wsIdx, layout, y }) => {
        const color = getWSColor(ws, wsIdx);
        const { laneHeight, wsLines, taskLines, rowHeights, rowYOffsets, numRows, taskRows } = layout;

        // Vertically centre the wrapped workstream label within the lane
        const wsTotalTextH = wsLines.length * wsLineH;
        const wsTextStartY = y + laneHeight / 2 - wsTotalTextH / 2 + LABEL_FONT_SIZE * 0.82;

        return (
          <g key={wsIdx}>
            {/* Lane background (chart area only) */}
            {showBackground && (
              <rect x={labelWidth + taskColW} y={y} width={chartWidth} height={laneHeight} fill={color.bg} />
            )}

            {/* Workstream label area background */}
            <rect x={0} y={y} width={labelWidth} height={laneHeight} fill={color.bg} opacity={0.6} />

            {/* Workstream label — left-aligned, wrapped */}
            <text
              x={8} y={wsTextStartY}
              textAnchor="start" fontSize={LABEL_FONT_SIZE} fontWeight="600" fill="#1e293b"
            >
              {wsLines.map((line, li) => (
                <tspan key={li} x={8} dy={li === 0 ? 0 : wsLineH}>{line}</tspan>
              ))}
            </text>

            {/* Lane bottom separator */}
            <line x1={0} y1={y + laneHeight} x2={totalWidth} y2={y + laneHeight} stroke={SEPARATOR_COLOR} strokeWidth={1} />

            {/* Sub-row dashed separators (variable heights) */}
            {showGrid && numRows > 1 &&
              Array.from({ length: numRows - 1 }, (_, r) => (
                <line
                  key={r}
                  x1={labelWidth + taskColW} y1={y + WS_PADDING_V + rowYOffsets[r + 1]}
                  x2={totalWidth}            y2={y + WS_PADDING_V + rowYOffsets[r + 1]}
                  stroke={GRID_COLOR} strokeWidth={0.5} strokeDasharray="4,4"
                />
              ))
            }

            {/* Task column: wrapped task names (one per dedicated row) */}
            {labelMode === 'column' && ws.tasks.map((task, tIdx) => {
              const row      = taskRows[tIdx];   // == tIdx in column mode
              const rowYOff  = rowYOffsets[row];
              const rowH     = rowHeights[row];
              const lines    = taskLines[tIdx];
              const totalTH  = lines.length * taskLineH;
              // Vertically centre text block within its dedicated row
              const textStartY = y + WS_PADDING_V + rowYOff + rowH / 2 - totalTH / 2 + BAR_FONT_SIZE * 0.82;
              const isTruncated = lines[lines.length - 1]?.endsWith('\u2026');
              return (
                <text
                  key={tIdx}
                  x={labelWidth + 6} y={textStartY}
                  textAnchor="start" fontSize={BAR_FONT_SIZE} fontWeight="500" fill="#374151"
                  clipPath="url(#task-col-clip)"
                >
                  {/* Tooltip: always show full name (browser renders as hover title) */}
                  <title>{task.name}</title>
                  {lines.map((line, li) => (
                    <tspan key={li} x={labelWidth + 6} dy={li === 0 ? 0 : taskLineH}>{line}</tspan>
                  ))}
                </text>
              );
            })}

            {/* Task bars */}
            {ws.tasks.map((task, tIdx) => {
              const coords = getBarCoords(task);
              if (!coords) return null;
              const { x1, x2, bw } = coords;
              const row     = taskRows[tIdx];
              const rowYOff = rowYOffsets[row];
              const rowH    = rowHeights[row];
              // Centre bar vertically within (possibly taller) row
              const by      = y + WS_PADDING_V + rowYOff + (rowH - BAR_HEIGHT) / 2;
              const clipId  = `clip-${wsIdx}-${tIdx}`;
              const isNarrow = bw < 50;

              return (
                <g key={tIdx}>
                  <rect x={x1} y={by} width={bw} height={BAR_HEIGHT} rx={BAR_RADIUS} ry={BAR_RADIUS} fill={color.bar} opacity={0.92} />
                  <rect x={x1 + 1} y={by + 1} width={Math.max(0, bw - 2)} height={4} rx={BAR_RADIUS - 1} fill="rgba(255,255,255,0.25)" />
                  {task.completion > 0 && (
                    <rect
                      x={x1} y={by + BAR_HEIGHT + PROGRESS_OFFSET}
                      width={Math.max(0, bw * (task.completion / 100))}
                      height={PROGRESS_HEIGHT} rx={PROGRESS_HEIGHT / 2}
                      fill={darkenColor(color.bar)}
                    />
                  )}
                  {labelMode !== 'column' && !isNarrow && (
                    <text
                      x={x1 + bw / 2} y={by + BAR_HEIGHT / 2 + 1}
                      textAnchor="middle" dominantBaseline="middle"
                      fontSize={BAR_FONT_SIZE} fontWeight="500" fill={color.text || '#fff'}
                      clipPath={`url(#${clipId})`}
                    >
                      {task.name}
                    </text>
                  )}
                  {labelMode !== 'column' && isNarrow && (
                    <text
                      x={x2 + 4} y={by + BAR_HEIGHT / 2 + 1}
                      textAnchor="start" dominantBaseline="middle"
                      fontSize={BAR_FONT_SIZE} fontWeight="500" fill="#374151"
                    >
                      {task.name}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        );
      })}

      {/* ── "We Are Here" indicator ───────────────────────────────────────── */}
      {wahX !== null && wahX >= labelWidth + taskColW && wahX <= totalWidth && (
        <g>
          <line x1={wahX} y1={TITLE_HEIGHT} x2={wahX} y2={totalHeight}
            stroke={weAreHereColor || '#ef4444'} strokeWidth={TODAY_LINE_WIDTH} strokeDasharray="6,3" />
          <line x1={wahX} y1={TITLE_HEIGHT} x2={wahX} y2={totalHeight}
            stroke="transparent" strokeWidth={12}
            style={{ cursor: 'ew-resize' }}
            onMouseDown={handleMouseDown}
            onMouseEnter={() => setHovering(true)}
            onMouseLeave={() => setHovering(false)}
          />
          <rect x={wahX - 38} y={TITLE_HEIGHT + 2} width={76} height={18} rx={9} fill={weAreHereColor || '#ef4444'} />
          <text x={wahX} y={TITLE_HEIGHT + 12} textAnchor="middle" dominantBaseline="middle" fontSize={9} fontWeight="600" fill="white">
            {wahLabel}
          </text>
          <polygon
            points={`${wahX - 5},${TITLE_HEIGHT + 20} ${wahX + 5},${TITLE_HEIGHT + 20} ${wahX},${TITLE_HEIGHT + 26}`}
            fill={weAreHereColor || '#ef4444'}
          />
        </g>
      )}
    </svg>
  );
}
