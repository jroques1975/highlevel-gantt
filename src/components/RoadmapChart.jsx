import React, { useRef, useState, useCallback, useEffect } from 'react';
import { format } from 'date-fns';
import {
  dateToX,
  xToDate,
  getTicks,
  formatTickLabel,
  packTasksIntoRows,
  formatWAHDate,
} from '../utils/dateUtils.js';

// ---------------------------------------------------------------------------
// Layout constants
// ---------------------------------------------------------------------------
const LABEL_WIDTH = 190;
const TASK_COL_WIDTH = 130;
const HEADER_HEIGHT = 44;
const TITLE_HEIGHT = 38;
const ROW_HEIGHT = 28;
const WS_PADDING_V = 8;
const BAR_HEIGHT = 20;
const BAR_RADIUS = 6;
const PROGRESS_OFFSET = 3;   // px below bar bottom
const PROGRESS_HEIGHT = 3;   // px tall
const BAR_FONT_SIZE = 10.5;
const LABEL_FONT_SIZE = 12;
const HEADER_FONT_SIZE = 10;
const TITLE_FONT_SIZE = 17;
const TODAY_LINE_WIDTH = 2;
const SEPARATOR_COLOR = '#e2e8f0';
const GRID_COLOR = '#e5e7eb';

// Darken a hex color by reducing HSL lightness by `amount` percentage points.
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

// Default color palette for workstreams (bar color, lane bg)
export const DEFAULT_COLORS = [
  { bar: '#3b82f6', bg: '#eff6ff', text: '#fff' },   // blue
  { bar: '#10b981', bg: '#ecfdf5', text: '#fff' },   // emerald
  { bar: '#8b5cf6', bg: '#f5f3ff', text: '#fff' },   // violet
  { bar: '#f59e0b', bg: '#fffbeb', text: '#fff' },   // amber
  { bar: '#ef4444', bg: '#fef2f2', text: '#fff' },   // red
  { bar: '#06b6d4', bg: '#ecfeff', text: '#fff' },   // cyan
  { bar: '#ec4899', bg: '#fdf2f8', text: '#fff' },   // pink
  { bar: '#84cc16', bg: '#f7fee7', text: '#1a2e05' },// lime
];

// ---------------------------------------------------------------------------
// RoadmapChart
// ---------------------------------------------------------------------------
export default function RoadmapChart({
  roadmapData,
  timelineBounds,
  weAreHereDate,
  weAreHereColor,
  workstreamColors,  // { [wsName]: { bar, bg, text } }
  showGrid,
  showBackground,
  rowHeight,
  onWeAreHereChange,
  svgRef: externalSvgRef,
  containerWidth,
  labelMode,
  timelineScale,
}) {
  const internalRef = useRef(null);
  const svgRef = externalSvgRef || internalRef;

  const [isDragging, setIsDragging] = useState(false);
  const [hovering, setHovering] = useState(false);

  const effectiveRowHeight = rowHeight || ROW_HEIGHT;

  // ── Bail out early if no data ──────────────────────────────────────────────
  if (!roadmapData || !timelineBounds || roadmapData.workstreams.length === 0) {
    return (
      <div className="chart-empty">
        <p>Paste your roadmap text and click <strong>Parse</strong> to generate the chart.</p>
      </div>
    );
  }

  const { start: tlStart, end: tlEnd } = timelineBounds;
  const ticks = getTicks(tlStart, tlEnd, timelineScale || 'months');

  // ── SVG dimensions ────────────────────────────────────────────────────────
  const totalWidth = Math.max(containerWidth || 900, 600);
  const taskColWidth = labelMode === 'column' ? TASK_COL_WIDTH : 0;
  const chartWidth = totalWidth - LABEL_WIDTH - taskColWidth;

  // Pre-compute row packing for each workstream
  const wsLayouts = roadmapData.workstreams.map((ws) => {
    const { numRows, taskRows } = packTasksIntoRows(ws.tasks);
    return { numRows: Math.max(numRows, 1), taskRows };
  });

  const totalHeight =
    TITLE_HEIGHT +
    HEADER_HEIGHT +
    wsLayouts.reduce((sum, l) => sum + l.numRows * effectiveRowHeight + WS_PADDING_V * 2, 0) +
    4; // bottom margin

  // ── Helper: date → SVG x (accounts for task column offset) ───────────────
  const dx = (date) => LABEL_WIDTH + taskColWidth + dateToX(date, tlStart, tlEnd, chartWidth);

  // ── Helper: clamped bar coords (returns null if task fully outside view) ──
  const getBarCoords = (task) => {
    const s = task.startDate < tlStart ? tlStart : task.startDate;
    const e = task.endDate   > tlEnd   ? tlEnd   : task.endDate;
    if (s >= tlEnd || e <= tlStart) return null;
    const x1 = dx(s);
    const x2 = dx(e);
    return { x1, x2, bw: Math.max(2, x2 - x1) };
  };

  // ── Dragging logic ────────────────────────────────────────────────────────
  const svgXFromEvent = useCallback(
    (e) => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return null;
      const scaleX = totalWidth / rect.width;
      const rawX = (e.clientX - rect.left) * scaleX;
      return Math.max(LABEL_WIDTH + taskColWidth, Math.min(totalWidth, rawX));
    },
    [svgRef, totalWidth, taskColWidth]
  );

  const handleMouseDown = useCallback(
    (e) => {
      e.preventDefault();
      setIsDragging(true);
    },
    []
  );

  const handleSvgMouseMove = useCallback(
    (e) => {
      if (!isDragging) return;
      const svgX = svgXFromEvent(e);
      if (svgX === null) return;
      const newDate = xToDate(svgX - LABEL_WIDTH - taskColWidth, tlStart, tlEnd, chartWidth);
      onWeAreHereChange?.(newDate);
    },
    [isDragging, svgXFromEvent, tlStart, tlEnd, chartWidth, taskColWidth, onWeAreHereChange]
  );

  const handleSvgMouseUp = useCallback(() => setIsDragging(false), []);

  // Release drag if mouse leaves window
  useEffect(() => {
    const up = () => setIsDragging(false);
    window.addEventListener('mouseup', up);
    return () => window.removeEventListener('mouseup', up);
  }, []);

  // ── Render helpers ────────────────────────────────────────────────────────
  const getWSColor = (ws, index) => {
    return workstreamColors?.[ws.name] || DEFAULT_COLORS[index % DEFAULT_COLORS.length];
  };

  // Build workstream rows with y offsets
  let currentY = TITLE_HEIGHT + HEADER_HEIGHT;
  const wsRows = roadmapData.workstreams.map((ws, wsIdx) => {
    const layout = wsLayouts[wsIdx];
    const laneHeight = layout.numRows * effectiveRowHeight + WS_PADDING_V * 2;
    const y = currentY;
    currentY += laneHeight;
    return { ws, wsIdx, layout, laneHeight, y };
  });

  const wahX = weAreHereDate ? dx(weAreHereDate) : null;
  const wahLabel = weAreHereDate ? formatWAHDate(weAreHereDate) : '';

  return (
    <svg
      ref={svgRef}
      width={totalWidth}
      height={totalHeight}
      viewBox={`0 0 ${totalWidth} ${totalHeight}`}
      style={{ display: 'block', fontFamily: 'Inter, Arial, sans-serif', cursor: isDragging ? 'ew-resize' : 'default' }}
      onMouseMove={handleSvgMouseMove}
      onMouseUp={handleSvgMouseUp}
      onMouseLeave={handleSvgMouseUp}
    >
      {/* ── Defs: clip paths ─────────────────────────────────────────────── */}
      <defs>
        {wsRows.map(({ ws, wsIdx, layout, y }) =>
          ws.tasks.map((task, tIdx) => {
            const coords = getBarCoords(task);
            if (!coords) return null;
            const { x1, bw } = coords;
            const row = layout.taskRows[tIdx];
            const by = y + WS_PADDING_V + row * effectiveRowHeight + (effectiveRowHeight - BAR_HEIGHT) / 2;
            return (
              <clipPath key={`clip-${wsIdx}-${tIdx}`} id={`clip-${wsIdx}-${tIdx}`}>
                <rect x={x1 + 3} y={by} width={Math.max(0, bw - 6)} height={BAR_HEIGHT} />
              </clipPath>
            );
          })
        )}
        {labelMode === 'column' && (
          <clipPath id="task-col-clip">
            <rect x={LABEL_WIDTH} y={0} width={TASK_COL_WIDTH - 6} height={totalHeight} />
          </clipPath>
        )}
      </defs>

      {/* ── White background ─────────────────────────────────────────────── */}
      <rect width={totalWidth} height={totalHeight} fill="white" />

      {/* ── Title ────────────────────────────────────────────────────────── */}
      <text
        x={totalWidth / 2}
        y={TITLE_HEIGHT / 2 + 7}
        textAnchor="middle"
        fontSize={TITLE_FONT_SIZE}
        fontWeight="700"
        fill="#1e293b"
      >
        {roadmapData.title}
      </text>

      {/* ── Month header background ───────────────────────────────────────── */}
      <rect
        x={LABEL_WIDTH + taskColWidth}
        y={TITLE_HEIGHT}
        width={chartWidth}
        height={HEADER_HEIGHT}
        fill="#f8fafc"
      />
      <line
        x1={LABEL_WIDTH} y1={TITLE_HEIGHT}
        x2={totalWidth} y2={TITLE_HEIGHT}
        stroke={SEPARATOR_COLOR}
      />
      <line
        x1={LABEL_WIDTH} y1={TITLE_HEIGHT + HEADER_HEIGHT}
        x2={totalWidth} y2={TITLE_HEIGHT + HEADER_HEIGHT}
        stroke={SEPARATOR_COLOR}
      />

      {/* ── Tick labels + vertical grid lines ────────────────────────────── */}
      {ticks.map((tick, i) => {
        const x = dx(tick);
        const nextTick = ticks[i + 1];
        const nextX = nextTick ? dx(nextTick) : LABEL_WIDTH + taskColWidth + chartWidth;
        const cellW = nextX - x;
        const label = formatTickLabel(tick, i, timelineScale || 'months', ticks[i - 1]);

        return (
          <g key={i}>
            {/* Alternating header bg */}
            {i % 2 === 1 && (
              <rect x={x} y={TITLE_HEIGHT} width={cellW} height={HEADER_HEIGHT} fill="#f1f5f9" />
            )}
            {/* Tick label — suppress if cell too narrow */}
            {cellW >= 20 && (
              <text
                x={x + cellW / 2}
                y={TITLE_HEIGHT + HEADER_HEIGHT / 2 + 4}
                textAnchor="middle"
                fontSize={HEADER_FONT_SIZE}
                fontWeight="500"
                fill="#64748b"
              >
                {label}
              </text>
            )}
            {/* Vertical grid line */}
            {showGrid && (
              <line
                x1={x} y1={TITLE_HEIGHT}
                x2={x} y2={totalHeight}
                stroke={GRID_COLOR}
                strokeWidth={1}
              />
            )}
          </g>
        );
      })}
      {/* Final right-edge grid line */}
      {showGrid && (
        <line
          x1={totalWidth} y1={TITLE_HEIGHT}
          x2={totalWidth} y2={totalHeight}
          stroke={GRID_COLOR}
          strokeWidth={1}
        />
      )}

      {/* ── Label column header ───────────────────────────────────────────── */}
      <rect x={0} y={TITLE_HEIGHT} width={LABEL_WIDTH} height={HEADER_HEIGHT} fill="#f8fafc" />
      <text
        x={LABEL_WIDTH / 2}
        y={TITLE_HEIGHT + HEADER_HEIGHT / 2 + 4}
        textAnchor="middle"
        fontSize={HEADER_FONT_SIZE}
        fontWeight="600"
        fill="#64748b"
      >
        WORKSTREAM
      </text>
      <line
        x1={LABEL_WIDTH} y1={TITLE_HEIGHT}
        x2={LABEL_WIDTH} y2={totalHeight}
        stroke={SEPARATOR_COLOR}
        strokeWidth={1}
      />

      {/* ── Task column header (conditional) ─────────────────────────────── */}
      {labelMode === 'column' && (
        <>
          <rect x={LABEL_WIDTH} y={TITLE_HEIGHT} width={TASK_COL_WIDTH} height={HEADER_HEIGHT} fill="#f8fafc" />
          <text
            x={LABEL_WIDTH + TASK_COL_WIDTH / 2}
            y={TITLE_HEIGHT + HEADER_HEIGHT / 2 + 4}
            textAnchor="middle"
            fontSize={HEADER_FONT_SIZE}
            fontWeight="600"
            fill="#64748b"
          >
            TASK
          </text>
          <line
            x1={LABEL_WIDTH + TASK_COL_WIDTH} y1={TITLE_HEIGHT}
            x2={LABEL_WIDTH + TASK_COL_WIDTH} y2={totalHeight}
            stroke={SEPARATOR_COLOR}
            strokeWidth={1}
          />
        </>
      )}

      {/* ── Workstream lanes ──────────────────────────────────────────────── */}
      {wsRows.map(({ ws, wsIdx, layout, laneHeight, y }) => {
        const color = getWSColor(ws, wsIdx);

        return (
          <g key={wsIdx}>
            {/* Lane background */}
            {showBackground && (
              <rect
                x={LABEL_WIDTH + taskColWidth}
                y={y}
                width={chartWidth}
                height={laneHeight}
                fill={color.bg}
              />
            )}

            {/* Workstream label area */}
            <rect x={0} y={y} width={LABEL_WIDTH} height={laneHeight} fill={color.bg} opacity={0.6} />
            <text
              x={LABEL_WIDTH / 2}
              y={y + laneHeight / 2 + 1}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={LABEL_FONT_SIZE}
              fontWeight="600"
              fill="#1e293b"
            >
              {ws.name}
            </text>

            {/* Separator below lane */}
            <line
              x1={0} y1={y + laneHeight}
              x2={totalWidth} y2={y + laneHeight}
              stroke={SEPARATOR_COLOR}
              strokeWidth={1}
            />

            {/* Horizontal sub-row lines (optional, subtle) */}
            {showGrid && layout.numRows > 1 &&
              Array.from({ length: layout.numRows - 1 }, (_, r) => (
                <line
                  key={r}
                  x1={LABEL_WIDTH + taskColWidth}
                  y1={y + WS_PADDING_V + (r + 1) * effectiveRowHeight}
                  x2={totalWidth}
                  y2={y + WS_PADDING_V + (r + 1) * effectiveRowHeight}
                  stroke={GRID_COLOR}
                  strokeWidth={0.5}
                  strokeDasharray="4,4"
                />
              ))
            }

            {/* Per-task labels in task column */}
            {labelMode === 'column' && ws.tasks.map((task, tIdx) => {
              const row = layout.taskRows[tIdx];
              const by = y + WS_PADDING_V + row * effectiveRowHeight + (effectiveRowHeight - BAR_HEIGHT) / 2;
              return (
                <text
                  key={tIdx}
                  x={LABEL_WIDTH + 6}
                  y={by + BAR_HEIGHT / 2 + 1}
                  dominantBaseline="middle"
                  fontSize={BAR_FONT_SIZE}
                  fontWeight="500"
                  fill="#374151"
                  clipPath="url(#task-col-clip)"
                >
                  {task.name}
                </text>
              );
            })}

            {/* Task bars */}
            {ws.tasks.map((task, tIdx) => {
              const coords = getBarCoords(task);
              if (!coords) return null;
              const { x1, x2, bw } = coords;
              const row = layout.taskRows[tIdx];
              const by = y + WS_PADDING_V + row * effectiveRowHeight + (effectiveRowHeight - BAR_HEIGHT) / 2;
              const clipId = `clip-${wsIdx}-${tIdx}`;
              const isNarrow = bw < 50;

              return (
                <g key={tIdx}>
                  {/* Bar */}
                  <rect
                    x={x1}
                    y={by}
                    width={bw}
                    height={BAR_HEIGHT}
                    rx={BAR_RADIUS}
                    ry={BAR_RADIUS}
                    fill={color.bar}
                    opacity={0.92}
                  />
                  {/* Subtle inner highlight */}
                  <rect
                    x={x1 + 1}
                    y={by + 1}
                    width={Math.max(0, bw - 2)}
                    height={4}
                    rx={BAR_RADIUS - 1}
                    fill="rgba(255,255,255,0.25)"
                  />
                  {/* Completion progress line */}
                  {task.completion > 0 && (
                    <rect
                      x={x1}
                      y={by + BAR_HEIGHT + PROGRESS_OFFSET}
                      width={Math.max(0, bw * (task.completion / 100))}
                      height={PROGRESS_HEIGHT}
                      rx={PROGRESS_HEIGHT / 2}
                      fill={darkenColor(color.bar)}
                    />
                  )}
                  {/* Label inside bar (only when labelMode !== 'column') */}
                  {labelMode !== 'column' && !isNarrow && (
                    <text
                      x={x1 + bw / 2}
                      y={by + BAR_HEIGHT / 2 + 1}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize={BAR_FONT_SIZE}
                      fontWeight="500"
                      fill={color.text || '#fff'}
                      clipPath={`url(#${clipId})`}
                    >
                      {task.name}
                    </text>
                  )}
                  {/* Label outside bar for narrow bars (only when labelMode !== 'column') */}
                  {labelMode !== 'column' && isNarrow && (
                    <text
                      x={x2 + 4}
                      y={by + BAR_HEIGHT / 2 + 1}
                      textAnchor="start"
                      dominantBaseline="middle"
                      fontSize={BAR_FONT_SIZE}
                      fontWeight="500"
                      fill="#374151"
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
      {wahX !== null && wahX >= LABEL_WIDTH + taskColWidth && wahX <= totalWidth && (
        <g>
          {/* Line */}
          <line
            x1={wahX}
            y1={TITLE_HEIGHT}
            x2={wahX}
            y2={totalHeight}
            stroke={weAreHereColor || '#ef4444'}
            strokeWidth={TODAY_LINE_WIDTH}
            strokeDasharray="6,3"
          />
          {/* Drag handle — invisible wider hit area */}
          <line
            x1={wahX}
            y1={TITLE_HEIGHT}
            x2={wahX}
            y2={totalHeight}
            stroke="transparent"
            strokeWidth={12}
            style={{ cursor: 'ew-resize' }}
            onMouseDown={handleMouseDown}
            onMouseEnter={() => setHovering(true)}
            onMouseLeave={() => setHovering(false)}
          />
          {/* Top label pill */}
          <rect
            x={wahX - 38}
            y={TITLE_HEIGHT + 2}
            width={76}
            height={18}
            rx={9}
            fill={weAreHereColor || '#ef4444'}
          />
          <text
            x={wahX}
            y={TITLE_HEIGHT + 12}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={9}
            fontWeight="600"
            fill="white"
          >
            {wahLabel}
          </text>
          {/* Triangle pointer */}
          <polygon
            points={`${wahX - 5},${TITLE_HEIGHT + 20} ${wahX + 5},${TITLE_HEIGHT + 20} ${wahX},${TITLE_HEIGHT + 26}`}
            fill={weAreHereColor || '#ef4444'}
          />
        </g>
      )}
    </svg>
  );
}
