import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { CalculationResult } from '../models';

@Injectable({ providedIn: 'root' })
export class PdfShareService {

  private async yieldExecution(): Promise<void> {
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      await new Promise<void>((resolve) => (window as any).requestIdleCallback(() => resolve()));
    } else {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }

  private getColumnWidths(tableWidth: number): number[] {
    const colPercentages = [20, 15, 15, 10, 20, 20];
    return colPercentages.map((p) => (p / 100) * tableWidth);
  }

  async shareHistoryAsPdf(calculationResults: CalculationResult[], interestTotal: number, grandTotal: number): Promise<void> {
    if (!calculationResults || !calculationResults.length) {
      return;
    }

    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 40;
    const tableWidth = pageWidth - 2 * margin;
    const colWidths = this.getColumnWidths(tableWidth);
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
    const rowsPerTick = 20;

    for (let i = 0; i < calculationResults.length; i++) {
      if (i > 0 && i % rowsPerTick === 0) {
        await this.yieldExecution();
      }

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
      rowData.forEach((data, ci) => {
        const colEndX = x + colWidths[ci];
        doc.text(data, colEndX, y, { align: 'right' });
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

    if (Capacitor.getPlatform() === 'web') {
      const blob = doc.output('blob');
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return;
    }

    const fileName = `interest-history-${Date.now()}.pdf`;
    const dataUri = doc.output('datauristring');
    const base64 = dataUri.split(',')[1] || '';

    const writeResult = await Filesystem.writeFile({
      path: fileName,
      data: base64,
      directory: Directory.Cache
    });

    await Share.share({
      title: 'Interest calculation history',
      text: 'Sharing interest calculation history PDF.',
      url: writeResult.uri
    });
  }
}