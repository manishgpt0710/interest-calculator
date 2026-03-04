import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { StorageService, CalculationResult } from './services/storage.service';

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

    const timeDiff: TimeDifference = this.calcDuration(
      new Date(formValue.fromDate),
      new Date(formValue.toDate)
    );

    if (timeDiff.years > 0) this.duration += timeDiff.years + "/";
    if (timeDiff.months > 0) this.duration += timeDiff.months + "/";
    this.duration += timeDiff.days;

    this.interest = this.calculateInterest(
      formValue.principalAmount,
      formValue.rate,
      timeDiff
    );

    // Create calculation result
    const result: CalculationResult = {
      principalAmount: formValue.principalAmount,
      duration: this.duration,
      interestAmount: this.interest - formValue.principalAmount,
      total: this.interest,
      date: formValue.fromDate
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

  // TrackBy function for *ngFor optimization
  trackByDate(index: number, result: CalculationResult): string {
    return `${result.date}-${index}`;
  }

  // private methods start
  private initializeForm() {
    const todayStr = this.datePipe.transform(this.today, "yyyy-MM-dd", "IST", "en-US") || '';
    this.myForm = this.formBuilder.group({
      principalAmount: [10000, Validators.required],
      rate: ['0.80', Validators.required],
      fromDate: [todayStr, Validators.required],
      toDate: [todayStr, Validators.required]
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

  private calculateInterest(pa: number, r: number, timeDiff: TimeDifference): number {
    if (timeDiff.years === 0 && timeDiff.months === 0 && timeDiff.days === 0) {
      return pa;
    }

    // Calculate interest for full years
    if (timeDiff.years > 0) {
      pa = Math.round(pa * Math.pow((1 + (r * 12) / 100), timeDiff.years));
    }

    // Calculate interest for remaining months and days
    if (timeDiff.years === 0 && timeDiff.months === 0) {
      pa += Math.round(pa * r / 100);
    } else {
      pa += Math.round(pa * r * timeDiff.months / 100) +
            Math.round(pa * r * timeDiff.days / 3000);
    }

    return pa;
  }

  private calcDuration(startDate: Date, endDate: Date): TimeDifference {
    const startYear = startDate.getFullYear();
    const startMonth = startDate.getMonth();
    const startDay = startDate.getDate();

    const endYear = endDate.getFullYear();
    const endMonth = endDate.getMonth();
    const endDay = endDate.getDate();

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

export class TimeDifference {
  public years!: number;
  public months!: number;
  public days!: number;
}
