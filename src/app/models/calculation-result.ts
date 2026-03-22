export type InterestType = 'simple' | 'compound';

export interface CalculationResult {
    principalAmount: number;
    rate: number;
    duration: string;
    interestAmount: number;
    total: number;
    date: string;
    toDate?: string;
    interestType?: InterestType;
    includeEndDate?: boolean;
}
