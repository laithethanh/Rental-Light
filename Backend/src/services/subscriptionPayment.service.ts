import { randomBytes } from 'node:crypto';
import { UniqueConstraintError } from 'sequelize';
import { env } from '../config/env';
import * as orderRepository from '../repositories/listing.repository';
import * as repository from '../repositories/subscription.repository';
import { appError } from '../utils/AppError';
import { formatMoney, formatVnd } from '../utils/money';
import { logger } from '../utils/logger';
import { withTransactionRetry } from '../utils/transaction';
import { recordActivity } from './activityLog.service';
import { notify } from './notification.service';
import { getRuntimeSettings } from './runtimeSettings.service';
import {
  amountMatches,
  buildPaymentUrl,
  isQueryConfigured,
  isVnpayConfigured,
  queryTransaction,
  readQueryString,
  verifyReturnSignature,
} from './platform/vnpay.service';

const PAYMENT_PREFIX = 'SUB';
const PAYMENT_TTL_MS = env.payment.vnpay.expireMinutes * 60 * 1000;
const RECONCILE_GRACE_MS = 10 * 60 * 1000;
const RETURN_QUERY_THROTTLE_MS = 5000;
const returnQueryAttempts = new Map<string, number>();

const shouldThrottleReturnQuery = (code: string): boolean => {
  const now = Date.now();

  if (returnQueryAttempts.size > 1000) {
    for (const [attemptCode, attemptedAt] of returnQueryAttempts) {
      if (now - attemptedAt >= RETURN_QUERY_THROTTLE_MS) {
        returnQueryAttempts.delete(attemptCode);
      }
    }
  }

  const previous = returnQueryAttempts.get(code);
  if (previous !== undefined && now - previous < RETURN_QUERY_THROTTLE_MS) {
    return true;
  }

  returnQueryAttempts.set(code, now);
  return false;
};

const serializePayment = (payment: repository.SubscriptionPaymentInstance) => ({
  id: payment.id,
  paymentCode: payment.paymentCode,
  invoiceId: payment.invoiceId,
  subscriptionId: payment.subscriptionId,
  landlordId: payment.landlordId,
  amount: payment.amount,
  status: payment.status,
  provider: payment.provider,
  gatewayTxnId: payment.gatewayTxnId,
  paidAt: payment.paidAt,
  expiresAt: payment.expiresAt,
  overpaidAt: payment.overpaidAt,
  overpaidReason: payment.overpaidReason,
  createdAt: payment.createdAt,
});

const generatePaymentCode = (): string =>
  `${PAYMENT_PREFIX}${Date.now()}${randomBytes(3).toString('hex').toUpperCase()}`;

const buildPaymentUrlFor = (
  payment: repository.SubscriptionPaymentInstance,
  ipAddress: string,
): string =>
  buildPaymentUrl({
    orderCode: payment.paymentCode,
    totalAmount: payment.amount,
    orderInfo: `Thanh toan phi quan ly hoa don ${payment.invoiceId}`,
    ipAddress,
    returnUrl: `${env.public.landlordWebBaseUrl}/subscription/payment-result`,
    createDate: new Date(payment.createdAt),
    ...(payment.expiresAt === null ? {} : { expireDate: new Date(payment.expiresAt) }),
  });

const paymentUrlResponse = (
  payment: repository.SubscriptionPaymentInstance,
  ipAddress: string,
): { payment: ReturnType<typeof serializePayment>; paymentUrl: string | null } => {
  const runtime = getRuntimeSettings();
  const unexpired =
    payment.expiresAt !== null && new Date(payment.expiresAt).getTime() > Date.now();

  return {
    payment: serializePayment(payment),
    paymentUrl:
      payment.status === 'pending' &&
      unexpired &&
      payment.provider === runtime.paymentProvider &&
      runtime.paymentProvider === 'vnpay' &&
      runtime.currency === 'VND' &&
      isVnpayConfigured()
        ? buildPaymentUrlFor(payment, ipAddress)
        : null,
  };
};

export const payInvoice = async (input: {
  landlordId: number;
  invoiceId: number;
  idempotencyKey: string;
  ipAddress: string;
}) => {
  const existing = await repository.getPaymentByIdempotencyKey(input.idempotencyKey);

  if (existing !== null) {
    if (existing.invoiceId !== input.invoiceId || existing.landlordId !== input.landlordId) {
      throw appError('IDEMPOTENCY_KEY_REUSED');
    }

    return paymentUrlResponse(existing, input.ipAddress);
  }

  const runtime = getRuntimeSettings();

  if (runtime.paymentProvider !== 'vnpay' || !isVnpayConfigured()) {
    throw appError('FEATURE_DISABLED', {
      message: 'Cổng thanh toán VNPay chưa được cấu hình.',
    });
  }

  if (runtime.currency !== 'VND') {
    throw appError('FEATURE_DISABLED', {
      message: 'Cổng thanh toán VNPay chỉ hỗ trợ tiền tệ VND.',
    });
  }

  let payment: repository.SubscriptionPaymentInstance;

  try {
    payment = await withTransactionRetry(async (transaction) => {
      const reused = await repository.getPaymentByIdempotencyKey(
        input.idempotencyKey,
        transaction,
        true,
      );

      if (reused !== null) {
        if (reused.invoiceId !== input.invoiceId || reused.landlordId !== input.landlordId) {
          throw appError('IDEMPOTENCY_KEY_REUSED');
        }

        return reused;
      }

      const invoice = await repository.getInvoiceById(input.invoiceId, transaction, true);

      if (invoice === null) {
        throw appError('SUBSCRIPTION_NOT_FOUND');
      }

      const subscription = await repository.getSubscriptionById(
        invoice.subscriptionId,
        transaction,
        true,
      );

      if (subscription === null || subscription.landlordId !== input.landlordId) {
        throw appError('SUBSCRIPTION_NOT_FOUND');
      }

      if (invoice.status === 'paid') {
        throw appError('BUSINESS_RULE_VIOLATION', {
          message: 'Hoá đơn này đã được thanh toán.',
        });
      }

      if (invoice.status === 'canceled') {
        throw appError('BUSINESS_RULE_VIOLATION', {
          message: 'Hoá đơn này đã bị huỷ.',
        });
      }

      const now = new Date();
      const expectedAmount = formatMoney(invoice.totalAmount);
      const pending = await repository.getPendingPaymentByInvoice(
        invoice.id,
        transaction,
        true,
      );
      const reusable =
        pending !== null &&
        pending.expiresAt !== null &&
        pending.expiresAt.getTime() > now.getTime() &&
        pending.provider === runtime.paymentProvider &&
        pending.amount === expectedAmount;

      if (reusable) {
        return pending;
      }

      if (pending !== null) {
        await repository.savePayment(pending, { status: 'failed' }, transaction);
      }

      return repository.insertPayment(
        {
          paymentCode: generatePaymentCode(),
          invoiceId: invoice.id,
          subscriptionId: subscription.id,
          landlordId: input.landlordId,
          amount: expectedAmount,
          provider: runtime.paymentProvider,
          idempotencyKey: input.idempotencyKey,
          expiresAt: new Date(now.getTime() + PAYMENT_TTL_MS),
        },
        transaction,
      );
    });
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      const raced = await repository.getPaymentByIdempotencyKey(input.idempotencyKey);
      if (raced !== null) {
        if (raced.invoiceId !== input.invoiceId || raced.landlordId !== input.landlordId) {
          throw appError('IDEMPOTENCY_KEY_REUSED');
        }
        return paymentUrlResponse(raced, input.ipAddress);
      }

      const pending = await repository.getPendingPaymentByInvoice(input.invoiceId);
      if (
        pending !== null &&
        pending.landlordId === input.landlordId &&
        pending.expiresAt !== null &&
        pending.expiresAt.getTime() > Date.now()
      ) {
        return paymentUrlResponse(pending, input.ipAddress);
      }

      throw error;
    }
    throw error;
  }

  return paymentUrlResponse(payment, input.ipAddress);
};

export interface IpnResult {
  RspCode: string;
  Message: string;
}

type PaymentFailureOutcome = 'missing' | 'already' | 'pending_failed' | 'ignored';
type PaymentSuccessOutcome = 'missing' | 'already' | 'ignored' | 'overpaid' | 'success';

const applyPaymentFailure = async (
  paymentCode: string,
  gatewayTxnId: string,
  reason = 'gateway_response',
): Promise<PaymentFailureOutcome> =>
  withTransactionRetry(async (transaction) => {
    const locked = await repository.getPaymentByCode(paymentCode, transaction, true);

    if (locked === null) return 'missing';
    if (locked.status === 'success') return 'already';

    if (locked.status === 'pending') {
      await repository.savePayment(
        locked,
        { status: 'failed', gatewayTxnId },
        transaction,
      );
      await recordActivity(
        {
          userId: null,
          actionType: 'subscription_payment.failed',
          entityType: 'subscription_payment',
          entityId: locked.id,
          description: `Ghi nhận giao dịch phí quản lý ${locked.paymentCode} thất bại.`,
          oldData: { status: 'pending', invoiceId: locked.invoiceId },
          newData: { status: 'failed', reason },
        },
        { transaction },
      );
      return 'pending_failed';
    }

    return 'ignored';
  });

const applyPaymentSuccess = async (
  paymentCode: string,
  gatewayTxnId: string,
  operation: 'handle_ipn' | 'reconcile' | 'return_query',
): Promise<PaymentSuccessOutcome> =>
  withTransactionRetry(async (transaction) => {
    const locked = await repository.getPaymentByCode(paymentCode, transaction, true);

    if (locked === null) return 'missing';
    if (locked.status === 'success') return 'already';
    if (
      locked.status !== 'pending' &&
      locked.status !== 'failed' &&
      locked.status !== 'canceled'
    ) {
      return 'ignored';
    }

    const previousStatus = locked.status;
    const now = new Date();
    await repository.savePayment(
      locked,
      { status: 'success', gatewayTxnId, paidAt: now },
      transaction,
    );

    const markOverpaid = async (reason: string): Promise<'overpaid'> => {
      await repository.savePayment(
        locked,
        { overpaidAt: now, overpaidReason: reason },
        transaction,
      );
      await recordActivity(
        {
          userId: null,
          actionType: 'subscription_payment.overpaid',
          entityType: 'subscription_payment',
          entityId: locked.id,
          description: `Ghi nhận thanh toán thừa cho giao dịch phí quản lý ${locked.paymentCode}.`,
          oldData: { status: previousStatus, invoiceId: locked.invoiceId },
          newData: { status: 'success', overpaidReason: reason },
        },
        { transaction },
      );
      logger.warn('subscription_payment_overpaid', {
        provider: 'vnpay',
        operation,
        reason,
      });
      return 'overpaid';
    };

    const invoice = await repository.getInvoiceById(locked.invoiceId, transaction, true);

    if (invoice === null) {
      return markOverpaid('invoice_missing');
    }

    if (invoice.status === 'paid') {
      return markOverpaid('invoice_already_paid');
    }

    if (invoice.status === 'canceled') {
      return markOverpaid('invoice_canceled');
    }

    await repository.saveInvoice(invoice, { status: 'paid', paidAt: now }, transaction);
    await repository.cancelOtherPendingPaymentsByInvoice(invoice.id, locked.id, transaction);

    const isAdjustment = invoice.kind === 'adjustment';
    await notify(
      locked.landlordId,
      'payment',
      isAdjustment ? 'Đã thanh toán hóa đơn phí quản lý bổ sung' : 'Đã thanh toán phí quản lý',
      `Đã ghi nhận thanh toán ${formatVnd(invoice.totalAmount)} cho hóa đơn kỳ ${invoice.periodStart} - ${invoice.periodEnd}.` +
        (isAdjustment ? '' : ' Gói quản lý đã hoạt động trở lại.'),
      'subscription_invoice',
      invoice.id,
      ['in_app'],
      { transaction },
    );

    if (!isAdjustment) {
      const subscription = await repository.getSubscriptionById(
        locked.subscriptionId,
        transaction,
        true,
      );

      if (subscription !== null && subscription.status !== 'canceled') {
        await repository.saveSubscription(
          subscription,
          { status: 'active', lockedAt: null },
          transaction,
        );
      }
    }

    await recordActivity(
      {
        userId: null,
        actionType: 'subscription_payment.confirmed',
        entityType: 'subscription_payment',
        entityId: locked.id,
        description: `Xác nhận thanh toán phí quản lý ${locked.paymentCode}.`,
        oldData: { status: previousStatus, invoiceStatus: invoice.status },
        newData: { status: 'success', invoiceStatus: 'paid', invoiceId: invoice.id },
      },
      { transaction },
    );

    return 'success';
  });

export const handleVnpayIpn = async (
  query: Record<string, unknown>,
): Promise<IpnResult> => {
  if (!verifyReturnSignature(query)) {
    return { RspCode: '97', Message: 'Invalid signature' };
  }

  const paymentCode = readQueryString(query, 'vnp_TxnRef');
  const responseCode = readQueryString(query, 'vnp_ResponseCode');
  const transactionStatus = readQueryString(query, 'vnp_TransactionStatus');
  const transactionNo = readQueryString(query, 'vnp_TransactionNo') ?? '0';
  const vnpAmount = readQueryString(query, 'vnp_Amount');

  if (paymentCode === null || responseCode === null) {
    return { RspCode: '99', Message: 'Missing parameters' };
  }

  if (responseCode === '00' && transactionStatus !== '00') {
    return { RspCode: '99', Message: 'Invalid transaction status' };
  }

  const payment = await repository.getPaymentByCode(paymentCode);

  if (payment === null) {
    return { RspCode: '01', Message: 'Payment not found' };
  }

  if (!amountMatches(vnpAmount, payment.amount)) {
    return { RspCode: '04', Message: 'Invalid amount' };
  }

  const eventId = `${paymentCode}:${transactionNo}:${responseCode}`;
  const existingEvent = await orderRepository.findWebhookEvent('vnpay', eventId);

  if (existingEvent !== null && existingEvent.status === 'processed') {
    if (responseCode !== '00') {
      return payment.status === 'success'
        ? { RspCode: '02', Message: 'Payment already confirmed' }
        : { RspCode: '00', Message: 'Confirm Success' };
    }

    if (payment.status === 'success') {
      return { RspCode: '02', Message: 'Payment already confirmed' };
    }
  }

  if (existingEvent === null) {
    try {
      await orderRepository.insertWebhookEvent({
        provider: 'vnpay',
        eventId,
        txnRef: paymentCode,
        payload: query,
      });
    } catch {
      // Concurrent duplicate: the unique key already recorded it.
    }
  }

  const markProcessed = async (): Promise<void> => {
    const currentEvent = existingEvent ?? (await orderRepository.findWebhookEvent('vnpay', eventId));
    if (currentEvent !== null && currentEvent.status !== 'processed') {
      await orderRepository.markWebhookProcessed(currentEvent.id);
    }
  };

  if (responseCode !== '00') {
    const outcome = await applyPaymentFailure(paymentCode, transactionNo, 'gateway_response');

    await markProcessed();

    if (outcome === 'already') {
      return { RspCode: '02', Message: 'Payment already confirmed' };
    }

    return { RspCode: '00', Message: 'Confirm Success' };
  }

  const outcome = await applyPaymentSuccess(paymentCode, transactionNo, 'handle_ipn');

  await markProcessed();

  if (outcome === 'missing') {
    return { RspCode: '01', Message: 'Payment not found' };
  }
  if (outcome === 'already' || outcome === 'overpaid') {
    return { RspCode: '02', Message: 'Payment already confirmed' };
  }
  if (outcome === 'ignored') {
    return { RspCode: '99', Message: 'Invalid payment state' };
  }

  return { RspCode: '00', Message: 'Confirm Success' };
};

const isPastReconcileGrace = (payment: repository.SubscriptionPaymentInstance): boolean =>
  payment.expiresAt !== null &&
  new Date(payment.expiresAt).getTime() + RECONCILE_GRACE_MS <= Date.now();

const reconcileOnePayment = async (
  payment: repository.SubscriptionPaymentInstance,
): Promise<'confirmed' | 'failed' | 'skipped'> => {
  if (!isQueryConfigured()) {
    const outcome = await applyPaymentFailure(payment.paymentCode, '0', 'reconcile_unconfigured');
    return outcome === 'pending_failed' ? 'failed' : 'skipped';
  }

  const pastGrace = isPastReconcileGrace(payment);

  try {
    const result = await queryTransaction({
      txnRef: payment.paymentCode,
      transactionDate: new Date(payment.createdAt),
      ipAddress: '127.0.0.1',
    });

    if (result.responseCode === '00' && result.transactionStatus === '00') {
      if (!amountMatches(result.amount, payment.amount)) {
        logger.warn('subscription_payment_query_amount_mismatch', {
          provider: 'vnpay',
          operation: 'reconcile',
          reason: 'amount_mismatch',
        });
        if (pastGrace) {
          const outcome = await applyPaymentFailure(
            payment.paymentCode,
            result.transactionNo ?? '0',
            'reconcile_amount_mismatch',
          );
          return outcome === 'pending_failed' ? 'failed' : 'skipped';
        }
        return 'skipped';
      }

      const outcome = await applyPaymentSuccess(
        payment.paymentCode,
        result.transactionNo ?? '0',
        'reconcile',
      );
      return outcome === 'success' ? 'confirmed' : 'skipped';
    }

    const definitiveFailure =
      result.responseCode === '91' ||
      (result.responseCode === '00' &&
        result.transactionStatus !== null &&
        result.transactionStatus !== '00' &&
        result.transactionStatus !== '01');

    if (definitiveFailure) {
      const outcome = await applyPaymentFailure(
        payment.paymentCode,
        result.transactionNo ?? '0',
        'reconcile_gateway_failed',
      );
      return outcome === 'pending_failed' ? 'failed' : 'skipped';
    }

    if (pastGrace) {
      const outcome = await applyPaymentFailure(
        payment.paymentCode,
        '0',
        'reconcile_expired',
      );
      return outcome === 'pending_failed' ? 'failed' : 'skipped';
    }

    return 'skipped';
  } catch {
    if (pastGrace) {
      const outcome = await applyPaymentFailure(
        payment.paymentCode,
        '0',
        'reconcile_query_failed',
      );
      return outcome === 'pending_failed' ? 'failed' : 'skipped';
    }
    return 'skipped';
  }
};

export const reconcilePendingPayments = async (): Promise<{
  confirmed: number;
  failed: number;
  skipped: number;
}> => {
  const payments = await repository.listPendingPaymentsPastExpiry(50);

  let confirmed = 0;
  let failed = 0;
  let skipped = 0;

  for (const payment of payments) {
    const outcome = await reconcileOnePayment(payment);
    if (outcome === 'confirmed') confirmed += 1;
    else if (outcome === 'failed') failed += 1;
    else skipped += 1;
  }

  return { confirmed, failed, skipped };
};

export const expireSubscriptionPayments = async (now = new Date()): Promise<number> =>
  isQueryConfigured() ? 0 : repository.expirePendingPayments(now);

export const handleVnpayReturn = async (
  query: Record<string, unknown>,
  ipAddress = '127.0.0.1',
) => {
  const valid = verifyReturnSignature(query);

  if (!valid) {
    return { valid: false, paymentCode: null, status: null, success: false };
  }

  const paymentCode = readQueryString(query, 'vnp_TxnRef');

  if (paymentCode === null) {
    return { valid: true, paymentCode: null, status: null, success: false };
  }

  const responseCode = readQueryString(query, 'vnp_ResponseCode');
  const transactionNo = readQueryString(query, 'vnp_TransactionNo') ?? '0';
  let payment = await repository.getPaymentByCode(paymentCode);

  if (payment === null) {
    return { valid: true, paymentCode: null, status: null, success: false };
  }

  if (payment.status === 'pending' && responseCode !== null && responseCode !== '00') {
    await applyPaymentFailure(payment.paymentCode, transactionNo, 'return_response_code');
  } else if (
    payment.status === 'pending' &&
    responseCode === '00' &&
    isQueryConfigured() &&
    !shouldThrottleReturnQuery(payment.paymentCode)
  ) {
    try {
      const result = await queryTransaction({
        txnRef: payment.paymentCode,
        transactionDate: new Date(payment.createdAt),
        ipAddress,
      });

      if (
        result.responseCode === '00' &&
        result.transactionStatus === '00' &&
        amountMatches(result.amount, payment.amount)
      ) {
        await applyPaymentSuccess(
          payment.paymentCode,
          result.transactionNo ?? '0',
          'return_query',
        );
      }
    } catch {
      // Keep pending for IPN/reconciler when the gateway query is unavailable.
    }
  }

  const latest = (await repository.getPaymentByCode(paymentCode)) ?? payment;

  return {
    valid: true,
    paymentCode: latest.paymentCode,
    status: latest.status,
    success: responseCode === '00' && latest.status === 'success',
  };
};
