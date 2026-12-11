import { QueryTypes } from 'sequelize';
import Decimal from 'decimal.js';
import {
  Bill,
  BillDetail,
  ContractSettlement,
  ElectricWaterUsage,
  LandlordPayout,
  Payment,
  PaymentAllocation,
  PaymentRefund,
  PaymentWebhookEvent,
  PayoutItem,
  PayoutRefundRecovery,
  sequelize,
} from '../../models';
import type { AuthSeedResult } from './auth';
import type { PropertySeedResult } from './property';
import type { TenancySeedResult } from './tenancy';
import {
  type BillRef,
  type ContractRef,
  type PaymentRef,
  chance,
  dateAgo,
  dateOnly,
  faker,
  fixedMoney,
  insertRows,
  pick,
  sumMoney,
} from './context';

export interface BillingSeedResult {
  bills: BillRef[];
  payments: PaymentRef[];
}

interface BillRow extends BillRef {
  month: number;
  year: number;
  paidAmount: string;
}

const BILL_MONTH_COUNT = 6;

const billStatusForIndex = (index: number): string => {
  const bucket = index % 30;
  if (bucket < 24) {
    return 'paid';
  }
  if (bucket < 26) {
    return 'partial';
  }
  if (bucket === 26) {
    return 'unpaid';
  }
  if (bucket === 27) {
    return 'overdue';
  }
  if (bucket === 28) {
    return 'draft';
  }
  return 'canceled';
};

const monthRange = (offset: number): { start: Date; end: Date; month: number; year: number } => {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
  return {
    start,
    end,
    month: start.getUTCMonth() + 1,
    year: start.getUTCFullYear(),
  };
};

const seedBills = async (
  contracts: ContractRef[],
  property: PropertySeedResult,
  auth: AuthSeedResult,
): Promise<BillRow[]> => {
  const houseByRoom = new Map(property.rooms.map((room) => [room.id, room.houseId]));
  const rows: Array<Record<string, unknown>> = [];
  let index = 0;

  for (const contract of contracts) {
    for (let offset = BILL_MONTH_COUNT - 1; offset >= 0; offset -= 1) {
      const range = monthRange(offset);
      const status = billStatusForIndex(index);
      const roomAmount = fixedMoney(contract.monthlyRent);
      const serviceAmount = fixedMoney(new Decimal(roomAmount).times(0.1));
      const otherAmount =
        status === 'draft' || status === 'canceled' || chance(0.65) ? '0.00' : fixedMoney(20_000);
      const discountAmount = chance(0.2) ? fixedMoney(10_000) : '0.00';
      const lateFee =
        status === 'overdue'
          ? fixedMoney(new Decimal(roomAmount).plus(serviceAmount).plus(otherAmount).minus(discountAmount).times(0.05))
          : '0.00';
      const totalAmount = fixedMoney(
        new Decimal(roomAmount)
          .plus(serviceAmount)
          .plus(otherAmount)
          .minus(discountAmount)
          .plus(lateFee),
      );
      const paidAmount =
        status === 'paid'
          ? totalAmount
          : status === 'partial'
            ? fixedMoney(new Decimal(totalAmount).times(0.5))
            : '0.00';
      const billType =
        offset === BILL_MONTH_COUNT - 1
          ? 'first'
          : index % 97 === 0
            ? 'adhoc'
            : index % 151 === 0
              ? 'final'
              : 'monthly';
      const issuedAt =
        status === 'draft'
          ? null
          : new Date(range.start.getTime() + 2 * 24 * 60 * 60 * 1000);
      const dueDate = new Date(range.end.getTime() + 10 * 24 * 60 * 60 * 1000);

      rows.push({
        billCode: `BL${String(contract.id).padStart(5, '0')}${range.year}${String(range.month).padStart(2, '0')}`,
        contractId: contract.id,
        landlordId: contract.landlordId,
        billType,
        month: range.month,
        year: range.year,
        periodStart: dateOnly(range.start),
        periodEnd: dateOnly(range.end),
        roomAmount,
        serviceAmount,
        otherAmount,
        discountAmount,
        lateFee,
        totalAmount,
        paidAmount,
        status,
        sequenceNumber: offset + 1,
        dueDate: dateOnly(dueDate),
        issuedAt,
        paidAt: status === 'paid' ? dateAgo(faker.number.int({ min: 1, max: 25 })) : null,
        note: status === 'canceled' ? 'Hóa đơn hủy do điều chỉnh chỉ số' : null,
        createdAt: issuedAt ?? dateAgo(faker.number.int({ min: 1, max: 30 })),
        updatedAt: dateAgo(1),
      });
      index += 1;
    }
  }

  await insertRows(Bill, rows);
  const dbRows = await sequelize.query<{
    id: number;
    contractId: number;
    landlordId: number;
    month: number;
    year: number;
    totalAmount: string;
    paidAmount: string;
    status: string;
  }>(
    `SELECT id, contractId, landlordId, month, year, totalAmount, paidAmount, status
       FROM bills ORDER BY id ASC`,
    { type: QueryTypes.SELECT },
  );

  const contractById = new Map(contracts.map((contract) => [contract.id, contract]));
  const seedRows = dbRows.map((row) => ({
    id: Number(row.id),
    contractId: Number(row.contractId),
    landlordId: Number(row.landlordId),
    month: Number(row.month),
    year: Number(row.year),
    totalAmount: row.totalAmount,
    paidAmount: row.paidAmount,
    status: row.status,
  }));

  const detailRows: Array<Record<string, unknown>> = [];
  const usageRows: Array<Record<string, unknown>> = [];

  seedRows.forEach((bill, index) => {
    const contract = contractById.get(bill.contractId);
    const houseId = contract === undefined ? undefined : houseByRoom.get(contract.roomId);
    const houseServices = property.services.filter((service) => service.houseId === houseId);
    const electric = houseServices.find((service) => service.name === 'Điện');
    const water = houseServices.find((service) => service.name === 'Nước');
    const extraType = ['other', 'discount', 'prorate', 'penalty'][index % 4] ?? 'other';
    const roomAmount = fixedMoney(contract?.monthlyRent ?? '0');
    const serviceAmount = fixedMoney(new Decimal(roomAmount).times(0.1));
    const serviceHalf = fixedMoney(new Decimal(serviceAmount).div(2));

    detailRows.push({
      billId: bill.id,
      itemType: 'room',
      serviceId: null,
      description: 'Tiền thuê phòng',
      oldValue: null,
      newValue: null,
      quantity: '1.00',
      unit: 'tháng',
      unitPrice: roomAmount,
      subTotal: roomAmount,
    });

    detailRows.push({
      billId: bill.id,
      itemType: 'service',
      serviceId: electric?.id ?? null,
      description: 'Tiền điện sinh hoạt',
      oldValue: '1200.00',
      newValue: '1320.00',
      quantity: '1.00',
      unit: 'kỳ',
      unitPrice: serviceHalf,
      subTotal: serviceHalf,
    });

    detailRows.push({
      billId: bill.id,
      itemType: 'service',
      serviceId: water?.id ?? null,
      description: 'Tiền nước sinh hoạt',
      oldValue: '80.00',
      newValue: '85.00',
      quantity: '1.00',
      unit: 'kỳ',
      unitPrice: serviceHalf,
      subTotal: serviceHalf,
    });

    detailRows.push({
      billId: bill.id,
      itemType: extraType,
      serviceId: null,
      description:
        extraType === 'discount'
          ? 'Giảm giá khách hàng thân thiết'
          : extraType === 'penalty'
            ? 'Phí chậm thanh toán'
            : extraType === 'prorate'
              ? 'Điều chỉnh theo ngày ở'
              : 'Phí khác',
      oldValue: null,
      newValue: null,
      quantity: '1.00',
      unit: null,
      unitPrice:
        extraType === 'discount' ? '-10000.00' : extraType === 'penalty' ? '25000.00' : '20000.00',
      subTotal:
        extraType === 'discount' ? '-10000.00' : extraType === 'penalty' ? '25000.00' : '20000.00',
    });

    if (electric !== undefined && water !== undefined && contract !== undefined) {
      usageRows.push({
        roomId: contract.roomId,
        serviceId: electric.id,
        readingType: 'monthly',
        month: bill.month,
        year: bill.year,
        oldValue: '1200.00',
        newValue: '1320.00',
        isMeterReset: false,
        usageValue: '120.00',
        imageProofMediaId: auth.media.meterReading[0] ?? null,
        recordedBy: contract.landlordId,
        billId: bill.id,
        createdAt: dateAgo(faker.number.int({ min: 1, max: 40 })),
        updatedAt: dateAgo(1),
      });
      usageRows.push({
        roomId: contract.roomId,
        serviceId: water.id,
        readingType: 'monthly',
        month: bill.month,
        year: bill.year,
        oldValue: '80.00',
        newValue: '85.00',
        isMeterReset: chance(0.03),
        usageValue: '5.00',
        imageProofMediaId: auth.media.meterReading[0] ?? null,
        recordedBy: contract.landlordId,
        billId: bill.id,
        createdAt: dateAgo(faker.number.int({ min: 1, max: 40 })),
        updatedAt: dateAgo(1),
      });
    }
  });

  await insertRows(BillDetail, detailRows);
  await insertRows(ElectricWaterUsage, usageRows);

  const usedRooms = new Set(contracts.map((contract) => contract.roomId));
  const extraRooms = property.rooms.filter((room) => !usedRooms.has(room.id)).slice(0, 10);
  const extraUsages: Array<Record<string, unknown>> = [];
  extraRooms.forEach((room, index) => {
    const services = property.services.filter(
      (service) => service.houseId === room.houseId && (service.name === 'Điện' || service.name === 'Nước'),
    );
    services.forEach((service, serviceIndex) => {
      extraUsages.push({
        roomId: room.id,
        serviceId: service.id,
        readingType: index < 5 ? 'move_in' : 'move_out',
        month: index < 5 ? 1 : 12,
        year: 2026 + (serviceIndex % 2 === 0 ? 0 : 1),
        oldValue: '0.00',
        newValue: service.name === 'Điện' ? '45.00' : '3.00',
        isMeterReset: index % 4 === 0,
        usageValue: service.name === 'Điện' ? '45.00' : '3.00',
        imageProofMediaId: auth.media.meterReading[0] ?? null,
        recordedBy: auth.admins[0]?.id ?? null,
        billId: null,
        createdAt: dateAgo(faker.number.int({ min: 1, max: 100 })),
        updatedAt: dateAgo(1),
      });
    });
  });

  await insertRows(ElectricWaterUsage, extraUsages);

  return seedRows;
};

const seedBillPayments = async (
  bills: BillRow[],
  contracts: ContractRef[],
  property: PropertySeedResult,
  auth: AuthSeedResult,
): Promise<PaymentRef[]> => {
  const contractById = new Map(contracts.map((contract) => [contract.id, contract]));
  const roomById = new Map(property.rooms.map((room) => [room.id, room]));
  const houseById = new Map(property.houses.map((house) => [house.id, house]));
  const methods = ['cash', 'bank_transfer', 'momo', 'zalopay', 'vnpay'] as const;
  const rows: Array<Record<string, unknown>> = [];

  bills.forEach((bill, index) => {
    if (new Decimal(bill.paidAmount).lessThanOrEqualTo(0)) {
      return;
    }
    const contract = contractById.get(bill.contractId);
    if (contract === undefined) {
      return;
    }
    const room = roomById.get(contract.roomId);
    const house = room === undefined ? undefined : houseById.get(room.houseId);
    const method = methods[index % methods.length] ?? 'bank_transfer';
    const collectionMode = method === 'cash' || method === 'bank_transfer' ? 'direct' : 'platform';
    const paidAt = dateAgo(faker.number.int({ min: 1, max: 60 }));

    rows.push({
      paymentCode: `PAY-BILL-${bill.id}`,
      billId: bill.id,
      depositId: null,
      payerId: contract.tenantId,
      landlordId: contract.landlordId,
      amount: bill.paidAmount,
      collectionMode,
      method,
      receiverBankAccountId: house?.defaultBankAccountId ?? null,
      gatewayProvider: collectionMode === 'platform' ? method : null,
      gatewayTxnId: collectionMode === 'platform' ? `GW-${bill.id}` : null,
      transferContent: `Thanh toan hoa don ${bill.id}`,
      proofImageMediaId: auth.media.paymentProof[0] ?? null,
      status: 'success',
      idempotencyKey: `seed-bill-payment-${bill.id}`,
      confirmedBy: auth.admins[0]?.id ?? null,
      confirmedAt: paidAt,
      rejectReason: null,
      paidAt,
      gatewayPayload: collectionMode === 'platform' ? { seeded: true, billId: bill.id } : null,
      createdAt: paidAt,
      updatedAt: dateAgo(1),
    });
  });

  const extraTargets = bills.filter((bill) => new Decimal(bill.totalAmount).greaterThan(0));
  const extraSpecs = [
    { status: 'pending', count: 3 },
    { status: 'awaiting_confirmation', count: 2 },
    { status: 'failed', count: 2 },
    { status: 'canceled', count: 2 },
    { status: 'refunded', count: 5 },
  ] as const;

  extraSpecs.forEach((spec, specIndex) => {
    for (let count = 0; count < spec.count; count += 1) {
      const bill = pick(extraTargets);
      const contract = contractById.get(bill.contractId);
      if (contract === undefined) {
        continue;
      }
      const method = pick(methods);
      const collectionMode = method === 'cash' ? 'direct' : 'platform';
      const amount = fixedMoney(new Decimal(bill.totalAmount).times(0.1));
      const paidAt = spec.status === 'refunded' ? dateAgo(faker.number.int({ min: 1, max: 30 })) : null;

      rows.push({
        paymentCode: `PX${bill.id}${specIndex}${count}`,
        billId: bill.id,
        depositId: null,
        payerId: contract.tenantId,
        landlordId: contract.landlordId,
        amount,
        collectionMode,
        method,
        receiverBankAccountId: null,
        gatewayProvider: collectionMode === 'platform' ? method : null,
        gatewayTxnId: collectionMode === 'platform' ? `GW-EXTRA-${bill.id}-${count}` : null,
        transferContent: `Thanh toan thu nghiem ${bill.id}`,
        proofImageMediaId: auth.media.paymentProof[0] ?? null,
        status: spec.status,
        idempotencyKey: `seed-extra-payment-${spec.status}-${bill.id}-${count}`,
        confirmedBy: spec.status === 'refunded' ? auth.admins[0]?.id ?? null : null,
        confirmedAt: paidAt,
        rejectReason: spec.status === 'canceled' ? 'Người dùng hủy giao dịch' : null,
        paidAt,
        gatewayPayload: collectionMode === 'platform' ? { seeded: true, extra: true } : null,
        createdAt: dateAgo(faker.number.int({ min: 1, max: 30 })),
        updatedAt: dateAgo(1),
      });
    }
  });

  await insertRows(Payment, rows);
  const dbRows = await sequelize.query<{
    id: number;
    billId: number | null;
    depositId: number | null;
    payerId: number;
    landlordId: number;
    amount: string;
    collectionMode: 'direct' | 'platform';
    status: string;
    paymentCode: string;
  }>(
    `SELECT id, billId, depositId, payerId, landlordId, amount, collectionMode, status, paymentCode
       FROM payments ORDER BY id ASC`,
    { type: QueryTypes.SELECT },
  );

  const allocationRows: Array<Record<string, unknown>> = [];
  for (const payment of dbRows) {
    if (payment.billId === null || payment.status !== 'success') {
      continue;
    }
    const bill = bills.find((item) => item.id === Number(payment.billId));
    if (bill === undefined || new Decimal(bill.paidAmount).lessThanOrEqualTo(0)) {
      continue;
    }
    allocationRows.push({
      paymentId: Number(payment.id),
      billId: bill.id,
      amount: bill.paidAmount,
      createdAt: dateAgo(faker.number.int({ min: 1, max: 50 })),
    });
  }

  await insertRows(PaymentAllocation, allocationRows);

  return dbRows.map((row) => ({
    id: Number(row.id),
    billId: row.billId === null ? null : Number(row.billId),
    depositId: row.depositId === null ? null : Number(row.depositId),
    payerId: Number(row.payerId),
    landlordId: Number(row.landlordId),
    amount: row.amount,
    collectionMode: row.collectionMode,
    status: row.status,
  }));
};

const seedDepositPayment = async (
  payments: PaymentRef[],
  tenancy: TenancySeedResult,
  auth: AuthSeedResult,
): Promise<void> => {
  const deposit = tenancy.deposits.find((item) => item.status === 'held');
  if (deposit === undefined) {
    return;
  }
  const amount = fixedMoney(new Decimal(deposit.amount).times(0.2));
  await insertRows(Payment, [
    {
      paymentCode: `PAY-DEPOSIT-${deposit.id}`,
      billId: null,
      depositId: deposit.id,
      payerId: deposit.userId,
      landlordId: auth.landlords[0]?.id ?? deposit.userId,
      amount,
      collectionMode: 'direct',
      method: 'deposit_offset',
      receiverBankAccountId: null,
      gatewayProvider: null,
      gatewayTxnId: null,
      transferContent: 'Thanh toan tien coc bang tien coc cu',
      proofImageMediaId: null,
      status: 'success',
      idempotencyKey: `seed-deposit-payment-${deposit.id}`,
      confirmedBy: auth.admins[0]?.id ?? null,
      confirmedAt: dateAgo(5),
      rejectReason: null,
      paidAt: dateAgo(5),
      gatewayPayload: null,
      createdAt: dateAgo(5),
      updatedAt: dateAgo(1),
    },
  ]);
  payments.push({
    id: 0,
    billId: null,
    depositId: deposit.id,
    payerId: deposit.userId,
    landlordId: auth.landlords[0]?.id ?? deposit.userId,
    amount,
    collectionMode: 'direct',
    status: 'success',
  });
};

const seedRefunds = async (payments: PaymentRef[], auth: AuthSeedResult): Promise<void> => {
  const refundedPayments = payments.filter((payment) => payment.status === 'refunded');
  const statuses = ['pending', 'processing', 'success', 'failed', 'canceled'] as const;
  const rows: Array<Record<string, unknown>> = [];

  statuses.forEach((status, index) => {
    const payment = refundedPayments[index];
    if (payment === undefined) {
      return;
    }
    rows.push({
      refundCode: `RF-${payment.id}`,
      paymentId: payment.id,
      amount: fixedMoney(new Decimal(payment.amount).times(0.5)),
      reason: 'Hoàn tiền theo yêu cầu',
      gatewayProvider: 'vnpay',
      gatewayRefundTxnId: `RF-GW-${payment.id}`,
      status,
      requestedBy: auth.admins[0]?.id ?? null,
      approvedBy: status === 'success' ? auth.admins[0]?.id ?? null : null,
      refundedAt: status === 'success' ? dateAgo(faker.number.int({ min: 1, max: 20 })) : null,
      createdAt: dateAgo(faker.number.int({ min: 1, max: 30 })),
      updatedAt: dateAgo(1),
    });
  });

  await insertRows(PaymentRefund, rows);
};

const seedWebhooks = async (payments: PaymentRef[]): Promise<void> => {
  const statuses = ['received', 'processed', 'failed', 'ignored'] as const;
  const rows: Array<Record<string, unknown>> = [];

  statuses.forEach((status, index) => {
    const payment = payments[index];
    if (payment === undefined) {
      return;
    }
    rows.push({
      provider: ['vnpay', 'momo', 'zalopay'][index % 3],
      eventId: `evt-seed-${payment.id}`,
      paymentId: payment.id,
      payload: { paymentId: payment.id, seeded: true },
      signatureValid: status !== 'failed',
      status,
      errorMessage: status === 'failed' ? 'Chữ ký không hợp lệ' : null,
      receivedAt: dateAgo(faker.number.int({ min: 1, max: 10 })),
      processedAt: status === 'processed' ? dateAgo(1) : null,
    });
  });

  await insertRows(PaymentWebhookEvent, rows);
};

const seedPayouts = async (
  payments: PaymentRef[],
  auth: AuthSeedResult,
  property: PropertySeedResult,
): Promise<void> => {
  const usable = payments.filter(
    (payment) => payment.status === 'success' && payment.billId !== null,
  );
  const statuses = ['pending', 'processing', 'paid', 'failed', 'canceled'] as const;
  const houseById = new Map(property.houses.map((house) => [house.id, house]));
  const payoutRows: Array<Record<string, unknown>> = [];

  statuses.forEach((status, payoutIndex) => {
    const items = usable.slice(payoutIndex * 8, payoutIndex * 8 + 8);
    if (items.length === 0) {
      return;
    }
    const landlordId = items[0]?.landlordId ?? auth.landlords[0]?.id ?? 1;
    const landlord = auth.landlords.find((user) => user.id === landlordId);
    const house = landlord === undefined ? undefined : [...houseById.values()].find((item) => item.landlordId === landlord.id);
    const gross = fixedMoney(sumMoney(items.map((item) => item.amount)));
    const fee = fixedMoney(new Decimal(gross).times(0.05));
    const net = fixedMoney(new Decimal(gross).minus(fee));

    payoutRows.push({
      payoutCode: `PO-${payoutIndex + 1}`,
      landlordId,
      bankAccountId: house?.defaultBankAccountId ?? null,
      grossAmount: gross,
      platformFee: fee,
      netAmount: net,
      status,
      transferRef: status === 'paid' ? `TRF-${payoutIndex + 1}` : null,
      paidAt: status === 'paid' ? dateAgo(faker.number.int({ min: 1, max: 30 })) : null,
      paidBy: status === 'paid' ? auth.admins[0]?.id ?? null : null,
      note: status === 'failed' ? 'Ngân hàng từ chối giao dịch' : null,
      createdAt: dateAgo(faker.number.int({ min: 1, max: 40 })),
      updatedAt: dateAgo(1),
    });
  });

  await insertRows(LandlordPayout, payoutRows);
  const payoutDb = await sequelize.query<{ id: number; payoutCode: string }>(
    'SELECT id, payoutCode FROM landlord_payouts ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );

  const itemRows: Array<Record<string, unknown>> = [];
  statuses.forEach((_status, payoutIndex) => {
    const payout = payoutDb[payoutIndex];
    const items = usable.slice(payoutIndex * 8, payoutIndex * 8 + 8);
    if (payout === undefined) {
      return;
    }
    items.forEach((payment) => {
      itemRows.push({
        payoutId: Number(payout.id),
        paymentId: payment.id,
        amount: payment.amount,
        fee: fixedMoney(new Decimal(payment.amount).times(0.05)),
      });
    });
  });

  await insertRows(PayoutItem, itemRows);
};

const seedRecoveries = async (): Promise<void> => {
  const itemRows = await sequelize.query<{ id: number }>(
    'SELECT id FROM payout_items ORDER BY id ASC LIMIT 4',
    { type: QueryTypes.SELECT },
  );
  const refundRows = await sequelize.query<{ id: number; amount: string }>(
    'SELECT id, amount FROM payment_refunds ORDER BY id ASC LIMIT 4',
    { type: QueryTypes.SELECT },
  );
  const statuses = ['pending', 'recovered', 'failed', 'canceled'] as const;
  const rows: Array<Record<string, unknown>> = [];

  statuses.forEach((status, index) => {
    const item = itemRows[index];
    const refund = refundRows[index];
    if (item === undefined || refund === undefined) {
      return;
    }
    rows.push({
      payoutItemId: Number(item.id),
      refundId: Number(refund.id),
      amount: fixedMoney(new Decimal(refund.amount).times(0.5)),
      status,
      recoveredAt: status === 'recovered' ? dateAgo(faker.number.int({ min: 1, max: 20 })) : null,
      recoveredByPayoutId: null,
      note: status === 'failed' ? 'Không thu hồi được' : null,
      createdAt: dateAgo(faker.number.int({ min: 1, max: 30 })),
      updatedAt: dateAgo(1),
    });
  });

  await insertRows(PayoutRefundRecovery, rows);
};

const seedSettlements = async (
  contracts: ContractRef[],
  bills: BillRow[],
  tenancy: TenancySeedResult,
): Promise<void> => {
  const statuses = ['draft', 'confirmed', 'completed'] as const;
  const candidates = contracts.filter(
    (contract) =>
      contract.status === 'finished' ||
      contract.status === 'terminated' ||
      contract.status === 'liquidated',
  );
  const billByContract = new Map<number, number>();
  for (const bill of bills) {
    if (!billByContract.has(bill.contractId)) {
      billByContract.set(bill.contractId, bill.id);
    }
  }
  const depositByContract = new Map(
    tenancy.deposits
      .filter((deposit) => deposit.contractId !== null)
      .map((deposit) => [Number(deposit.contractId), deposit]),
  );
  const rows: Array<Record<string, unknown>> = [];

  for (let index = 0; index < 150; index += 1) {
    const contract = candidates[index % Math.max(1, candidates.length)];
    if (contract === undefined) {
      continue;
    }
    const deposit = depositByContract.get(contract.id);
    const depositHeld = deposit?.amount ?? '0.00';
    const damage = fixedMoney(new Decimal(depositHeld).times(0.05));
    const unpaid = fixedMoney(new Decimal(depositHeld).times(0.02));
    const other = chance(0.3) ? fixedMoney(50_000) : '0.00';
    const deduction = new Decimal(damage).plus(unpaid).plus(other);
    const refund = Decimal.max(0, new Decimal(depositHeld).minus(deduction));
    const due = Decimal.max(0, deduction.minus(depositHeld));
    const status = statuses[index % statuses.length] ?? 'draft';

    rows.push({
      contractId: contract.id,
      finalBillId: billByContract.get(contract.id) ?? null,
      depositHeld,
      damageDeduction: damage,
      unpaidDeduction: unpaid,
      otherDeduction: other,
      refundAmount: fixedMoney(refund),
      amountDue: fixedMoney(due),
      debtDueDate: due.greaterThan(0) ? dateOnly(dateAhead(30)) : null,
      status,
      settledBy: status === 'draft' ? null : contract.landlordId,
      settledAt: status === 'draft' ? null : dateAgo(faker.number.int({ min: 1, max: 30 })),
      note: status === 'draft' ? null : 'Quyết toán khi kết thúc hợp đồng',
      createdAt: dateAgo(faker.number.int({ min: 1, max: 120 })),
      updatedAt: dateAgo(1),
    });
  }

  await insertRows(ContractSettlement, rows);
};

const dateAhead = (days: number): Date => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date;
};

export const seedBilling = async (
  auth: AuthSeedResult,
  property: PropertySeedResult,
  tenancy: TenancySeedResult,
): Promise<BillingSeedResult> => {
  const bills = await seedBills(tenancy.activeContracts, property, auth);
  const payments = await seedBillPayments(bills, tenancy.activeContracts, property, auth);
  await seedDepositPayment(payments, tenancy, auth);
  await seedRefunds(payments, auth);
  await seedWebhooks(payments);
  await seedPayouts(payments, auth, property);
  await seedRecoveries();
  await seedSettlements(tenancy.contracts, bills, tenancy);

  return { bills, payments };
};
