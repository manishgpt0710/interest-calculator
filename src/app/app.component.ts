import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { App } from '@capacitor/app';
import { StorageService } from './services/storage.service';
import { CalculationResult, InterestType, TimeDifference } from './models';
import { PdfShareService } from './services/pdf-share.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AppComponent implements OnInit, OnDestroy {
  title = 'interest-calculator';
  myForm!: FormGroup;
  isLoading = false;
  today = new Date();
  duration: string = '';
  interest!: number;
  calculationResults: CalculationResult[] = [];
  interestTotal: number = 0;
  grandTotal: number = 0;
  private appStateListener: any;
  private readonly MAX_HISTORY_SIZE = 20;
  private todayStr = this.datePipe.transform(this.today, "yyyy-MM-dd", "IST", "en-US") || '';
  private initialFormValues = {
      interestType: 'Compound',
      principalAmount: 10000,
      rate: '1',
      fromDate: this.todayStr,
      toDate: this.todayStr,
      includeEndDate: true
    };

  constructor(
    private formBuilder: FormBuilder,
    private datePipe: DatePipe,
    private storageService: StorageService,
    private cdr: ChangeDetectorRef,
    private pdfShareService: PdfShareService
  ) {}

  async ngOnInit() {
    this.initializeForm();

    // Listen for app resume to load history
    this.appStateListener = await App.addListener('appStateChange', async ({ isActive }) => {
      if (isActive) {
        try {
          await Promise.race([
            this.loadHistory(),
            new Promise((_, reject) =>
              setTimeout(() => reject(new Error('Load timeout')), 3000)
            )
          ]);
        } catch (error) {
          console.warn('Background load failed, retrying:', error);
          // Retry once after delay
          setTimeout(() => this.loadHistory().catch(console.error), 1000);
        }
      }
    });
  }

  ngOnDestroy() {
    this.appStateListener?.remove();
  }

  async onSubmit(form: FormGroup) {
    if (form.invalid) {
      return;
    }

    this.duration = '';
    const formValue = form.value;

    const includeEndDate = Boolean(formValue.includeEndDate);
    const interestType: InterestType = (formValue.interestType as InterestType) || 'Compound';

    const fromDate = this.toDateOnly(new Date(formValue.fromDate));
    const toDateRaw = this.toDateOnly(new Date(formValue.toDate));
    const toDate = includeEndDate ? this.addDays(toDateRaw, 1) : toDateRaw;

    const timeDiff: TimeDifference = this.calcDuration(
      fromDate,
      toDate
    );

    if (timeDiff.years > 0) {
      this.duration = timeDiff.years > 1 ? timeDiff.years + " years " : timeDiff.years + " year ";
    }
    if (timeDiff.months > 0) {
      this.duration += timeDiff.months > 1 ? timeDiff.months + " months " : timeDiff.months + " month ";
    }
    if (timeDiff.days > 0) {
      this.duration += timeDiff.days > 1 ? timeDiff.days + " days" : timeDiff.days + " day";
    }

    this.interest = interestType === 'Simple'
      ? this.calculateSimpleInterest(formValue.principalAmount, formValue.rate, timeDiff)
      : this.calculateCompoundInterest(formValue.principalAmount, formValue.rate, timeDiff);

    // Create calculation result
    const result: CalculationResult = {
      principalAmount: formValue.principalAmount,
      rate: formValue.rate,
      duration: this.duration,
      interestAmount: this.interest - formValue.principalAmount,
      total: this.interest,
      fromDate: formValue.fromDate,
      toDate: formValue.toDate,
      interestType,
      includeEndDate
    };

    // Add to results array
    this.calculationResults.unshift(result);

    if (this.calculationResults.length > this.MAX_HISTORY_SIZE) {
      const removed = this.calculationResults.pop();
      if (removed) {
        this.interestTotal -= removed.interestAmount;
        this.grandTotal -= removed.total;
      }
    }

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
    this.myForm.reset(this.initialFormValues);
    await this.storageService.clearHistory();
    this.cdr.markForCheck();
  }

  async shareHistoryAsPdf() {
    if (!this.calculationResults.length) {
      return;
    }

    this.isLoading = true;
    this.cdr.markForCheck();

    try {
      await this.pdfShareService.shareHistoryAsPdf(this.calculationResults, this.interestTotal, this.grandTotal);
    } catch (error) {
      console.error('Error sharing PDF:', error);
    } finally {
      this.isLoading = false;
      this.cdr.markForCheck();
    }
  }

  async deleteResult(index: number) {
    const result = this.calculationResults[index];
    this.interestTotal -= result.interestAmount;
    this.grandTotal -= result.total;
    this.calculationResults.splice(index, 1);
    await this.saveHistory();
    this.cdr.markForCheck();
  }

  // TrackBy function for *ngFor optimization
  trackByDate(index: number, result: CalculationResult): string {
    return `${result.fromDate}-${index}`;
  }

  // private methods start
  private initializeForm() {
    this.myForm = this.formBuilder.group({
      interestType: [this.initialFormValues.interestType, Validators.required],
      principalAmount: [this.initialFormValues.principalAmount, Validators.required],
      rate: [this.initialFormValues.rate, Validators.required],
      fromDate: [this.initialFormValues.fromDate, Validators.required],
      toDate: [this.initialFormValues.toDate, Validators.required],
      includeEndDate: [this.initialFormValues.includeEndDate]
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

      // Schedule change detection after data is set
      setTimeout(() => {
        this.cdr.markForCheck();
      }, 0);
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
