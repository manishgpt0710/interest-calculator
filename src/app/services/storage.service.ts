import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';

export interface CalculationResult {
  principalAmount: number;
  duration: string;
  interestAmount: number;
  total: number;
  date: string;
}

const STORAGE_KEY = 'calculation_history';
const TOTALS_KEY = 'calculation_totals';

@Injectable({
  providedIn: 'root'
})
export class StorageService {
  
  /**
   * Save calculation history to local storage
   */
  async saveHistory(results: CalculationResult[]): Promise<void> {
    try {
      await Preferences.set({
        key: STORAGE_KEY,
        value: JSON.stringify(results)
      });
    } catch (error) {
      console.error('Error saving history:', error);
      throw error;
    }
  }

  /**
   * Load calculation history from local storage
   */
  async loadHistory(): Promise<CalculationResult[]> {
    try {
      const { value } = await Preferences.get({ key: STORAGE_KEY });
      if (value) {
        return JSON.parse(value) as CalculationResult[];
      }
      return [];
    } catch (error) {
      console.error('Error loading history:', error);
      return [];
    }
  }

  /**
   * Save calculation totals
   */
  async saveTotals(interestTotal: number, grandTotal: number): Promise<void> {
    try {
      await Preferences.set({
        key: TOTALS_KEY,
        value: JSON.stringify({ interestTotal, grandTotal })
      });
    } catch (error) {
      console.error('Error saving totals:', error);
      throw error;
    }
  }

  /**
   * Load calculation totals
   */
  async loadTotals(): Promise<{ interestTotal: number; grandTotal: number }> {
    try {
      const { value } = await Preferences.get({ key: TOTALS_KEY });
      if (value) {
        return JSON.parse(value);
      }
      return { interestTotal: 0, grandTotal: 0 };
    } catch (error) {
      console.error('Error loading totals:', error);
      return { interestTotal: 0, grandTotal: 0 };
    }
  }

  /**
   * Clear all calculation history
   */
  async clearHistory(): Promise<void> {
    try {
      await Preferences.remove({ key: STORAGE_KEY });
      await Preferences.remove({ key: TOTALS_KEY });
    } catch (error) {
      console.error('Error clearing history:', error);
      throw error;
    }
  }
}
