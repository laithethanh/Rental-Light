import Decimal from "decimal.js";

const toDecimal = (value: string | number | null | undefined): Decimal => {
  if (value === null || value === undefined || value === "") return new Decimal(0);
  try {
    return new Decimal(value);
  } catch {
    return new Decimal(0);
  }
};

const toMoneyString = (value: Decimal): string => value.toFixed(2);

export const addMoney = (
  ...values: Array<string | number | null | undefined>
): string =>
  toMoneyString(
    values.reduce<Decimal>((total, value) => total.plus(toDecimal(value)), new Decimal(0)),
  );

export const subMoney = (
  a: string | number | null | undefined,
  b: string | number | null | undefined,
): string => toMoneyString(toDecimal(a).minus(toDecimal(b)));

export const multiplyMoney = (
  a: string | number | null | undefined,
  factor: string | number | null | undefined,
): string => toMoneyString(toDecimal(a).mul(toDecimal(factor)));

export const percentageMoney = (
  value: string | number | null | undefined,
  percent: string | number | null | undefined,
): string => toMoneyString(toDecimal(value).mul(toDecimal(percent)).div(100));

export const sumMoney = (
  values: Array<string | number | null | undefined>,
): string => addMoney(...values);

export const compareMoney = (
  a: string | number | null | undefined,
  b: string | number | null | undefined,
): -1 | 0 | 1 => toDecimal(a).comparedTo(toDecimal(b)) as -1 | 0 | 1;

export const isPositiveMoney = (
  value: string | number | null | undefined,
): boolean => compareMoney(value, 0) > 0;

export const absoluteMoney = (
  value: string | number | null | undefined,
): string => toMoneyString(toDecimal(value).abs());

export const minMoney = (
  a: string | number | null | undefined,
  b: string | number | null | undefined,
): string => (compareMoney(a, b) <= 0 ? toMoneyString(toDecimal(a)) : toMoneyString(toDecimal(b)));

export const maxMoney = (
  a: string | number | null | undefined,
  b: string | number | null | undefined,
): string => (compareMoney(a, b) >= 0 ? toMoneyString(toDecimal(a)) : toMoneyString(toDecimal(b)));

const MONEY_INPUT_PATTERN = /^\d+(\.\d{1,2})?$/;

export const isMoneyInputValid = (value: string): boolean =>
  MONEY_INPUT_PATTERN.test(value.trim()) && isPositiveMoney(value);
