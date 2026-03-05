import React, { useState, useRef, useEffect, useCallback } from 'react';
import RoadmapChart, { DEFAULT_COLORS } from './components/RoadmapChart.jsx';
import InputPanel from './components/InputPanel.jsx';
import ControlPanel from './components/ControlPanel.jsx';
import ScorecardView from './components/ScorecardView.jsx';
import { parseRoadmapText, serializeRoadmap, roadmapToText } from './utils/parseRoadmap.js';
import { getTimelineBounds } from './utils/dateUtils.js';

// ---------------------------------------------------------------------------
// Default sample roadmap text (matches the reference SVG)
// ---------------------------------------------------------------------------
const DEFAULT_INPUT = `Title: TPM/TPO/RGM Implementation Example (Phased)
Time Scale: Monthly

Workstreams:

Mobilize:
- Governance, RFP, success metrics | Mar 2026 | Apr 2026
- Vendor shortlist & selection | Apr 2026 | May 2026

Data Foundation:
- Promo history & master data audit | Apr 2026 | Jun 2026
- Integration design (ERP, POS, syndicated) | May 2026 | Jul 2026

Build & Configure:
- Configure workflows, calendars, funds | May 2026 | Jun 2026
- Baseline & lift model configuration | Jun 2026 | Aug 2026

Pilot:
- Pilot go-live (1–2 business units/markets) | Aug 2026 | Sep 2026
- Post-pilot model tuning | Sep 2026 | Oct 2026

Scale:
- Rollout waves (regions/brands/retailers) | Oct 2026 | Dec 2026
- Optimization expansion (TPO/RGM maturity) | Dec 2026 | Feb 2027
`;

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------
export default function App() {
  // Input text
  const [inputText, setInputText] = useState(DEFAULT_INPUT);

  // Parsed roadmap data
  const [roadmapData, setRoadmapData] = useState(() => parseRoadmapText(DEFAULT_INPUT));
  const [timelineBounds, setTimelineBounds] = useState(() => {
    const data = parseRoadmapText(DEFAULT_INPUT);
    return getTimelineBounds(data.workstreams);
  });
  const [parseError, setParseError] = useState('');

  // "We Are Here" state
  const [weAreHereDate, setWeAreHereDate] = useState(new Date());
  const [weAreHereColor, setWeAreHereColor] = useState('#ef4444');

  // Workstream color overrides: { [wsName]: { bar, bg, text } }
  const [workstreamColors, setWorkstreamColors] = useState({});

  // Display settings
  const [showGrid, setShowGrid] = useState(true);
  const [showBackground, setShowBackground] = useState(true);
  const [rowHeight, setRowHeight] = useState(28);

  // Display controls
  const [labelMode, setLabelMode] = useState('bar');
  const [viewStart, setViewStart] = useState(null);
  const [viewEnd, setViewEnd] = useState(null);
  const [timelineScale, setTimelineScale] = useState('months');
  const [timeLabelMode, setTimeLabelMode] = useState('calendar');

  // Main view: 'gantt' | 'scorecard'
  const [mainView, setMainView] = useState('gantt');
  const [scorecardColumns, setScorecardColumns] = useState(3);
  const [scorecardTotalPages, setScorecardTotalPages] = useState(1);

  // UI state
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState('input'); // 'input' | 'controls'

  // Refs
  const svgRef = useRef(null);
  const chartContainerRef = useRef(null);
  const scorecardRef = useRef(null);
  const [containerWidth, setContainerWidth] = useState(900);

  // Measure chart container width responsively
  useEffect(() => {
    if (!chartContainerRef.current) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(Math.floor(entry.contentRect.width));
      }
    });
    ro.observe(chartContainerRef.current);
    return () => ro.disconnect();
  }, []);

  // Parse handler
  const handleParse = useCallback(() => {
    try {
      const data = parseRoadmapText(inputText);
      if (data.workstreams.length === 0) {
        setParseError('No workstreams found. Check your input format.');
        return;
      }
      const bounds = getTimelineBounds(data.workstreams);
      if (!bounds) {
        setParseError('Could not determine timeline bounds. Check your date format (e.g. "Mar 2026").');
        return;
      }
      setRoadmapData(data);
      setTimelineBounds(bounds);
      setParseError('');
      setWorkstreamColors((prev) => {
        const next = {};
        data.workstreams.forEach((ws, i) => {
          next[ws.name] = prev[ws.name] || DEFAULT_COLORS[i % DEFAULT_COLORS.length];
        });
        return next;
      });
    } catch (e) {
      setParseError(`Parse error: ${e.message}`);
    }
  }, [inputText]);

  // Keyboard shortcut: Ctrl+Enter to parse
  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') handleParse();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleParse]);

  const handleWorkstreamColorChange = useCallback((wsName, color) => {
    setWorkstreamColors((prev) => ({ ...prev, [wsName]: color }));
  }, []);

  const handleTimeLabelModeChange = useCallback((mode) => {
    setTimeLabelMode(mode);
    if (mode === 'relativeYears') setTimelineScale('years');
    else if (mode === 'relativeMonths') setTimelineScale('months');
    else if (mode === 'relativeWeeks') setTimelineScale('weeks');
  }, []);

  const handleTimelineScaleChange = useCallback((scale) => {
    setTimelineScale(scale);
    setTimeLabelMode((prev) => {
      if (scale === 'quarters') return 'calendar';
      if (prev === 'calendar') return prev;
      if (scale === 'years') return 'relativeYears';
      if (scale === 'months') return 'relativeMonths';
      if (scale === 'weeks') return 'relativeWeeks';
      return prev;
    });
  }, []);

  const handleSaveJSON = () => {
    if (!roadmapData) return;
    const exportObj = {
      schemaVersion: '1.0',
      savedAt: new Date().toISOString(),
      data: JSON.parse(serializeRoadmap(roadmapData)),
      settings: {
        weAreHereDate: weAreHereDate ? weAreHereDate.toISOString() : null,
        weAreHereColor,
        workstreamColors,
        showGrid,
        showBackground,
        rowHeight,
        labelMode,
        viewStart: viewStart ? viewStart.toISOString() : null,
        viewEnd: viewEnd ? viewEnd.toISOString() : null,
        timelineScale,
        timeLabelMode,
        mainView,
        scorecardColumns,
      },
    };
    const json = JSON.stringify(exportObj, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'roadmap.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadJSON = (data, rawJson) => {
    setRoadmapData(data);
    const bounds = getTimelineBounds(data.workstreams);
    setTimelineBounds(bounds);
    setParseError('');
    setInputText(roadmapToText(data));

    try {
      const parsed = rawJson ? JSON.parse(rawJson) : null;
      if (parsed?.schemaVersion && parsed?.settings) {
        const s = parsed.settings;
        setWeAreHereDate(s.weAreHereDate ? new Date(s.weAreHereDate) : new Date());
        setWeAreHereColor(s.weAreHereColor ?? '#ef4444');
        setWorkstreamColors(() => {
          const next = {};
          data.workstreams.forEach((ws, i) => {
            next[ws.name] = (s.workstreamColors ?? {})[ws.name] || DEFAULT_COLORS[i % DEFAULT_COLORS.length];
          });
          return next;
        });
        setShowGrid(s.showGrid ?? true);
        setShowBackground(s.showBackground ?? true);
        setRowHeight(s.rowHeight ?? 28);
        setLabelMode(s.labelMode ?? 'bar');
        setViewStart(s.viewStart ? new Date(s.viewStart) : null);
        setViewEnd(s.viewEnd ? new Date(s.viewEnd) : null);
        let loadedScale = s.timelineScale ?? 'months';
        let loadedLabel = s.timeLabelMode ?? 'calendar';
        if (loadedScale === 'quarters') {
          loadedLabel = 'calendar';
        } else if (loadedLabel !== 'calendar') {
          const labelScale = { relativeYears: 'years', relativeMonths: 'months', relativeWeeks: 'weeks' };
          loadedScale = labelScale[loadedLabel] ?? loadedScale;
        }
        setTimelineScale(loadedScale);
        setTimeLabelMode(loadedLabel);
        setMainView(s.mainView ?? 'gantt');
        setScorecardColumns(s.scorecardColumns ?? 3);
      } else {
        setWorkstreamColors((prev) => {
          const next = {};
          data.workstreams.forEach((ws, i) => {
            next[ws.name] = prev[ws.name] || DEFAULT_COLORS[i % DEFAULT_COLORS.length];
          });
          return next;
        });
        setViewStart(parsed?.viewStart ? new Date(parsed.viewStart) : null);
        setViewEnd(parsed?.viewEnd ? new Date(parsed.viewEnd) : null);
      }
    } catch {
      setWorkstreamColors((prev) => {
        const next = {};
        data.workstreams.forEach((ws, i) => {
          next[ws.name] = prev[ws.name] || DEFAULT_COLORS[i % DEFAULT_COLORS.length];
        });
        return next;
      });
    }
  };

  const effectiveBounds =
    viewStart && viewEnd && viewStart < viewEnd && timelineBounds
      ? { start: viewStart, end: viewEnd }
      : timelineBounds;

  return (
    <div className="app-root">
      {/* ── App Header ──────────────────────────────────────────────────────── */}
      <header className="app-header">
        <div className="app-header-left">
          <button
            className="sidebar-toggle"
            onClick={() => setSidebarOpen((v) => !v)}
            title="Toggle sidebar"
          >
            ☰
          </button>
          <span className="app-brand">Roadmap Timeline</span>
        </div>
        <div className="app-header-right">
          <button className="btn btn-ghost btn-sm" onClick={handleSaveJSON} title="Save as JSON">
            💾 Save JSON
          </button>
          <a
            href="https://github.com"
            className="btn btn-ghost btn-sm"
            style={{ textDecoration: 'none' }}
          >
            Help
          </a>
        </div>
      </header>

      <div className="app-body">
        {/* ── Sidebar ──────────────────────────────────────────────────────── */}
        {sidebarOpen && (
          <aside className="sidebar">
            <div className="sidebar-tabs">
              <button
                className={`sidebar-tab ${activeTab === 'input' ? 'active' : ''}`}
                onClick={() => setActiveTab('input')}
              >
                Input
              </button>
              <button
                className={`sidebar-tab ${activeTab === 'controls' ? 'active' : ''}`}
                onClick={() => setActiveTab('controls')}
              >
                Controls
              </button>
            </div>

            {activeTab === 'input' && (
              <InputPanel
                value={inputText}
                onChange={setInputText}
                onParse={handleParse}
                onLoad={handleLoadJSON}
              />
            )}

            {activeTab === 'controls' && (
              <ControlPanel
                roadmapData={roadmapData}
                workstreamColors={workstreamColors}
                onWorkstreamColorChange={handleWorkstreamColorChange}
                weAreHereDate={weAreHereDate}
                onWeAreHereChange={setWeAreHereDate}
                weAreHereColor={weAreHereColor}
                onWeAreHereColorChange={setWeAreHereColor}
                showGrid={showGrid}
                onShowGridChange={setShowGrid}
                showBackground={showBackground}
                onShowBackgroundChange={setShowBackground}
                rowHeight={rowHeight}
                onRowHeightChange={setRowHeight}
                svgRef={svgRef}
                labelMode={labelMode}
                onLabelModeChange={setLabelMode}
                viewStart={viewStart}
                onViewStartChange={setViewStart}
                viewEnd={viewEnd}
                onViewEndChange={setViewEnd}
                timelineScale={timelineScale}
                onTimelineScaleChange={handleTimelineScaleChange}
                timeLabelMode={timeLabelMode}
                onTimeLabelModeChange={handleTimeLabelModeChange}
                mainView={mainView}
                scorecardColumns={scorecardColumns}
                onScorecardColumnsChange={setScorecardColumns}
                scorecardRef={scorecardRef}
                scorecardTotalPages={scorecardTotalPages}
              />
            )}
          </aside>
        )}

        {/* ── Chart area ───────────────────────────────────────────────────── */}
        <main className="chart-area">
          {parseError && (
            <div className="parse-error">
              ⚠ {parseError}
            </div>
          )}

          {/* ── View tabs (Gantt | Scorecard) ── */}
          <div className="view-tabs">
            <button
              className={`view-tab ${mainView === 'gantt' ? 'active' : ''}`}
              onClick={() => setMainView('gantt')}
            >
              Gantt
            </button>
            <button
              className={`view-tab ${mainView === 'scorecard' ? 'active' : ''}`}
              onClick={() => setMainView('scorecard')}
            >
              Scorecard
            </button>
          </div>

          {mainView === 'gantt' ? (
            <div className="chart-scroll-wrapper" ref={chartContainerRef}>
              <RoadmapChart
                roadmapData={roadmapData}
                timelineBounds={effectiveBounds}
                weAreHereDate={weAreHereDate}
                weAreHereColor={weAreHereColor}
                workstreamColors={workstreamColors}
                showGrid={showGrid}
                showBackground={showBackground}
                rowHeight={rowHeight}
                onWeAreHereChange={setWeAreHereDate}
                svgRef={svgRef}
                containerWidth={containerWidth}
                labelMode={labelMode}
                timelineScale={timelineScale}
                timeLabelMode={timeLabelMode}
              />
            </div>
          ) : (
            <div className="chart-scroll-wrapper">
              <ScorecardView
                ref={scorecardRef}
                roadmapData={roadmapData}
                columns={scorecardColumns}
                onTotalPagesChange={setScorecardTotalPages}
              />
            </div>
          )}

          {mainView === 'gantt' && (
            <p className="chart-hint">
              Drag the <span style={{ color: '#ef4444' }}>red dashed line</span> to move "We Are Here" · Use <kbd>Ctrl+Enter</kbd> to re-parse
            </p>
          )}
        </main>
      </div>
    </div>
  );
}
