import { TestBed } from '@angular/core/testing';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { AppComponent } from './app.component';
import { DatePipe } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { BrowserModule } from '@angular/platform-browser';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [
        AppComponent
      ],
      imports: [
        BrowserModule,
        FormsModule,
        ReactiveFormsModule
      ],
      providers: [DatePipe],
      schemas: [CUSTOM_ELEMENTS_SCHEMA]
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it(`should have as title 'interest-calculator'`, () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.title).toEqual('interest-calculator');
  });

  describe('calcDuration', () => {
    it('should return 0 years, 0 months, 0 days for the same start and end date', () => {
      const fixture = TestBed.createComponent(AppComponent);
      const app = fixture.componentInstance;

      const start = new Date(2024, 0, 10); // 10 Jan 2024
      const end = new Date(2024, 0, 10);   // 10 Jan 2024

      const result = app.calcDuration(start, end);

      expect(result.years).toBe(0);
      expect(result.months).toBe(0);
      expect(result.days).toBe(0);
    });

    it('should handle simple within-month differences', () => {
      const fixture = TestBed.createComponent(AppComponent);
      const app = fixture.componentInstance;

      const start = new Date(2024, 0, 10); // 10 Jan 2024
      const end = new Date(2024, 0, 15);   // 15 Jan 2024

      const result = app.calcDuration(start, end);

      expect(result.years).toBe(0);
      expect(result.months).toBe(0);
      expect(result.days).toBe(5);
    });

    it('should be order-agnostic when end is before start', () => {
      const fixture = TestBed.createComponent(AppComponent);
      const app = fixture.componentInstance;

      const start = new Date(2024, 0, 15); // 15 Jan 2024
      const end = new Date(2024, 0, 10);   // 10 Jan 2024

      const result = app.calcDuration(start, end);

      expect(result.years).toBe(0);
      expect(result.months).toBe(0);
      expect(result.days).toBe(5);
    });

    it('should correctly handle month boundary at end of month', () => {
      const fixture = TestBed.createComponent(AppComponent);
      const app = fixture.componentInstance;

      const start = new Date(2024, 0, 31); // 31 Jan 2024
      const end = new Date(2024, 1, 1);    // 01 Feb 2024

      const result = app.calcDuration(start, end);

      expect(result.years).toBe(0);
      expect(result.months).toBe(0);
      expect(result.days).toBe(1);
    });

    it('should correctly handle cross-year boundaries', () => {
      const fixture = TestBed.createComponent(AppComponent);
      const app = fixture.componentInstance;

      const start = new Date(2023, 11, 31); // 31 Dec 2023
      const end = new Date(2024, 0, 1);     // 01 Jan 2024

      const result = app.calcDuration(start, end);

      expect(result.years).toBe(0);
      expect(result.months).toBe(0);
      expect(result.days).toBe(1);
    });

    it('should handle leap year from Feb 28 to Mar 1', () => {
      const fixture = TestBed.createComponent(AppComponent);
      const app = fixture.componentInstance;

      const start = new Date(2024, 1, 28); // 28 Feb 2024 (leap year)
      const end = new Date(2024, 2, 1);    // 01 Mar 2024

      const result = app.calcDuration(start, end);

      expect(result.years).toBe(0);
      expect(result.months).toBe(0);
      expect(result.days).toBe(2);
    });

    it('should handle leap day Feb 29 to Mar 1', () => {
      const fixture = TestBed.createComponent(AppComponent);
      const app = fixture.componentInstance;

      const start = new Date(2024, 1, 29); // 29 Feb 2024 (leap day)
      const end = new Date(2024, 2, 1);    // 01 Mar 2024

      const result = app.calcDuration(start, end);

      expect(result.years).toBe(0);
      expect(result.months).toBe(0);
      expect(result.days).toBe(1);
    });

    it('should produce a normalized years/months/days breakdown for a longer range', () => {
      const fixture = TestBed.createComponent(AppComponent);
      const app = fixture.componentInstance;

      const start = new Date(2022, 10, 15); // 15 Nov 2022
      const end = new Date(2024, 1, 10);    // 10 Feb 2024

      const result = app.calcDuration(start, end);

      expect(result.years).toBeGreaterThanOrEqual(0);
      expect(result.months).toBeGreaterThanOrEqual(0);
      expect(result.months).toBeLessThan(12);
      expect(result.days).toBeGreaterThanOrEqual(0);
    });
  });
});
