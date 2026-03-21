import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { jsPDF } from 'jspdf';
import { StorageService } from './services/storage.service';
import { CalculationResult, InterestType, TimeDifference } from './models';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AppComponent implements OnInit {
  title = 'interest-calculator';
  myForm!: FormGroup;
  isLoading = false;
  today = new Date();
  duration: string = '';
  interest!: number;
  calculationResults: CalculationResult[] = [];
  interestTotal: number = 0;
  grandTotal: number = 0;

  constructor(
    private formBuilder: FormBuilder,
    private datePipe: DatePipe,
    private storageService: StorageService,
    private cdr: ChangeDetectorRef
  ) {}

  async ngOnInit() {
    this.initializeForm();
    await this.loadHistory();
  }

  async onSubmit(form: FormGroup) {
    if (form.invalid) {
      return;
    }

    this.duration = '';
    const formValue = form.value;

    const includeEndDate = Boolean(formValue.includeEndDate);
    const interestType: InterestType = (formValue.interestType as InterestType) || 'compound';

    const fromDate = this.toDateOnly(new Date(formValue.fromDate));
    const toDateRaw = this.toDateOnly(new Date(formValue.toDate));
    const toDate = includeEndDate ? this.addDays(toDateRaw, 1) : toDateRaw;

    const timeDiff: TimeDifference = this.calcDuration(
      fromDate,
      toDate
    );

    if (timeDiff.years > 0) this.duration += timeDiff.years + "Y/";
    if (timeDiff.months > 0) this.duration += timeDiff.months + "M/";
    this.duration += timeDiff.days + "Days";

    this.interest = interestType === 'simple'
      ? this.calculateSimpleInterest(formValue.principalAmount, formValue.rate, timeDiff)
      : this.calculateCompoundInterest(formValue.principalAmount, formValue.rate, timeDiff);

    // Create calculation result
    const result: CalculationResult = {
      principalAmount: formValue.principalAmount,
      duration: this.duration,
      interestAmount: this.interest - formValue.principalAmount,
      total: this.interest,
      date: formValue.fromDate,
      toDate: formValue.toDate,
      interestType,
      includeEndDate
    };

    // Add to results array
    this.calculationResults = [result, ...this.calculationResults];
    this.interestTotal += result.interestAmount;
    this.grandTotal += result.total;

    // Save to storage
    await this.saveHistory();
    this.cdr.markForCheck();
  }

  async clearHistory() {
    this.calculationResults = [];
    this.interestTotal = 0;
    this.grandTotal = 0;
    await this.storageService.clearHistory();
    this.cdr.markForCheck();
  }

  async shareHistoryAsPdf() {
    if (!this.calculationResults.length) {
      return;
    }

    try {
      const doc = new jsPDF({ unit: 'pt', format: 'a4' });

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 40;
      const maxWidth = pageWidth - (margin * 2);
      const lineHeight = 16;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.text('Interest Calculator - Calculation History', margin, 50);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.text(`Generated: ${new Date().toLocaleString()}`, margin, 70);

      let y = 100;

      const lines: string[] = [
        `Grand Total: ${this.grandTotal} (Interest: ${this.interestTotal})`,
        ''
      ];

      for (const r of this.calculationResults) {
        const meta = [
          r.interestType ?? 'compound',
          r.includeEndDate ? 'include end date' : 'exclude end date'
        ].join(', ');

        lines.push(
          `From: ${r.date}${r.toDate ? `  To: ${r.toDate}` : ''}`,
          `Principal: ₹${r.principalAmount}  Duration: ${r.duration}  (${meta})`,
          `Interest: ₹${r.interestAmount}  Total: ₹${r.total}`,
          '—'
        );
      }

      for (const block of lines) {
        const wrapped = doc.splitTextToSize(block, maxWidth);
        for (const w of wrapped) {
          if (y > pageHeight - margin) {
            doc.addPage();
            y = margin;
          }
          doc.text(w, margin, y);
          y += lineHeight;
        }
      }

      // Web fallback: open PDF in a new tab.
      if (Capacitor.getPlatform() === 'web') {
        const blob = doc.output('blob');
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        return;
      }

      // Native: write to cache and share via OS share sheet.
      const fileName = `interest-history-${Date.now()}.pdf`;
      const dataUri = doc.output('datauristring');
      const base64 = dataUri.split(',')[1] ?? '';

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
    } catch (error) {
      console.error('Error sharing PDF:', error);
    }
  }

  // TrackBy function for *ngFor optimization
  trackByDate(index: number, result: CalculationResult): string {
    return `${result.date}-${index}`;
  }

  // private methods start
  private initializeForm() {
    const todayStr = this.datePipe.transform(this.today, "yyyy-MM-dd", "IST", "en-US") || '';
    this.myForm = this.formBuilder.group({
      interestType: ['compound', Validators.required],
      principalAmount: [10000, Validators.required],
      rate: ['1', Validators.required],
      fromDate: [todayStr, Validators.required],
      toDate: [todayStr, Validators.required],
      includeEndDate: [true]
    });
  }

  private async loadHistory() {
    try {
      this.isLoading = true;
      const [results, totals] = await Promise.all([
        this.storageService.loadHistory(),
        this.storageService.loadTotals()
      ]);

      this.calculationResults = results;
      this.interestTotal = totals.interestTotal;
      this.grandTotal = totals.grandTotal;
      this.cdr.markForCheck();
    } catch (error) {
      console.error('Error loading history:', error);
    } finally {
      this.isLoading = false;
      this.cdr.markForCheck();
    }
  }

  private async saveHistory() {
    try {
      await Promise.all([
        this.storageService.saveHistory(this.calculationResults),
        this.storageService.saveTotals(this.interestTotal, this.grandTotal)
      ]);
    } catch (error) {
      console.error('Error saving history:', error);
    }
  }

  private calculateCompoundInterest(pa: number, r: number, timeDiff: TimeDifference): number {
    if (timeDiff.years === 0 && timeDiff.months === 0 && timeDiff.days === 0) {
      return pa;
    }

    // Calculate interest for full years
    if (timeDiff.years > 0) {
      pa = Math.round(pa * Math.pow((1 + (r * 12) / 100), timeDiff.years));
    }

    // Calculate interest for remaining months and days
    const result = Math.round(pa * r * timeDiff.months / 100) +
      Math.round(pa * r * timeDiff.days / 3000);

    return pa + result;
  }

  private calculateSimpleInterest(pa: number, r: number, timeDiff: TimeDifference): number {
    if (timeDiff.years === 0 && timeDiff.months === 0 && timeDiff.days === 0) {
      return pa;
    }

    const totalMonths = (timeDiff.years * 12) + timeDiff.months;
    const interestForMonths = totalMonths > 0 ? Math.round(pa * r * totalMonths / 100) : 0;
    const interestForDays = timeDiff.days > 0 ? Math.round(pa * r * timeDiff.days / 3000) : 0; // 30-day month convention

    return pa + interestForMonths + interestForDays;
  }

  private toDateOnly(date: Date): Date {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  private addDays(date: Date, days: number): Date {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
  }

  public calcDuration(start: Date, end: Date): TimeDifference {
    if (end < start) [start, end] = [end, start];

    const startYear = start.getFullYear();
    const startMonth = start.getMonth();
    const startDay = start.getDate();

    const endYear = end.getFullYear();
    const endMonth = end.getMonth();
    const endDay = end.getDate();

    let yearDiff = endYear - startYear;
    let monthDiff = endMonth - startMonth;
    let dayDiff = endDay - startDay;

    // Adjust negative differences
    if (dayDiff < 0) {
      monthDiff--;
      const lastMonth = new Date(endYear, endMonth, 0);
      dayDiff += lastMonth.getDate();
    }

    if (monthDiff < 0) {
      yearDiff--;
      monthDiff += 12;
    }

    return { years: yearDiff, months: monthDiff, days: dayDiff };
  }
}
