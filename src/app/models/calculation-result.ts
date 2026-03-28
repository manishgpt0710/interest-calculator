export type InterestType = 'Simple' | 'Compound';

export interface CalculationResult {
    principalAmount: number;
    rate: number;
    duration: string;
    interestAmount: number;
    total: number;
    fromDate: string;
    toDate?: string;
    interestType?: InterestType;
    includeEndDate?: boolean;
}
