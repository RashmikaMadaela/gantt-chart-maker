/* ===================================================================
   PDF Export — Renders the Gantt chart to a single-page landscape PDF
   using jsPDF + canvas-to-image conversion.
   =================================================================== */
(function () {
  'use strict';

  function exportPDF(data) {
    // Validate
    if (!data || !data.groups || !data.groups.length) {
      alert('Please add at least one group with tasks before exporting.');
      return;
    }
    if (!data.startDate || !data.endDate) {
      alert('Please set the project start and end dates before exporting.');
      return;
    }

    // Create offscreen canvas and render at 2× for crisp text
    var canvas = document.createElement('canvas');
    var ok = ChartRenderer.render(canvas, data, true);
    if (!ok) {
      alert('Cannot export — chart has no renderable data.');
      return;
    }

    // Get image data from canvas
    var imgData = canvas.toDataURL('image/png', 1.0);

    // Create landscape A4 PDF
    var jsPDF = window.jspdf.jsPDF;
    var pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4'
    });

    var pageW = 297;
    var pageH = 210;
    var margin = 8;
    var maxW = pageW - 2 * margin;
    var maxH = pageH - 2 * margin;

    // Scale to fit while maintaining aspect ratio
    var aspect = canvas.width / canvas.height;
    var imgW, imgH;

    if (aspect > maxW / maxH) {
      imgW = maxW;
      imgH = maxW / aspect;
    } else {
      imgH = maxH;
      imgW = maxH * aspect;
    }

    var x = margin + (maxW - imgW) / 2;
    var y = margin + (maxH - imgH) / 2;

    pdf.addImage(imgData, 'PNG', x, y, imgW, imgH);

    // Generate filename from title
    var filename = (data.title || 'gantt-chart')
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();

    pdf.save(filename + '.pdf');
  }

  window.PDFExport = { exportPDF: exportPDF };
})();
