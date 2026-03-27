import React from 'react';

function safeFilename(title = 'org-chart') {
  return title
    .replace(/[^a-z0-9\s]/gi, '')
    .trim()
    .replace(/\s+/g, '_')
    .toLowerCase()
    .replace(/^_|_$/g, '') || 'org-chart';
}

export default function OrgChartControlPanel({ orgRef, orgData }) {
  const handleExportSVG = () => {
    if (!orgRef?.current) return;
    orgRef.current.exportSVG(safeFilename(orgData?.title) + '.svg');
  };

  const handleExportPDF = async () => {
    if (!orgRef?.current) return;
    try {
      await orgRef.current.exportPDF(safeFilename(orgData?.title) + '.pdf');
    } catch (e) {
      console.error('PDF export failed', e);
      alert('PDF export failed. See console for details.');
    }
  };

  return (
    <div className="control-panel">
      <section className="cp-section">
        <h3 className="cp-section-title">Export</h3>
        <div className="cp-row gap-2">
          <button className="btn btn-secondary flex-1" onClick={handleExportSVG}>
            ⬇ SVG
          </button>
          <button className="btn btn-primary flex-1" onClick={handleExportPDF}>
            ⬇ PDF
          </button>
        </div>
      </section>

      <section className="cp-section">
        <p style={{ fontSize: 12, color: '#64748b', lineHeight: 1.6 }}>
          Layout is computed automatically top-down.<br />
          Nodes are color-coded by department.
        </p>
      </section>
    </div>
  );
}
