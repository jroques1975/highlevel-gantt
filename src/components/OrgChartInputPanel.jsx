import React, { useState } from 'react';
import {
  deserializeOrgChart,
  downloadOrgCsvTemplate,
  importOrgFile,
  orgChartToText,
  validateOrgData,
} from '../utils/parseOrgChart.js';

export default function OrgChartInputPanel({ value, onChange, onParse, onLoad }) {
  const [dragOver, setDragOver] = useState(false);
  const [importErrors, setImportErrors] = useState([]);
  const [importing, setImporting] = useState(false);

  // Handle .txt and .json uploads (existing behaviour)
  const processFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target.result;
      if (file.name.endsWith('.json')) {
        try {
          const data = deserializeOrgChart(text);
          const validationErrors = validateOrgData(data);
          if (validationErrors.length > 0) {
            setImportErrors(validationErrors);
          } else {
            setImportErrors([]);
            onLoad?.(data);
          }
        } catch (err) {
          alert(`Could not load file: ${err.message}`);
        }
      } else {
        onChange(text);
      }
    };
    reader.readAsText(file);
  };

  const handleFileUpload = (e) => {
    processFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    processFile(e.dataTransfer.files?.[0]);
  };

  // Handle .csv and .xlsx imports
  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImporting(true);
    setImportErrors([]);
    try {
      const { data, errors } = await importOrgFile(file);
      if (data) {
        const validationErrors = validateOrgData(data);
        const allErrors = [...errors, ...validationErrors];
        setImportErrors(allErrors);
        if (validationErrors.length === 0) {
          onLoad?.(data);
          // Also reflect the imported data in the textarea
          onChange(orgChartToText(data));
        }
      } else {
        setImportErrors(errors);
      }
    } catch (err) {
      setImportErrors([err.message]);
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadCsv = () => {
    try { downloadOrgCsvTemplate(); } catch (e) { alert(e.message); }
  };

  return (
    <div className="input-panel">
      <div className="panel-header">
        <span className="panel-title">Org Chart Input</span>
        <div className="panel-header-actions">
          <label className="btn btn-ghost btn-sm" title="Upload .txt or .json file">
            Upload JSON
            <input
              type="file"
              accept=".txt,.json"
              style={{ display: 'none' }}
              onChange={handleFileUpload}
            />
          </label>
          <label
            className="btn btn-ghost btn-sm"
            title="Import org chart from CSV or Excel file"
            style={{ opacity: importing ? 0.6 : 1, pointerEvents: importing ? 'none' : 'auto' }}
          >
            {importing ? 'Importing…' : 'Import File'}
            <input
              type="file"
              accept=".csv"
              style={{ display: 'none' }}
              onChange={handleImport}
            />
          </label>
        </div>
      </div>

      <textarea
        className={`roadmap-textarea ${dragOver ? 'drag-over' : ''}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        placeholder={`Title: My Org Chart\nChart Type: Org\n\nPeople:\n- id | Full Name | Job Title | Department | managerId | dottedLineManagerIds`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      />

      {importErrors.length > 0 && (
        <div className="parse-error" style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>
          {importErrors.length === 1
            ? `⚠ ${importErrors[0]}`
            : `⚠ ${importErrors.length} issue${importErrors.length > 1 ? 's' : ''} found:\n${importErrors.map((e) => `• ${e}`).join('\n')}`}
          <div style={{ marginTop: 6 }}>
            <button
              className="btn btn-ghost btn-sm"
              style={{ fontSize: 11 }}
              onClick={() => {
                const text = importErrors.map((e) => `• ${e}`).join('\n');
                const blob = new Blob([text], { type: 'text/plain' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'import-errors.txt';
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              ⬇ Download Errors
            </button>
          </div>
        </div>
      )}

      <button className="btn btn-primary parse-btn" onClick={onParse}>
        ▶ Parse &amp; Render
      </button>

      <button
        className="btn btn-ghost btn-sm"
        style={{ marginTop: 8, width: '100%' }}
        onClick={handleDownloadCsv}
        title="Download a sample CSV template"
      >
        ⬇ CSV Template
      </button>

      <p className="input-hint">
        Format: <code>- id | Name | Title | Department | managerId | dottedLineManagerIds</code><br />
        Use <code>NONE</code> for no manager / no dotted line. Separate multiple dotted managers with <code>;</code>.{' '}
        Import via <strong>Import File</strong> (.csv).
      </p>
    </div>
  );
}
