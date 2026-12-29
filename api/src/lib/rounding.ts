export type CashRoundingMode = 'nearest' | 'down' | 'up';

export type CashRoundingConfig = {
  enabled: boolean;
  unit: number;
  mode: CashRoundingMode;
};

export const CASH_ROUNDING_UNITS = [100, 500, 1000] as const;
export const CASH_ROUNDING_MODES = ['nearest', 'down', 'up'] as const;

export function calculateRoundingAdjustment(
  totalAmount: number,
  paymentMethod: string,
  config: CashRoundingConfig,
): number {
  if (paymentMethod !== 'cash' || !config.enabled) return 0;
  const unit = Math.trunc(config.unit);
  if (!Number.isFinite(unit) || unit <= 0 || totalAmount <= 0) return 0;
  let rounded: number;
  if (config.mode === 'down') {
    rounded = Math.floor(totalAmount / unit) * unit;
  } else if (config.mode === 'up') {
    rounded = Math.ceil(totalAmount / unit) * unit;
  } else {
    rounded = Math.floor((totalAmount + unit / 2) / unit) * unit;
  }
  return rounded - totalAmount;
}

export function payableAmount(totalAmount: number, roundingAdjustment: number): number {
  return totalAmount + roundingAdjustment;
}
