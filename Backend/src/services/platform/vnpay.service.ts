import { createHmac, timingSafeEqual } from 'node:crypto';
import Decimal from 'decimal.js';
import { env } from '../../config/env';
import { appError } from '../../utils/AppError';
import { getRuntimeSettings } from '../runtimeSettings.service';

const VNPAY_VERSION = '2.1.0';
const VNPAY_COMMAND = 'pay';
const VNPAY_CURRENCY = 'VND';
const VNPAY_LOCALE = 'vn';
const VNPAY_ORDER_TYPE = 'other';
const VNPAY_QUERY_TIMEOUT_MS = 10_000;
const VNP_AMOUNT_PATTERN = /^\d+$/;

const pad = (value: number): string => String(value).padStart(2, '0');

const formatVnpayTime = (date: Date): string => {
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return [
    shifted.getUTCFullYear(),
    pad(shifted.getUTCMonth() + 1),
    pad(shifted.getUTCDate()),
    pad(shifted.getUTCHours()),
    pad(shifted.getUTCMinutes()),
    pad(shifted.getUTCSeconds()),
  ].join('');
};

const roundVnd = (totalAmount: string): Decimal =>
  new Decimal(totalAmount).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);

const encodeValue = (value: string): string =>
  encodeURIComponent(value).replace(/%20/g, '+');

const sortedParams = (params: Record<string, string>): [string, string][] =>
  Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== '')
    .sort()
    .map((key) => [key, params[key]]);

const buildHashData = (params: Record<string, string>): string =>
  sortedParams(params)
    .map(([key, value]) => `${key}=${encodeValue(value)}`)
    .join('&');

const sign = (hashData: string): string =>
  createHmac('sha512', env.payment.vnpay.hashSecret)
    .update(Buffer.from(hashData, 'utf8'))
    .digest('hex');

export const isVnpayConfigured = (): boolean =>
  env.payment.vnpay.enabled &&
  env.payment.vnpay.tmnCode !== '' &&
  env.payment.vnpay.hashSecret !== '';

export const normalizeIp = (ip: string | undefined): string => {
  if (ip === undefined || ip === '' || ip === '::1') {
    return '127.0.0.1';
  }

  return ip.replace(/^::ffff:/, '');
};

export interface BuildPaymentUrlInput {
  orderCode: string;
  totalAmount: string;
  orderInfo: string;
  ipAddress: string;
  returnUrl?: string;
  createDate?: Date;
  expireDate?: Date;
}

export const buildPaymentUrl = (input: BuildPaymentUrlInput): string => {
  if (!isVnpayConfigured()) {
    throw appError('FEATURE_DISABLED', {
      message: 'Cổng thanh toán VNPay chưa được cấu hình.',
    });
  }

  if (getRuntimeSettings().currency !== VNPAY_CURRENCY) {
    throw appError('FEATURE_DISABLED', {
      message: 'Cổng thanh toán VNPay chỉ hỗ trợ tiền tệ VND.',
    });
  }

  const createDate = input.createDate ?? new Date();
  const expireDate =
    input.expireDate ??
    new Date(createDate.getTime() + env.payment.vnpay.expireMinutes * 60 * 1000);
  const amount = roundVnd(input.totalAmount).times(100);

  if (!amount.isInteger() || amount.lte(0)) {
    throw appError('AMOUNT_INVALID');
  }

  const params: Record<string, string> = {
    vnp_Version: VNPAY_VERSION,
    vnp_Command: VNPAY_COMMAND,
    vnp_TmnCode: env.payment.vnpay.tmnCode,
    vnp_Locale: VNPAY_LOCALE,
    vnp_CurrCode: VNPAY_CURRENCY,
    vnp_TxnRef: input.orderCode,
    vnp_OrderInfo: input.orderInfo,
    vnp_OrderType: VNPAY_ORDER_TYPE,
    vnp_Amount: amount.toFixed(0),
    vnp_ReturnUrl: input.returnUrl ?? env.payment.vnpay.returnUrl,
    vnp_IpAddr: normalizeIp(input.ipAddress),
    vnp_CreateDate: formatVnpayTime(createDate),
    vnp_ExpireDate: formatVnpayTime(expireDate),
  };

  const hashData = buildHashData(params);
  const secureHash = sign(hashData);
  const query = sortedParams(params)
    .map(([key, value]) => `${key}=${encodeValue(value)}`)
    .join('&');

  return `${env.payment.vnpay.paymentUrl}?${query}&vnp_SecureHash=${secureHash}`;
};

const secureEqualsHex = (expected: string, received: string): boolean => {
  const left = Buffer.from(expected.toLowerCase(), 'utf8');
  const right = Buffer.from(received.toLowerCase(), 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
};

export const verifyReturnSignature = (query: Record<string, unknown>): boolean => {
  if (env.payment.vnpay.hashSecret === '') return false;

  const tmnCode = readQueryString(query, 'vnp_TmnCode');
  if (tmnCode === null || tmnCode !== env.payment.vnpay.tmnCode) return false;

  const params: Record<string, string> = {};

  for (const [key, value] of Object.entries(query)) {
    if (!key.startsWith('vnp_')) continue;
    if (key === 'vnp_SecureHash' || key === 'vnp_SecureHashType') continue;
    if (value === undefined || value === null) continue;
    const raw = Array.isArray(value) ? value[0] : value;
    if (raw === undefined || raw === null) continue;
    const stringValue = String(raw);
    if (stringValue === '') continue;
    params[key] = stringValue;
  }

  const received = typeof query.vnp_SecureHash === 'string' ? query.vnp_SecureHash : '';
  if (received === '') return false;

  return secureEqualsHex(sign(buildHashData(params)), received);
};

export const readQueryString = (query: Record<string, unknown>, key: string): string | null => {
  const value = query[key];

  if (typeof value === 'string' && value !== '') return value;
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0];

  return null;
};

export const amountMatches = (vnpAmount: string | null, totalAmount: string): boolean => {
  if (vnpAmount === null || !VNP_AMOUNT_PATTERN.test(vnpAmount)) return false;

  try {
    const cents = new Decimal(vnpAmount);
    return cents.isInteger() && cents.div(100).equals(roundVnd(totalAmount));
  } catch {
    return false;
  }
};

const formatVnpayDate = (date: Date): string => formatVnpayTime(date).slice(0, 14);

const randomRequestId = (): string =>
  `${Date.now()}${Math.floor(Math.random() * 1_000_000)
    .toString()
    .padStart(6, '0')}`;

export const isQueryConfigured = (): boolean =>
  isVnpayConfigured() && env.payment.vnpay.queryUrl !== '';

const QUERY_RESPONSE_SIGNED_FIELDS = [
  'vnp_ResponseId',
  'vnp_Command',
  'vnp_ResponseCode',
  'vnp_Message',
  'vnp_TmnCode',
  'vnp_TxnRef',
  'vnp_Amount',
  'vnp_BankCode',
  'vnp_PayDate',
  'vnp_TransactionNo',
  'vnp_TransactionType',
  'vnp_TransactionStatus',
  'vnp_OrderInfo',
  'vnp_PromotionCode',
  'vnp_PromotionAmount',
] as const;

const asString = (value: unknown): string | null =>
  typeof value === 'string' ? value : typeof value === 'number' ? String(value) : null;

const verifyQueryResponseSignature = (body: Record<string, unknown>): boolean => {
  if (env.payment.vnpay.hashSecret === '') return false;

  const received = typeof body.vnp_SecureHash === 'string' ? body.vnp_SecureHash : '';
  if (received === '') return false;

  const signData = QUERY_RESPONSE_SIGNED_FIELDS.map((key) => asString(body[key]) ?? '').join('|');
  return secureEqualsHex(sign(signData), received);
};

export interface QueryTransactionResult {
  responseCode: string;
  transactionStatus: string | null;
  amount: string | null;
  transactionNo: string | null;
  raw: Record<string, unknown>;
}

const querySignData = (params: Record<string, string>): string =>
  [
    params.vnp_RequestId,
    params.vnp_Version,
    params.vnp_Command,
    params.vnp_TmnCode,
    params.vnp_TxnRef,
    params.vnp_TransactionDate,
    params.vnp_CreateDate,
    params.vnp_IpAddr,
    params.vnp_OrderInfo,
  ].join('|');

export const queryTransaction = async (input: {
  txnRef: string;
  transactionDate: Date;
  ipAddress: string;
}): Promise<QueryTransactionResult> => {
  if (!isQueryConfigured()) {
    throw appError('FEATURE_DISABLED', {
      message: 'Cổng thanh toán VNPay chưa được cấu hình truy vấn.',
    });
  }

  const now = new Date();
  const params: Record<string, string> = {
    vnp_RequestId: randomRequestId(),
    vnp_Version: VNPAY_VERSION,
    vnp_Command: 'querydr',
    vnp_TmnCode: env.payment.vnpay.tmnCode,
    vnp_TxnRef: input.txnRef,
    vnp_TransactionDate: formatVnpayDate(input.transactionDate),
    vnp_CreateDate: formatVnpayDate(now),
    vnp_IpAddr: normalizeIp(input.ipAddress),
    vnp_OrderInfo: `Truy van giao dich ${input.txnRef}`,
  };
  params.vnp_SecureHash = sign(querySignData(params));

  const response = await fetch(env.payment.vnpay.queryUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(VNPAY_QUERY_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw appError('EXTERNAL_SERVICE_ERROR', {
      message: `VNPay query thất bại (HTTP ${response.status}).`,
    });
  }

  const body = (await response.json()) as Record<string, unknown>;

  if (!verifyQueryResponseSignature(body)) {
    throw appError('PAYMENT_SIGNATURE_INVALID', {
      message: 'Chữ ký phản hồi truy vấn VNPay không hợp lệ.',
    });
  }

  if (
    asString(body.vnp_TmnCode) !== env.payment.vnpay.tmnCode ||
    asString(body.vnp_TxnRef) !== input.txnRef
  ) {
    throw appError('PAYMENT_SIGNATURE_INVALID', {
      message: 'Phản hồi truy vấn VNPay không khớp giao dịch.',
    });
  }

  return {
    responseCode: asString(body.vnp_ResponseCode) ?? '99',
    transactionStatus: asString(body.vnp_TransactionStatus),
    amount: asString(body.vnp_Amount),
    transactionNo: asString(body.vnp_TransactionNo),
    raw: body,
  };
};
