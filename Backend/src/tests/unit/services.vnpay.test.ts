import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const HASH_SECRET = 'unit-test-vnpay-secret';

const loadService = async () => {
  vi.resetModules();
  return import('../../services/platform/vnpay.service.js');
};

const signParams = (params: Record<string, string>): string => {
  const hashData = Object.keys(params)
    .filter((key) => params[key] !== '')
    .sort()
    .map((key) => `${key}=${encodeURIComponent(params[key]).replace(/%20/g, '+')}`)
    .join('&');

  return createHmac('sha512', HASH_SECRET)
    .update(Buffer.from(hashData, 'utf8'))
    .digest('hex');
};

const QUERY_RESPONSE_FIELDS = [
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

const withQuerySignature = (body: Record<string, unknown>): Record<string, unknown> => {
  const signData = QUERY_RESPONSE_FIELDS.map((key) => {
    const value = body[key];
    return value === undefined || value === null ? '' : String(value);
  }).join('|');
  const secureHash = createHmac('sha512', HASH_SECRET)
    .update(Buffer.from(signData, 'utf8'))
    .digest('hex');

  return { ...body, vnp_SecureHash: secureHash };
};

const queryResponseBody = (
  overrides: Record<string, unknown> = {},
): Record<string, unknown> =>
  withQuerySignature({
    vnp_ResponseId: 'resp-1',
    vnp_Command: 'querydr',
    vnp_ResponseCode: '00',
    vnp_Message: 'Success',
    vnp_TmnCode: 'TESTTMN',
    vnp_TxnRef: 'LD126',
    vnp_Amount: 15000000,
    vnp_BankCode: 'NCB',
    vnp_PayDate: '20260101120000',
    vnp_TransactionNo: '999',
    vnp_TransactionType: '01',
    vnp_TransactionStatus: '00',
    vnp_OrderInfo: 'Truy van giao dich LD126',
    ...overrides,
  });

const enableVnpay = () => {
  vi.stubEnv('VNPAY_ENABLED', 'true');
  vi.stubEnv('VNPAY_TMN_CODE', 'TESTTMN');
  vi.stubEnv('VNPAY_HASH_SECRET', HASH_SECRET);
};

describe('vnpay.service (unit)', () => {
  beforeEach(() => {
    vi.stubEnv('VNPAY_ENABLED', 'false');
    vi.stubEnv('VNPAY_TMN_CODE', '');
    vi.stubEnv('VNPAY_HASH_SECRET', '');
    vi.stubEnv('VNPAY_QUERY_URL', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('reports not configured by default and blocks payment URL creation', async () => {
    const service = await loadService();

    expect(service.isVnpayConfigured()).toBe(false);
    expect(service.isQueryConfigured()).toBe(false);

    expect(() =>
      service.buildPaymentUrl({
        orderCode: 'LD1',
        totalAmount: '100000.00',
        orderInfo: 'Thanh toan',
        ipAddress: '127.0.0.1',
      }),
    ).toThrowError(expect.objectContaining({ code: 'FEATURE_DISABLED' }));
  });

  it('builds a signed payment URL with the configured secret', async () => {
    enableVnpay();
    const service = await loadService();
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const expireAt = new Date('2026-01-01T00:15:00.000Z');

    const url = service.buildPaymentUrl({
      orderCode: 'LD123',
      totalAmount: '150000.00',
      orderInfo: 'Dang tin VIP',
      ipAddress: '::1',
      returnUrl: 'https://example.com/return',
      createDate: createdAt,
      expireDate: expireAt,
    });

    expect(url.startsWith('https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?')).toBe(true);

    const query = new URL(url).searchParams;
    expect(query.get('vnp_TxnRef')).toBe('LD123');
    expect(query.get('vnp_Amount')).toBe('15000000');
    expect(query.get('vnp_IpAddr')).toBe('127.0.0.1');
    expect(query.get('vnp_ReturnUrl')).toBe('https://example.com/return');
    expect(query.get('vnp_CreateDate')).toBe('20260101070000');
    expect(query.get('vnp_ExpireDate')).toBe('20260101071500');
    expect(query.get('vnp_IpnUrl')).toBeNull();
    expect(query.get('vnp_SecureHash')).not.toBeNull();
  });

  it('rounds fractional VND totals to whole dong before signing', async () => {
    enableVnpay();
    const service = await loadService();

    const url = service.buildPaymentUrl({
      orderCode: 'LD126',
      totalAmount: '12542.04',
      orderInfo: 'Thanh toan phi quan ly',
      ipAddress: '127.0.0.1',
    });

    expect(new URL(url).searchParams.get('vnp_Amount')).toBe('1254200');
  });

  it('rejects invalid amounts before signing', async () => {
    enableVnpay();
    const service = await loadService();

    expect(() =>
      service.buildPaymentUrl({
        orderCode: 'LD124',
        totalAmount: '0',
        orderInfo: 'Zero',
        ipAddress: '127.0.0.1',
      }),
    ).toThrowError(expect.objectContaining({ code: 'AMOUNT_INVALID' }));
  });

  it('verifies return signatures and rejects tampered payloads', async () => {
    enableVnpay();
    const service = await loadService();

    const params: Record<string, string> = {
      vnp_TmnCode: 'TESTTMN',
      vnp_TxnRef: 'LD125',
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
      vnp_Amount: '15000000',
    };

    const signed = { ...params, vnp_SecureHash: signParams(params) };
    expect(service.verifyReturnSignature(signed)).toBe(true);
    expect(service.verifyReturnSignature({ ...signed, ignored: 'extra' })).toBe(true);
    expect(service.verifyReturnSignature({ ...signed, vnp_Amount: '1' })).toBe(false);
    expect(service.verifyReturnSignature({ ...signed, vnp_TmnCode: 'OTHER' })).toBe(false);
    expect(service.verifyReturnSignature({ ...params, vnp_SecureHash: 'deadbeef' })).toBe(false);
  });

  it('normalizes IP addresses and compares gateway amounts', async () => {
    const service = await loadService();

    expect(service.normalizeIp(undefined)).toBe('127.0.0.1');
    expect(service.normalizeIp('::1')).toBe('127.0.0.1');
    expect(service.normalizeIp('::ffff:10.0.0.5')).toBe('10.0.0.5');
    expect(service.normalizeIp('10.0.0.7')).toBe('10.0.0.7');

    expect(service.amountMatches('15000000', '150000.00')).toBe(true);
    expect(service.amountMatches('15000001', '150000.00')).toBe(false);
    expect(service.amountMatches('1254200', '12542.04')).toBe(true);
    expect(service.amountMatches(null, '150000.00')).toBe(false);
  });

  it('returns null for missing query string values', async () => {
    const service = await loadService();

    expect(service.readQueryString({}, 'vnp_TxnRef')).toBeNull();
    expect(service.readQueryString({ vnp_TxnRef: '' }, 'vnp_TxnRef')).toBeNull();
    expect(service.readQueryString({ vnp_TxnRef: ['LD1', 'LD2'] }, 'vnp_TxnRef')).toBe('LD1');
    expect(service.readQueryString({ vnp_TxnRef: 'LD1' }, 'vnp_TxnRef')).toBe('LD1');
  });

  it('queries the gateway when the query URL is configured', async () => {
    enableVnpay();
    vi.stubEnv('VNPAY_QUERY_URL', 'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => queryResponseBody(),
    });
    vi.stubGlobal('fetch', fetchMock);

    const service = await loadService();

    const result = await service.queryTransaction({
      txnRef: 'LD126',
      transactionDate: new Date('2026-01-01T00:00:00.000Z'),
      ipAddress: '127.0.0.1',
    });

    expect(result.responseCode).toBe('00');
    expect(result.transactionStatus).toBe('00');
    expect(result.amount).toBe('15000000');
    expect(result.transactionNo).toBe('999');

    const [url, init] = fetchMock.mock.calls[0] as [string, { body: string }];
    expect(url).toBe('https://sandbox.vnpayment.vn/merchant_webapi/api/transaction');
    const body = JSON.parse(init.body) as Record<string, string>;
    expect(body.vnp_Command).toBe('querydr');
    expect(body.vnp_TxnRef).toBe('LD126');
    expect(body.vnp_SecureHash).toHaveLength(128);
  });

  it('rejects query responses with an invalid signature or mismatched reference', async () => {
    enableVnpay();
    vi.stubEnv('VNPAY_QUERY_URL', 'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ ...queryResponseBody(), vnp_SecureHash: 'deadbeef' }),
      }),
    );
    const service = await loadService();

    await expect(
      service.queryTransaction({
        txnRef: 'LD126',
        transactionDate: new Date('2026-01-01T00:00:00.000Z'),
        ipAddress: '127.0.0.1',
      }),
    ).rejects.toMatchObject({ code: 'PAYMENT_SIGNATURE_INVALID' });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => queryResponseBody({ vnp_TxnRef: 'LD999' }),
      }),
    );

    await expect(
      service.queryTransaction({
        txnRef: 'LD126',
        transactionDate: new Date('2026-01-01T00:00:00.000Z'),
        ipAddress: '127.0.0.1',
      }),
    ).rejects.toMatchObject({ code: 'PAYMENT_SIGNATURE_INVALID' });
  });

  it('throws EXTERNAL_SERVICE_ERROR when the gateway responds with a failure status', async () => {
    enableVnpay();
    vi.stubEnv('VNPAY_QUERY_URL', 'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({}) }),
    );

    const service = await loadService();

    await expect(
      service.queryTransaction({
        txnRef: 'LD127',
        transactionDate: new Date(),
        ipAddress: '127.0.0.1',
      }),
    ).rejects.toMatchObject({ code: 'EXTERNAL_SERVICE_ERROR' });
  });

  it('blocks transaction queries when the query URL is missing', async () => {
    enableVnpay();
    const service = await loadService();

    expect(service.isQueryConfigured()).toBe(false);
    await expect(
      service.queryTransaction({
        txnRef: 'LD128',
        transactionDate: new Date(),
        ipAddress: '127.0.0.1',
      }),
    ).rejects.toMatchObject({ code: 'FEATURE_DISABLED' });
  });
});
