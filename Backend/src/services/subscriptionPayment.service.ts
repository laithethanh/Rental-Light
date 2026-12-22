import { randomBytes } from 'node:crypto';
import { UniqueConstraintError } from 'sequelize';
import { sequelize } from '../config/database';
import { env } from '../config/env';
import * as orderRepository from '../repositories/listing.repository';
import * as repository from '../repositories/subscription.repository';
import { appError } from '../utils/AppError';
import { formatMoney, formatVnd } from '../utils/money';
import { logger } from '../utils/logger';
import { notify } from './notification.service';
import { getRuntimeSettings } from './runtimeSettings.service';
import {
  amountMatches,
  buildPaymentUrl,
  isVnpayConfigured,
  readQueryString,
  verifyReturnSignature,
} from './platform/vnpay.service';

const PAYMENT_PREFIX = 'SUB';
const PAYMENT_TTL_MS = 15 * 60 * 1000;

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
  });

const paymentUrlResponse = (
  payment: repository.SubscriptionPaymentInstance,
  ipAddress: string,
): { payment: ReturnType<typeof serializePayment>; paymentUrl: string | null } => {
  const runtime = getRuntimeSettings();

  return {
    payment: serializePayment(payment),
    paymentUrl:
      payment.status === 'pending' &&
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
    payment = await sequelize.transaction(async (transaction) => {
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
      await repository.expirePendingPaymentsByInvoice(invoice.id, now, transaction);

      const pending = await repository.getPendingPaymentByInvoice(invoice.id, transaction, true);

      if (pending !== null) {
        return pending;
      }

      return repository.insertPayment(
        {
          paymentCode: generatePaymentCode(),
          invoiceId: invoice.id,
          subscriptionId: subscription.id,
          landlordId: input.landlordId,
          amount: formatMoney(invoice.totalAmount),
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
      if (raced === null) throw error;
      if (raced.invoiceId !== input.invoiceId || raced.landlordId !== input.landlordId) {
        throw appError('IDEMPOTENCY_KEY_REUSED');
      }
      return paymentUrlResponse(raced, input.ipAddress);
    }
    throw error;
  }

  return paymentUrlResponse(payment, input.ipAddress);
};

export interface IpnResult {
  RspCode: string;
  Message: string;
}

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
    return payment.status === 'success'
      ? { RspCode: '02', Message: 'Payment already confirmed' }
      : { RspCode: '00', Message: 'Confirm Success' };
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
    if (currentEvent !== null) {
      await orderRepository.markWebhookProcessed(currentEvent.id);
    }
  };

  if (responseCode !== '00') {
    const outcome = await sequelize.transaction(async (transaction) => {
      const locked = await repository.getPaymentByCode(paymentCode, transaction, true);

      if (locked === null) return 'missing' as const;
      if (locked.status === 'success') return 'already' as const;

      if (locked.status === 'pending') {
        await repository.savePayment(
          locked,
          { status: 'failed', gatewayTxnId: transactionNo },
          transaction,
        );
      }

      return 'failed' as const;
    });

    await markProcessed();

    if (outcome === 'already') {
      return { RspCode: '02', Message: 'Payment already confirmed' };
    }

    return { RspCode: '00', Message: 'Confirm Success' };
  }

  const outcome = await sequelize.transaction(async (transaction) => {
    const locked = await repository.getPaymentByCode(paymentCode, transaction, true);

    if (locked === null) return 'missing' as const;
    if (locked.status === 'success') return 'already' as const;
    if (locked.status !== 'pending') return 'ignored' as const;

    const now = new Date();

    if (locked.expiresAt !== null && locked.expiresAt.getTime() <= now.getTime()) {
      await repository.savePayment(
        locked,
        { status: 'failed', gatewayTxnId: transactionNo },
        transaction,
      );
      return 'expired' as const;
    }

    await repository.savePayment(
      locked,
      { status: 'success', gatewayTxnId: transactionNo, paidAt: now },
      transaction,
    );

    const invoice = await repository.getInvoiceById(locked.invoiceId, transaction, true);

    if (invoice === null) {
      return 'success' as const;
    }

    if (invoice.status === 'paid') {
      logger.warn('subscription_payment_overpaid', {
        provider: 'vnpay',
        operation: 'handle_ipn',
        status: 'paid',
        reason: 'invoice_already_paid',
      });
      return 'overpayment' as const;
    }

    if (invoice.status === 'canceled') {
      logger.warn('subscription_payment_overpaid', {
        provider: 'vnpay',
        operation: 'handle_ipn',
        status: 'canceled',
        reason: 'invoice_canceled',
      });
      return 'overpayment' as const;
    }

    await repository.saveInvoice(invoice, { status: 'paid', paidAt: now }, transaction);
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

    return 'success' as const;
  });

  await markProcessed();

  if (outcome === 'missing') {
    return { RspCode: '01', Message: 'Payment not found' };
  }
  if (outcome === 'expired') {
    return { RspCode: '99', Message: 'Payment expired' };
  }
  if (outcome === 'already' || outcome === 'overpayment') {
    return { RspCode: '02', Message: 'Payment already confirmed' };
  }

  return { RspCode: '00', Message: 'Confirm Success' };
};

export const expireSubscriptionPayments = async (now = new Date()): Promise<number> =>
  repository.expirePendingPayments(now);

export const handleVnpayReturn = async (query: Record<string, unknown>) => {
  const valid = verifyReturnSignature(query);
  const paymentCode = readQueryString(query, 'vnp_TxnRef');
  const payment =
    paymentCode === null ? null : await repository.getPaymentByCode(paymentCode);

  return {
    valid,
    paymentCode,
    status: payment?.status ?? null,
    success:
      valid &&
      payment !== null &&
      payment.status === 'success' &&
      readQueryString(query, 'vnp_ResponseCode') === '00',
  };
};
