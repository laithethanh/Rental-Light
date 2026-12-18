import { randomBytes } from 'node:crypto';
import { sequelize } from '../config/database';
import { env } from '../config/env';
import * as orderRepository from '../repositories/listing.repository';
import * as repository from '../repositories/subscription.repository';
import { appError } from '../utils/AppError';
import { formatMoney } from '../utils/money';
import { notify } from './notification.service';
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
    returnUrl: `${env.public.landlordWebBaseUrl}/`,
  });

const paymentUrlResponse = (
  payment: repository.SubscriptionPaymentInstance,
  ipAddress: string,
): { payment: ReturnType<typeof serializePayment>; paymentUrl: string | null } => ({
  payment: serializePayment(payment),
  paymentUrl:
    payment.status === 'pending' && payment.provider === 'vnpay' && isVnpayConfigured()
      ? buildPaymentUrlFor(payment, ipAddress)
      : null,
});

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

  if (!isVnpayConfigured()) {
    throw appError('FEATURE_DISABLED', {
      message: 'Cổng thanh toán VNPay chưa được cấu hình.',
    });
  }

  const payment = await sequelize.transaction(async (transaction) => {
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

    const pending = await repository.getPendingPaymentByInvoice(invoice.id, transaction);

    if (
      pending !== null &&
      (pending.expiresAt === null || pending.expiresAt.getTime() > Date.now())
    ) {
      return pending;
    }

    return repository.insertPayment(
      {
        paymentCode: generatePaymentCode(),
        invoiceId: invoice.id,
        subscriptionId: subscription.id,
        landlordId: input.landlordId,
        amount: formatMoney(invoice.totalAmount),
        provider: 'vnpay',
        idempotencyKey: input.idempotencyKey,
        expiresAt: new Date(Date.now() + PAYMENT_TTL_MS),
      },
      transaction,
    );
  });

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
  const transactionNo = readQueryString(query, 'vnp_TransactionNo') ?? '0';
  const vnpAmount = readQueryString(query, 'vnp_Amount');

  if (paymentCode === null || responseCode === null) {
    return { RspCode: '99', Message: 'Missing parameters' };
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

  if (responseCode !== '00') {
    await sequelize.transaction(async (transaction) => {
      const locked = await repository.getPaymentByCode(paymentCode, transaction, true);

      if (locked !== null && locked.status === 'pending') {
        await repository.savePayment(
          locked,
          { status: 'failed', gatewayTxnId: transactionNo },
          transaction,
        );
      }
    });

    const currentEvent = existingEvent ?? (await orderRepository.findWebhookEvent('vnpay', eventId));
    if (currentEvent !== null) {
      await orderRepository.markWebhookProcessed(currentEvent.id);
    }

    return { RspCode: '00', Message: 'Confirm Success' };
  }

  await sequelize.transaction(async (transaction) => {
    const locked = await repository.getPaymentByCode(paymentCode, transaction, true);

    if (locked === null || locked.status !== 'pending') {
      return;
    }

    const paidAt = new Date();

    await repository.savePayment(
      locked,
      { status: 'success', gatewayTxnId: transactionNo, paidAt },
      transaction,
    );

    const invoice = await repository.getInvoiceById(locked.invoiceId, transaction, true);

    if (invoice !== null && invoice.status !== 'paid') {
      await repository.saveInvoice(invoice, { status: 'paid', paidAt }, transaction);
      await notify(
        locked.landlordId,
        'payment',
        'Đã thanh toán phí quản lý',
        `Đã ghi nhận thanh toán ${formatMoney(invoice.totalAmount)} đ cho hóa đơn kỳ ${invoice.periodStart} - ${invoice.periodEnd}. Gói quản lý đã hoạt động trở lại.`,
        'subscription_invoice',
        invoice.id,
        ['in_app', 'push'],
        { transaction },
      );
    }

    const subscription = await repository.getSubscriptionById(
      locked.subscriptionId,
      transaction,
      true,
    );

    if (subscription !== null) {
      await repository.saveSubscription(
        subscription,
        { status: 'active', lockedAt: null },
        transaction,
      );
    }
  });

  const currentEvent = existingEvent ?? (await orderRepository.findWebhookEvent('vnpay', eventId));
  if (currentEvent !== null) {
    await orderRepository.markWebhookProcessed(currentEvent.id);
  }

  return { RspCode: '00', Message: 'Confirm Success' };
};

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
