import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { CalculationResult } from '../models';

interface PdfWorkerResult {
  base64: string;
  arrayBuffer: ArrayBuffer;
}

@Injectable({ providedIn: 'root' })
export class PdfShareService {

  private generatePdfInWorker(
  calculationResults: CalculationResult[],
  interestTotal: number,
  grandTotal: number
): Promise<PdfWorkerResult> {
  return new Promise((resolve, reject) => {
    const workerCode = `
      self.onmessage = async function({ data }) {
        const { calculationResults, interestTotal, grandTotal } = data;

        // Dynamically import jsPDF
        const { jsPDF } = await import('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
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
        doc.text(\`Generated: \${new Date().toLocaleString()}\`, margin, 70);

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
            \`\${r.principalAmount} @ \${r.rate}% pm\`,
            r.fromDate?.toLocaleDateString() || '',
            r.toDate?.toLocaleDateString() || '',
            \`\${r.interestAmount}\`,
            r.duration,
            \`\${r.total}\`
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
        doc.text(\`Grand Total: \${grandTotal} (Interest: \${interestTotal})\`, margin, y);

        const base64 = doc.output('datauristring').split(',')[1] || '';
        const arrayBuffer = doc.output('arraybuffer');

        self.postMessage({ base64, arrayBuffer }, [arrayBuffer]);
      };
    `;

    const blob = new Blob([workerCode], { type: 'application/javascript' });
    const worker = new Worker(URL.createObjectURL(blob));

    worker.onmessage = ({ data }) => {
      resolve(data);
      worker.terminate();
    };
    worker.onerror = (err) => {
      reject(err);
      worker.terminate();
    };
    worker.postMessage({ calculationResults, interestTotal, grandTotal });
  });
}

  async shareHistoryAsPdf(calculationResults: CalculationResult[], interestTotal: number, grandTotal: number): Promise<void> {
    if (!calculationResults || !calculationResults.length) {
      return;
    }

    const result = await this.generatePdfInWorker(calculationResults, interestTotal, grandTotal);

    if (Capacitor.getPlatform() === 'web') {
      const blob = new Blob([result.arrayBuffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return;
    }

    const fileName = `interest-history-${Date.now()}.pdf`;

    const writeResult = await Filesystem.writeFile({
      path: fileName,
      data: result.base64,
      directory: Directory.Cache
    });

    await Share.share({
      title: 'Interest calculation history',
      text: 'Sharing interest calculation history PDF.',
      url: writeResult.uri
    });
  }
}
