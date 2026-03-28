/// <reference lib="webworker" />

import { jsPDF } from 'jspdf';

interface PdfRequest {
  calculationResults: any[];
  interestTotal: number;
  grandTotal: number;
}

addEventListener('message', ({ data }: MessageEvent<PdfRequest>) => {
  const { calculationResults, interestTotal, grandTotal } = data;

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const tableWidth = pageWidth - 2 * margin;
  const colPercentages = [20, 15, 15, 10, 20, 20];
  const colWidths = colPercentages.map((p) => (p / 100) * tableWidth);
  const tableTop = 100;
  const rowHeight = 20;
  const headers = ['Principal', 'From', 'To', 'Interest', 'Duration', 'Total'];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Interest Calculator - Calculation History', margin, 50);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(`Generated: ${new Date().toLocaleString()}`, margin, 70);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  let x = margin;
  headers.forEach((header, i) => {
    const colEndX = x + colWidths[i];
    doc.text(header, colEndX, tableTop, { align: 'right' });
    x += colWidths[i];
  });
  doc.line(margin, tableTop + 5, margin + tableWidth, tableTop + 5);

  doc.setFont('helvetica', 'normal');
  let y = tableTop + rowHeight;

  for (let i = 0; i < calculationResults.length; i++) {
    if (y > pageHeight - margin) {
      doc.addPage();
      y = margin + rowHeight;
    }

    const r = calculationResults[i];
    const rowData = [
      `${r.principalAmount} @ ${r.rate}% pm`,
      r.date,
      r.toDate || '',
      `${r.interestAmount}`,
      r.duration,
      `${r.total}`
    ];

    x = margin;
    rowData.forEach((d, ci) => {
      const colEndX = x + colWidths[ci];
      doc.text(d, colEndX, y, { align: 'right' });
      x += colWidths[ci];
    });

    y += rowHeight;
  }

  y += 10;
  if (y > pageHeight - margin) {
    doc.addPage();
    y = margin;
  }
  doc.setFont('helvetica', 'bold');
  doc.text(`Grand Total: ${grandTotal} (Interest: ${interestTotal})`, margin, y);

  const base64 = doc.output('datauristring').split(',')[1] || '';
  const arrayBuffer = doc.output('arraybuffer');

  postMessage({ base64, arrayBuffer }, [arrayBuffer] as any);
});
