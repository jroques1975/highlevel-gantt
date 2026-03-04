import React, { useState } from 'react';
import { deserializeRoadmap, parseCSV } from '../utils/parseRoadmap.js';

export default function InputPanel({ value, onChange, onParse, onLoad }) {
  const [dragOver, setDragOver] = useState(false);

  const handleSave = () => {
    // Trigger a download of the current text as .txt
    const blob = new Blob([value], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'roadmap-input.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const processFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target.result;
      if (file.name.endsWith('.json')) {
        try {
          const data = deserializeRoadmap(text);
          onLoad?.(data, text);
        } catch {
          alert('Invalid JSON roadmap file.');
        }
      } else if (file.name.endsWith('.csv')) {
        try {
          const data = parseCSV(text);
          onLoad?.(data);
        } catch (err) {
          alert(`CSV parse error: ${err.message}`);
        }
      } else {
        // Plain .txt — put raw text into the textarea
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

  return (
    <div className="input-panel">
      <div className="panel-header">
        <span className="panel-title">Roadmap Input</span>
        <div className="panel-header-actions">
          <label className="btn btn-ghost btn-sm" title="Upload .txt, .json or .csv file">
            Upload
            <input type="file" accept=".txt,.json,.csv" style={{ display: 'none' }} onChange={handleFileUpload} />
          </label>
          <button className="btn btn-ghost btn-sm" onClick={handleSave} title="Save input as .txt">
            Save
          </button>
        </div>
      </div>

      <textarea
        className={`roadmap-textarea ${dragOver ? 'drag-over' : ''}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        placeholder={`Title: My Roadmap\nTime Scale: Monthly\n\nWorkstreams:\n\nMobile:\n- Feature A | Mar 2026 | May 2026\n- Feature B | May 2026 | Jul 2026\n\nBackend:\n- API design | Apr 2026 | Jun 2026`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      />

      <button className="btn btn-primary parse-btn" onClick={onParse}>
        ▶ Parse &amp; Render
      </button>

      <p className="input-hint">
        Text: <code>- Label | Start Mon YYYY | End Mon YYYY</code><br />
        CSV: <code>Section, Task, Start, End</code> or <code>Section, Task, Label, Start, End</code>
      </p>
    </div>
  );
}
