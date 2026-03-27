import React, { useState, useRef, useEffect, useCallback } from 'react';
import RoadmapChart, { DEFAULT_COLORS } from './components/RoadmapChart.jsx';
import InputPanel from './components/InputPanel.jsx';
import ControlPanel from './components/ControlPanel.jsx';
import ScorecardView from './components/ScorecardView.jsx';
import OrgChartInputPanel from './components/OrgChartInputPanel.jsx';
import OrgChartView from './components/OrgChartView.jsx';
import OrgChartControlPanel from './components/OrgChartControlPanel.jsx';
import { parseRoadmapText, serializeRoadmap, roadmapToText } from './utils/parseRoadmap.js';
import { getTimelineBounds } from './utils/dateUtils.js';
import {
  parseOrgText,
  validateOrgData,
  orgChartToText,
  serializeOrgChart,
} from './utils/parseOrgChart.js';

// ---------------------------------------------------------------------------
// Default Gantt sample
// ---------------------------------------------------------------------------
const DEFAULT_GANTT_INPUT = `Title: TPM/TPO/RGM Implementation Example (Phased)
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
// Default Org Chart sample
// ---------------------------------------------------------------------------
const DEFAULT_ORG_INPUT = `Title: Finance Transformation Org Chart
Chart Type: Org

People:
- ceo  | Maria Lopez    | Chief Executive Officer   | Executive             | NONE | NONE
- cfo  | Daniel Reed    | Chief Financial Officer   | Finance               | ceo  | NONE
- cio  | Sarah Kim      | Chief Information Officer | IT                    | ceo  | NONE
- dto1 | Javier Roques  | Sr. Project Manager, DTO  | Digital Transformation| cfo  | cio
- fin1 | Laura Chen     | Finance Director          | Finance               | cfo  | NONE
- it1  | Michael Torres | ERP Program Lead          | IT                    | cio  | cfo
`;

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------
export default function App() {
  // ── Chart engine ──────────────────────────────────────────────────────────
  const [chartEngine, setChartEngine] = useState('gantt'); // 'gantt' | 'org'

  // ── Gantt state ───────────────────────────────────────────────────────────
  const [inputText, setInputText] = useState(DEFAULT_GANTT_INPUT);
  const [roadmapData, setRoadmapData] = useState(() => parseRoadmapText(DEFAULT_GANTT_INPUT));
  const [timelineBounds, setTimelineBounds] = useState(() => {
    const data = parseRoadmapText(DEFAULT_GANTT_INPUT);
    return getTimelineBounds(data.workstreams);
  });
  const [parseError, setParseError] = useState('');
  const [weAreHereDate, setWeAreHereDate] = useState(new Date());
  const [weAreHereColor, setWeAreHereColor] = useState('#ef4444');
  const [workstreamColors, setWorkstreamColors] = useState({});
  const [showGrid, setShowGrid] = useState(true);
  const [showBackground, setShowBackground] = useState(true);
  const [rowHeight, setRowHeight] = useState(28);
  const [labelMode, setLabelMode] = useState('bar');
  const [viewStart, setViewStart] = useState(null);
  const [viewEnd, setViewEnd] = useState(null);
  const [timelineScale, setTimelineScale] = useState('months');
  const [timeLabelMode, setTimeLabelMode] = useState('calendar');
  const [mainView, setMainView] = useState('gantt');
  const [scorecardColumns, setScorecardColumns] = useState(3);
  const [scorecardTotalPages, setScorecardTotalPages] = useState(1);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState('input');

  // ── Org Chart state ───────────────────────────────────────────────────────
  const [orgInputText, setOrgInputText] = useState(DEFAULT_ORG_INPUT);
  const [orgData, setOrgData] = useState(null);
  const [orgParseError, setOrgParseError] = useState('');
  const [orgActiveTab, setOrgActiveTab] = useState('input');

  // ── Refs ──────────────────────────────────────────────────────────────────
  const svgRef = useRef(null);
  const chartContainerRef = useRef(null);
  const scorecardRef = useRef(null);
  const orgRef = useRef(null);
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

  // ── Gantt handlers ────────────────────────────────────────────────────────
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

  // Keyboard shortcut: Ctrl+Enter to parse (whichever engine is active)
  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        if (chartEngine === 'org') handleOrgParse();
        else handleParse();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleParse, chartEngine]); // handleOrgParse added via closure below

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

  const handleSaveGanttJSON = () => {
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

  const handleLoadGanttJSON = (data, rawJson) => {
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

  // ── Org Chart handlers ────────────────────────────────────────────────────
  const handleOrgParse = useCallback(() => {
    try {
      const data = parseOrgText(orgInputText);
      const errors = validateOrgData(data);
      if (errors.length > 0) {
        setOrgParseError(errors.join('\n'));
        return;
      }
      setOrgData(data);
      setOrgParseError('');
    } catch (e) {
      setOrgParseError(`Parse error: ${e.message}`);
    }
  }, [orgInputText]);

  const handleOrgLoad = (data) => {
    setOrgData(data);
    setOrgInputText(orgChartToText(data));
    setOrgParseError('');
  };

  const handleSaveOrgJSON = () => {
    if (!orgData) return;
    const json = serializeOrgChart(orgData);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const filename =
      (orgData.title || 'org-chart')
        .replace(/[^a-z0-9\s]/gi, '')
        .trim()
        .replace(/\s+/g, '_')
        .toLowerCase() + '.json';
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ── Derived ───────────────────────────────────────────────────────────────
  const effectiveBounds =
    viewStart && viewEnd && viewStart < viewEnd && timelineBounds
      ? { start: viewStart, end: viewEnd }
      : timelineBounds;

  // ── Render ────────────────────────────────────────────────────────────────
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

        {/* ── Engine switcher ──────────────────────────────────────────────── */}
        <div className="engine-switcher">
          <button
            className={`engine-btn ${chartEngine === 'gantt' ? 'active' : ''}`}
            onClick={() => setChartEngine('gantt')}
          >
            Gantt
          </button>
          <button
            className={`engine-btn ${chartEngine === 'org' ? 'active' : ''}`}
            onClick={() => setChartEngine('org')}
          >
            Org Chart
          </button>
        </div>

        <div className="app-header-right">
          {chartEngine === 'gantt' ? (
            <button className="btn btn-ghost btn-sm" onClick={handleSaveGanttJSON} title="Save as JSON">
              💾 Save JSON
            </button>
          ) : (
            <button className="btn btn-ghost btn-sm" onClick={handleSaveOrgJSON} title="Save org chart as JSON">
              💾 Save JSON
            </button>
          )}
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
        {/* ── Sidebar ────────────────────────────────────────────────────────── */}
        {sidebarOpen && chartEngine === 'gantt' && (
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
                onLoad={handleLoadGanttJSON}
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

        {sidebarOpen && chartEngine === 'org' && (
          <aside className="sidebar">
            <div className="sidebar-tabs">
              <button
                className={`sidebar-tab ${orgActiveTab === 'input' ? 'active' : ''}`}
                onClick={() => setOrgActiveTab('input')}
              >
                Input
              </button>
              <button
                className={`sidebar-tab ${orgActiveTab === 'controls' ? 'active' : ''}`}
                onClick={() => setOrgActiveTab('controls')}
              >
                Controls
              </button>
            </div>

            {orgActiveTab === 'input' && (
              <OrgChartInputPanel
                value={orgInputText}
                onChange={setOrgInputText}
                onParse={handleOrgParse}
                onLoad={handleOrgLoad}
              />
            )}

            {orgActiveTab === 'controls' && (
              <OrgChartControlPanel orgRef={orgRef} orgData={orgData} />
            )}
          </aside>
        )}

        {/* ── Chart area ─────────────────────────────────────────────────────── */}
        <main className="chart-area">

          {/* ── GANTT ENGINE ─────────────────────────────────────────────────── */}
          {chartEngine === 'gantt' && (
            <>
              {parseError && (
                <div className="parse-error">⚠ {parseError}</div>
              )}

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
            </>
          )}

          {/* ── ORG CHART ENGINE ─────────────────────────────────────────────── */}
          {chartEngine === 'org' && (
            <>
              {orgParseError && (
                <div className="parse-error org-parse-error">
                  ⚠ {orgParseError}
                </div>
              )}

              <div className="chart-scroll-wrapper">
                <OrgChartView ref={orgRef} orgData={orgData} />
              </div>

              <p className="chart-hint">
                Use <kbd>Ctrl+Enter</kbd> to re-parse · Export via Controls tab
              </p>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
