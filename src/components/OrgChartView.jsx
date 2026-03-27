import React, { useRef, forwardRef, useImperativeHandle } from 'react';
import { exportToSVG, exportToPDF } from '../utils/exportUtils.js';

// ── Layout constants ────────────────────────────────────────────────────────
const NODE_W = 200;
const NODE_H = 76;
const H_GAP = 28;    // horizontal gap between sibling subtrees
const V_GAP = 64;    // vertical gap between levels
const PAD_X = 40;    // left/right padding
const PAD_TOP = 60;  // top padding (room for chart title)
const PAD_BOT = 40;  // bottom padding (legend adds more when present)
const LEGEND_H = 32; // extra height reserved for the legend

// ── Line styles ─────────────────────────────────────────────────────────────
const SOLID_STROKE   = '#94a3b8';
const SOLID_WIDTH    = 1.5;
const DOTTED_STROKE  = '#94a3b8';
const DOTTED_WIDTH   = 1.2;
const DOTTED_DASH    = '6,4';

// ── Department color palette ────────────────────────────────────────────────
const DEPT_COLORS = [
  '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
  '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#6366f1',
];

function getDeptColor(dept, deptMap) {
  if (!deptMap.has(dept)) {
    deptMap.set(dept, DEPT_COLORS[deptMap.size % DEPT_COLORS.length]);
  }
  return deptMap.get(dept);
}

// ── Tree layout ─────────────────────────────────────────────────────────────

function buildTree(people) {
  const childrenMap = new Map(); // id → [child person objects]
  for (const p of people) {
    childrenMap.set(p.id, []);
  }
  const roots = [];
  for (const p of people) {
    if (p.managerId === null) {
      roots.push(p);
    } else {
      childrenMap.get(p.managerId)?.push(p);
    }
  }
  return { roots, childrenMap };
}

/** Compute subtree width recursively (memoized into subtreeWidths Map). */
function computeWidth(id, childrenMap, subtreeWidths) {
  if (subtreeWidths.has(id)) return subtreeWidths.get(id);
  const children = childrenMap.get(id) || [];
  let w;
  if (children.length === 0) {
    w = NODE_W;
  } else {
    const childWidths = children.map((c) => computeWidth(c.id, childrenMap, subtreeWidths));
    const total = childWidths.reduce((a, b) => a + b, 0) + (children.length - 1) * H_GAP;
    w = Math.max(NODE_W, total);
  }
  subtreeWidths.set(id, w);
  return w;
}

/**
 * Assign (x, y) positions. x is the left edge of this node's box.
 * leftX is the left edge of this node's subtree allocation.
 * y is the top edge of this node's box.
 */
function assignPositions(id, leftX, y, childrenMap, subtreeWidths, positions) {
  const sw = subtreeWidths.get(id);
  const nodeX = leftX + (sw - NODE_W) / 2; // center node in its subtree slot
  positions.set(id, { x: nodeX, y });

  const children = childrenMap.get(id) || [];
  if (children.length === 0) return;

  const totalChildWidth =
    children.reduce((acc, c) => acc + subtreeWidths.get(c.id), 0) +
    (children.length - 1) * H_GAP;
  let childLeftX = leftX + (sw - totalChildWidth) / 2;

  for (const child of children) {
    assignPositions(child.id, childLeftX, y + NODE_H + V_GAP, childrenMap, subtreeWidths, positions);
    childLeftX += subtreeWidths.get(child.id) + H_GAP;
  }
}

// ── Text helpers ────────────────────────────────────────────────────────────

function truncate(str, maxLen) {
  if (!str) return '';
  return str.length > maxLen ? str.slice(0, maxLen - 1) + '…' : str;
}

// ── Connector path helper ────────────────────────────────────────────────────

/** Build a cubic-bezier SVG path string from the bottom of a parent to the top of a child. */
function connectorPath(parentPos, childPos) {
  const x1 = parentPos.x + NODE_W / 2 + PAD_X;
  const y1 = parentPos.y + NODE_H + PAD_TOP;
  const x2 = childPos.x + NODE_W / 2 + PAD_X;
  const y2 = childPos.y + PAD_TOP;
  const midY = (y1 + y2) / 2;
  return `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
}

// ── OrgChartView ────────────────────────────────────────────────────────────

const OrgChartView = forwardRef(function OrgChartView({ orgData }, ref) {
  const svgRef = useRef(null);

  useImperativeHandle(ref, () => ({
    exportSVG: (filename) => {
      if (svgRef.current) exportToSVG(svgRef.current, filename);
    },
    exportPDF: (filename) => {
      if (svgRef.current) return exportToPDF(svgRef.current, filename);
    },
  }));

  if (!orgData || !orgData.people || orgData.people.length === 0) {
    return (
      <div className="chart-empty">
        No org chart data. Paste input and click ▶ Parse &amp; Render.
      </div>
    );
  }

  const { roots, childrenMap } = buildTree(orgData.people);

  // Compute subtree widths
  const subtreeWidths = new Map();
  for (const p of orgData.people) computeWidth(p.id, childrenMap, subtreeWidths);

  // Assign positions: lay out each root tree side by side
  const positions = new Map();
  let rootLeftX = 0;
  for (const root of roots) {
    assignPositions(root.id, rootLeftX, 0, childrenMap, subtreeWidths, positions);
    rootLeftX += subtreeWidths.get(root.id) + H_GAP * 2;
  }

  // Compute SVG canvas size
  let maxX = 0, maxY = 0;
  for (const [, pos] of positions) {
    maxX = Math.max(maxX, pos.x + NODE_W);
    maxY = Math.max(maxY, pos.y + NODE_H);
  }

  // Check whether any dotted-line relationships exist
  const hasDottedLines = orgData.people.some(
    (p) => (p.dottedLineManagerIds || []).length > 0
  );

  const svgWidth = maxX + PAD_X * 2;
  const svgHeight = maxY + PAD_TOP + PAD_BOT + (hasDottedLines ? LEGEND_H : 0);

  // Department color map (built fresh each render — deterministic)
  const deptColorMap = new Map();

  // ── Solid connector lines ────────────────────────────────────────────────
  const solidLines = orgData.people
    .filter((p) => p.managerId !== null)
    .map((p) => {
      const parentPos = positions.get(p.managerId);
      const childPos  = positions.get(p.id);
      if (!parentPos || !childPos) return null;
      return (
        <path
          key={`solid-${p.managerId}-${p.id}`}
          d={connectorPath(parentPos, childPos)}
          stroke={SOLID_STROKE}
          strokeWidth={SOLID_WIDTH}
          fill="none"
        />
      );
    });

  // ── Dotted connector lines ───────────────────────────────────────────────
  const dottedLines = [];
  for (const p of orgData.people) {
    for (const did of p.dottedLineManagerIds || []) {
      const parentPos = positions.get(did);
      const childPos  = positions.get(p.id);
      if (!parentPos || !childPos) continue;
      dottedLines.push(
        <path
          key={`dotted-${did}-${p.id}`}
          d={connectorPath(parentPos, childPos)}
          stroke={DOTTED_STROKE}
          strokeWidth={DOTTED_WIDTH}
          strokeDasharray={DOTTED_DASH}
          fill="none"
          opacity="0.65"
        />
      );
    }
  }

  // ── Node cards ─────────────────────────────────────────────────────────
  const nodes = orgData.people.map((p) => {
    const pos = positions.get(p.id);
    if (!pos) return null;
    const x = pos.x + PAD_X;
    const y = pos.y + PAD_TOP;
    const color = getDeptColor(p.department, deptColorMap);

    return (
      <g key={p.id}>
        {/* Drop shadow */}
        <rect x={x + 2} y={y + 3} width={NODE_W} height={NODE_H} rx={8} fill="rgba(0,0,0,0.06)" />
        {/* Card background */}
        <rect x={x} y={y} width={NODE_W} height={NODE_H} rx={8} fill="white" stroke="#e2e8f0" strokeWidth="1" />
        {/* Color accent bar (top edge) */}
        <rect x={x} y={y} width={NODE_W} height={4} rx={4} fill={color} />
        <rect x={x} y={y + 2} width={NODE_W} height={2} fill={color} />

        {/* Name */}
        <text
          x={x + NODE_W / 2}
          y={y + 23}
          textAnchor="middle"
          fontSize="12"
          fontWeight="700"
          fill="#1e293b"
          fontFamily="Inter, Arial, sans-serif"
        >
          {truncate(p.name, 25)}
        </text>

        {/* Title */}
        <text
          x={x + NODE_W / 2}
          y={y + 39}
          textAnchor="middle"
          fontSize="10"
          fill="#64748b"
          fontFamily="Inter, Arial, sans-serif"
        >
          {truncate(p.title, 30)}
        </text>

        {/* Department badge */}
        <rect x={x + 12} y={y + 48} width={NODE_W - 24} height={18} rx={9} fill={color + '22'} />
        <text
          x={x + NODE_W / 2}
          y={y + 60}
          textAnchor="middle"
          fontSize="9"
          fontWeight="600"
          fill={color}
          fontFamily="Inter, Arial, sans-serif"
        >
          {truncate(p.department, 26)}
        </text>
      </g>
    );
  });

  // ── Legend (only when dotted lines are present) ─────────────────────────
  const legendY = svgHeight - PAD_BOT / 2 - LEGEND_H / 2;
  const legendX = PAD_X;
  const legend = hasDottedLines ? (
    <g>
      {/* Solid line sample */}
      <line x1={legendX} y1={legendY} x2={legendX + 28} y2={legendY}
        stroke={SOLID_STROKE} strokeWidth={SOLID_WIDTH} />
      <text x={legendX + 34} y={legendY + 4}
        fontSize="10" fill="#64748b" fontFamily="Inter, Arial, sans-serif">
        Direct report
      </text>

      {/* Dotted line sample */}
      <line x1={legendX + 110} y1={legendY} x2={legendX + 138} y2={legendY}
        stroke={DOTTED_STROKE} strokeWidth={DOTTED_WIDTH} strokeDasharray={DOTTED_DASH} opacity="0.65" />
      <text x={legendX + 144} y={legendY + 4}
        fontSize="10" fill="#64748b" fontFamily="Inter, Arial, sans-serif">
        Indirect report
      </text>
    </g>
  ) : null;

  return (
    <svg
      ref={svgRef}
      width={svgWidth}
      height={svgHeight}
      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
      style={{ display: 'block', background: 'white' }}
    >
      {/* Chart title */}
      <text
        x={svgWidth / 2}
        y={28}
        textAnchor="middle"
        fontSize="15"
        fontWeight="700"
        fill="#1e293b"
        fontFamily="Inter, Arial, sans-serif"
      >
        {orgData.title}
      </text>

      {/* Solid connectors */}
      <g>{solidLines}</g>

      {/* Dotted connectors (drawn on top of solid, under nodes) */}
      <g>{dottedLines}</g>

      {/* Node cards */}
      <g>{nodes}</g>

      {/* Legend */}
      {legend}
    </svg>
  );
});

export default OrgChartView;
