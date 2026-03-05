import React from 'react';
import { DEFAULT_COLORS } from './RoadmapChart.jsx';
import { toInputDate, fromInputDate } from '../utils/dateUtils.js';
import { exportToPNG, exportToPDF } from '../utils/exportUtils.js';

export default function ControlPanel({
  roadmapData,
  workstreamColors,
  onWorkstreamColorChange,
  weAreHereDate,
  onWeAreHereChange,
  weAreHereColor,
  onWeAreHereColorChange,
  showGrid,
  onShowGridChange,
  showBackground,
  onShowBackgroundChange,
  rowHeight,
  onRowHeightChange,
  svgRef,
  labelMode,
  onLabelModeChange,
  viewStart,
  onViewStartChange,
  viewEnd,
  onViewEndChange,
  timelineScale,
  onTimelineScaleChange,
  timeLabelMode,
  onTimeLabelModeChange,
  mainView,
  scorecardColumns,
  onScorecardColumnsChange,
  scorecardRef,
  scorecardTotalPages,
}) {
  const workstreams = roadmapData?.workstreams || [];

  const handleExportPNG = async () => {
    if (!svgRef?.current) return;
    try {
      await exportToPNG(svgRef.current, 'roadmap.png');
    } catch (e) {
      console.error('PNG export failed', e);
      alert('PNG export failed. See console for details.');
    }
  };

  const handleExportPDF = async () => {
    if (!svgRef?.current) return;
    try {
      await exportToPDF(svgRef.current, 'roadmap.pdf');
    } catch (e) {
      console.error('PDF export failed', e);
      alert('PDF export failed. See console for details.');
    }
  };

  const handleScorecardExportPNG = async () => {
    if (!scorecardRef?.current) return;
    try {
      await scorecardRef.current.exportAllPNG();
    } catch (e) {
      console.error('Scorecard PNG export failed', e);
      alert('Scorecard PNG export failed. See console for details.');
    }
  };

  const handleScorecardExportSVG = async () => {
    if (!scorecardRef?.current) return;
    try {
      await scorecardRef.current.exportAllSVG();
    } catch (e) {
      console.error('Scorecard SVG export failed', e);
      alert('Scorecard SVG export failed. See console for details.');
    }
  };

  const resetColor = (wsName, index) => {
    const defaults = DEFAULT_COLORS[index % DEFAULT_COLORS.length];
    onWorkstreamColorChange(wsName, defaults);
  };

  return (
    <div className="control-panel">

      {/* ── Scorecard (visible only when Scorecard tab is active) ──────────── */}
      {mainView === 'scorecard' && (
        <section className="cp-section">
          <h3 className="cp-section-title">Scorecard</h3>
          <div className="cp-row" style={{ marginBottom: 8 }}>
            <label className="cp-label">Columns</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
              <input
                type="range"
                min={1}
                max={4}
                value={scorecardColumns}
                onChange={(e) => onScorecardColumnsChange(Number(e.target.value))}
                style={{ flex: 1 }}
              />
              <span className="cp-value">{scorecardColumns}</span>
            </div>
          </div>
          {scorecardTotalPages > 1 && (
            <p style={{ fontSize: 11, color: '#6b7280', margin: '0 0 8px' }}>
              {scorecardTotalPages} pages · all exported as separate files
            </p>
          )}
          <div className="cp-row gap-2">
            <button className="btn btn-primary flex-1" onClick={handleScorecardExportPNG}>
              ⬇ PNG
            </button>
            <button className="btn btn-secondary flex-1" onClick={handleScorecardExportSVG}>
              ⬇ SVG
            </button>
          </div>
        </section>
      )}

      {/* ── Gantt-only controls ─────────────────────────────────────────────── */}
      {mainView === 'gantt' && (<>
        {/* ── Export ───────────────────────────────────────────────────────── */}
        <section className="cp-section">
          <h3 className="cp-section-title">Export</h3>
          <div className="cp-row gap-2">
            <button className="btn btn-primary flex-1" onClick={handleExportPNG}>
              ⬇ PNG
            </button>
            <button className="btn btn-secondary flex-1" onClick={handleExportPDF}>
              ⬇ PDF
            </button>
          </div>
        </section>

        {/* ── Time Labels ──────────────────────────────────────────────────── */}
        <section className="cp-section">
          <h3 className="cp-section-title">Time Labels</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {[
              { value: 'calendar',       label: 'Calendar' },
              { value: 'relativeYears',  label: 'Y1, Y2…' },
              { value: 'relativeMonths', label: 'M1, M2…' },
              { value: 'relativeWeeks',  label: 'W1, W2…' },
            ].map(({ value, label }) => (
              <button
                key={value}
                className={`btn ${timeLabelMode === value ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => onTimeLabelModeChange(value)}
              >
                {label}
              </button>
            ))}
          </div>
          {timelineScale === 'quarters' && (
            <p style={{ margin: '6px 0 0', fontSize: 11, color: '#888', lineHeight: 1.4 }}>
              Relative labels available for Weeks / Months / Years.
            </p>
          )}
        </section>

        {/* ── Labels ───────────────────────────────────────────────────────── */}
        <section className="cp-section">
          <h3 className="cp-section-title">Labels</h3>
          <div className="cp-row gap-2">
            <button
              className={`btn flex-1 ${labelMode === 'bar' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => onLabelModeChange('bar')}
            >
              In Bar
            </button>
            <button
              className={`btn flex-1 ${labelMode === 'column' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => onLabelModeChange('column')}
            >
              In Column
            </button>
          </div>
        </section>

        {/* ── We Are Here ──────────────────────────────────────────────────── */}
        <section className="cp-section">
          <h3 className="cp-section-title">We Are Here</h3>
          <div className="cp-row">
            <label className="cp-label">Date</label>
            <input
              type="date"
              className="cp-input"
              value={toInputDate(weAreHereDate)}
              onChange={(e) => {
                const d = fromInputDate(e.target.value);
                if (d) onWeAreHereChange(d);
              }}
            />
          </div>
          <div className="cp-row">
            <label className="cp-label">Line color</label>
            <input
              type="color"
              className="cp-color-native"
              value={weAreHereColor}
              onChange={(e) => onWeAreHereColorChange(e.target.value)}
            />
          </div>
        </section>

        {/* ── Period to Show ───────────────────────────────────────────────── */}
        <section className="cp-section">
          <h3 className="cp-section-title">Period to Show</h3>
          <div className="cp-row">
            <label className="cp-label">Start</label>
            <input
              type="date"
              className="cp-input"
              value={viewStart ? toInputDate(viewStart) : ''}
              onChange={(e) => onViewStartChange(fromInputDate(e.target.value))}
            />
          </div>
          <div className="cp-row">
            <label className="cp-label">End</label>
            <input
              type="date"
              className="cp-input"
              value={viewEnd ? toInputDate(viewEnd) : ''}
              onChange={(e) => onViewEndChange(fromInputDate(e.target.value))}
            />
          </div>
          {viewStart && viewEnd && viewStart >= viewEnd && (
            <p style={{ color: '#ef4444', fontSize: 11, margin: '4px 0 0' }}>Start must be before End</p>
          )}
          {(viewStart || viewEnd) && (
            <button
              className="btn btn-ghost btn-xs"
              style={{ marginTop: 4 }}
              onClick={() => { onViewStartChange(null); onViewEndChange(null); }}
            >
              Clear period
            </button>
          )}
        </section>

        {/* ── Display ──────────────────────────────────────────────────────── */}
        <section className="cp-section">
          <h3 className="cp-section-title">Display</h3>
          <label className="cp-toggle">
            <input
              type="checkbox"
              checked={showGrid}
              onChange={(e) => onShowGridChange(e.target.checked)}
            />
            <span>Show grid lines</span>
          </label>
          <label className="cp-toggle">
            <input
              type="checkbox"
              checked={showBackground}
              onChange={(e) => onShowBackgroundChange(e.target.checked)}
            />
            <span>Lane background colors</span>
          </label>
          <div className="cp-row" style={{ marginTop: 8 }}>
            <label className="cp-label">Row height</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
              <input
                type="range"
                min={20}
                max={60}
                value={rowHeight}
                onChange={(e) => onRowHeightChange(Number(e.target.value))}
                style={{ flex: 1 }}
              />
              <span className="cp-value">{rowHeight}px</span>
            </div>
          </div>
          <div className="cp-row" style={{ marginTop: 8 }}>
            <label className="cp-label">Scale</label>
            <select
              className="cp-input"
              value={timelineScale}
              onChange={(e) => onTimelineScaleChange(e.target.value)}
            >
              <option value="weeks">Weeks</option>
              <option value="months">Months</option>
              <option value="quarters">Quarters</option>
              <option value="years">Years</option>
            </select>
          </div>
        </section>
      </>)}

      {/* ── Workstream Colors ───────────────────────────────────────────────── */}
      {workstreams.length > 0 && (
        <section className="cp-section">
          <h3 className="cp-section-title">Workstream Colors</h3>
          {workstreams.map((ws, idx) => {
            const current = workstreamColors[ws.name] || DEFAULT_COLORS[idx % DEFAULT_COLORS.length];
            return (
              <div key={ws.name} className="ws-color-row">
                <span
                  className="ws-color-swatch"
                  style={{ background: current.bar }}
                />
                <span className="ws-color-name" title={ws.name}>{ws.name}</span>
                <div className="ws-color-inputs">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <label className="cp-label" style={{ fontSize: 9 }}>Bar</label>
                    <input
                      type="color"
                      className="cp-color-native"
                      value={current.bar}
                      onChange={(e) =>
                        onWorkstreamColorChange(ws.name, { ...current, bar: e.target.value })
                      }
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <label className="cp-label" style={{ fontSize: 9 }}>Lane</label>
                    <input
                      type="color"
                      className="cp-color-native"
                      value={current.bg}
                      onChange={(e) =>
                        onWorkstreamColorChange(ws.name, { ...current, bg: e.target.value })
                      }
                    />
                  </div>
                  <button
                    className="btn btn-ghost btn-xs"
                    onClick={() => resetColor(ws.name, idx)}
                    title="Reset to default"
                  >
                    ↺
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
