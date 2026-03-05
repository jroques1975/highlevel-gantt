/**
 * Export the SVG element to a PNG file download.
 * @param {SVGElement} svgEl
 * @param {string} filename
 * @param {number} scale  pixel density multiplier (2 = retina)
 */
export async function exportToPNG(svgEl, filename = 'roadmap.png', scale = 2) {
  const svgData = serializeSVG(svgEl);
  const { width, height } = getSVGDimensions(svgEl);

  const canvas = await svgToCanvas(svgData, width, height, scale);
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

/**
 * Export the SVG element to a PDF file download.
 */
export async function exportToPDF(svgEl, filename = 'roadmap.pdf') {
  const svgData = serializeSVG(svgEl);
  const { width, height } = getSVGDimensions(svgEl);
  const scale = 2;

  const canvas = await svgToCanvas(svgData, width, height, scale);
  const imgData = canvas.toDataURL('image/png');

  const { jsPDF } = await import('jspdf');
  const orientation = width > height ? 'landscape' : 'portrait';
  const pdf = new jsPDF({ orientation, unit: 'pt', format: [width, height] });
  pdf.addImage(imgData, 'PNG', 0, 0, width, height);
  pdf.save(filename);
}

/**
 * Export an SVG element as an SVG file download.
 */
export function exportToSVG(svgEl, filename = 'export.svg') {
  const clone = svgEl.cloneNode(true);
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg.setAttribute('width', svgEl.getAttribute('width') || svgEl.viewBox.baseVal.width);
  bg.setAttribute('height', svgEl.getAttribute('height') || svgEl.viewBox.baseVal.height);
  bg.setAttribute('fill', 'white');
  clone.insertBefore(bg, clone.firstChild);
  const data = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([data], { type: 'image/svg+xml' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: filename });
  a.click();
  URL.revokeObjectURL(a.href);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function serializeSVG(svgEl) {
  // Inline all computed styles so fonts/colors survive serialization
  const clone = svgEl.cloneNode(true);

  // Ensure white background rect is first child
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg.setAttribute('width', svgEl.getAttribute('width') || svgEl.viewBox.baseVal.width);
  bg.setAttribute('height', svgEl.getAttribute('height') || svgEl.viewBox.baseVal.height);
  bg.setAttribute('fill', 'white');
  clone.insertBefore(bg, clone.firstChild);

  return new XMLSerializer().serializeToString(clone);
}

function getSVGDimensions(svgEl) {
  const vb = svgEl.viewBox?.baseVal;
  const w =
    parseFloat(svgEl.getAttribute('width')) ||
    (vb && vb.width) ||
    svgEl.getBoundingClientRect().width;
  const h =
    parseFloat(svgEl.getAttribute('height')) ||
    (vb && vb.height) ||
    svgEl.getBoundingClientRect().height;
  return { width: w, height: h };
}

function svgToCanvas(svgData, width, height, scale) {
  return new Promise((resolve, reject) => {
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}
