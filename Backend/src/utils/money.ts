import Decimal from 'decimal.js';

export const MONEY_REGEX = /^\d{1,13}(\.\d{1,2})?$/;

export const toMoney = (value: string | number | Decimal): Decimal => new Decimal(value);

export const formatMoney = (value: string | number | Decimal): string =>
  toMoney(value).toFixed(2);

export const isPositiveMoneyString = (value: string): boolean =>
  MONEY_REGEX.test(value) && toMoney(value).greaterThan(0);

export const moneyEquals = (
  left: string | number | Decimal,
  right: string | number | Decimal,
): boolean => toMoney(left).equals(toMoney(right));

export const moneyGreaterThan = (
  left: string | number | Decimal,
  right: string | number | Decimal,
): boolean => toMoney(left).greaterThan(toMoney(right));
