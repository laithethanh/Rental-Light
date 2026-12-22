import { Op, UniqueConstraintError, type Transaction } from 'sequelize';
import type Decimal from 'decimal.js';
import {
  Bill,
  Contract,
  ContractOccupant,
  ContractSettlement,
  Deposit,
  DepositRefundTransfer,
  HandoverRecord,
  MoveOutRequest,
  Payment,
  PaymentAllocation,
  Room,
  type BillAttributes,
  type ContractAttributes,
  type ContractSettlementAttributes,
  type DepositAttributes,
  type RoomAttributes,
} from '../models';
import * as settlementRepository from '../repositories/settlement.repository';
import { appError } from '../utils/AppError';
import { generateBusinessCode } from '../utils/businessCode';
import { getVietnamTimeParts } from '../utils/dateTime';
import { formatMoney, formatVnd, moneyEquals, toMoney } from '../utils/money';
import { withTransactionRetry } from '../utils/transaction';
import { recordActivity } from './activityLog.service';
import { createAdhocBill } from './bill.service';
import { notify, notifyHouseMembers } from './notification.service';
import { markDepositPaymentsRefunded } from './payment.service';
import type { RequestContext } from './session.service';
import type {
  CreateSettlementInput,
  UpdateSettlementInput,
} from '../validators/settlement.validator';

const SETTLEABLE_CONTRACT_STATUSES = ['active', 'terminated', 'finished'] as const;
const COMPLETABLE_CONTRACT_STATUSES = ['finished', 'terminated'] as const;
const ISSUED_BILL_STATUSES = ['unpaid', 'partial', 'overdue', 'paid'] as const;
const UNISSUED_BILL_STATUSES = ['draft', 'canceled'] as const;
const COUNTED_DEPOSIT_STATUSES = [
  'held',
  'converted',
  'refunded',
  'forfeited',
] as const;

const zero = (): Decimal => toMoney(0);

const maxMoney = (left: Decimal, right: Decimal): Decimal =>
  left.greaterThan(right) ? left : right;

const minMoney = (left: Decimal, right: Decimal): Decimal =>
  left.lessThan(right) ? left : right;

const todayDateOnly = (): string => {
  const { year, month, day } = getVietnamTimeParts(new Date());
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

const addDaysDateOnly = (value: string, days: number): string => {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const mapSettlement = (row: ContractSettlementAttributes) => ({
  id: row.id,
  contractId: row.contractId,
  finalBillId: row.finalBillId,
  depositHeld: formatMoney(row.depositHeld),
  damageDeduction: formatMoney(row.damageDeduction),
  unpaidDeduction: formatMoney(row.unpaidDeduction),
  otherDeduction: formatMoney(row.otherDeduction),
  refundAmount: formatMoney(row.refundAmount),
  amountDue: formatMoney(row.amountDue),
  debtDueDate: row.debtDueDate,
  status: row.status,
  settledBy: row.settledBy,
  settledAt: row.settledAt,
  note: row.note,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

const deriveAmounts = (
  depositHeld: Decimal,
  damageDeduction: Decimal,
  unpaidDeduction: Decimal,
  otherDeduction: Decimal,
): { refundAmount: Decimal; amountDue: Decimal } => {
  const totalDeduction = damageDeduction.plus(unpaidDeduction).plus(otherDeduction);
  const net = depositHeld.minus(totalDeduction);

  return {
    refundAmount: maxMoney(net, zero()),
    amountDue: maxMoney(net.negated(), zero()),
  };
};

const isCountedDeposit = (deposit: DepositAttributes): boolean =>
  COUNTED_DEPOSIT_STATUSES.includes(
    deposit.status as (typeof COUNTED_DEPOSIT_STATUSES)[number],
  );

/**
 * Số cọc còn đang giữ của hợp đồng = tổng (amount - forfeitedAmount) của các cọc
 * còn hiệu lực. Trừ phần đã tịch thu trước đó để khớp với công thức quyết toán.
 */
const depositHeldOf = (deposit: DepositAttributes): Decimal =>
  maxMoney(
    toMoney(deposit.amount).minus(toMoney(deposit.forfeitedAmount)),
    zero(),
  );

const sumDepositHeld = (deposits: DepositAttributes[]): Decimal =>
  deposits
    .filter(isCountedDeposit)
    .reduce<Decimal>((total, deposit) => total.plus(depositHeldOf(deposit)), zero());

const billOutstanding = (bill: BillAttributes): Decimal => {
  const outstanding = toMoney(bill.totalAmount).minus(toMoney(bill.paidAmount));
  return maxMoney(outstanding, zero());
};

/**
 * Hóa đơn còn nợ = hóa đơn đã phát hành (không draft/canceled) và còn dư nợ.
 * `finalBillId` được tính kể cả khi còn draft để bản nháp quyết toán không lệch
 * sau khi hóa đơn final được phát hành.
 */
const outstandingBillsOf = (
  bills: BillAttributes[],
  finalBillId: number | null,
): BillAttributes[] =>
  bills.filter((bill) => {
    const issued = !UNISSUED_BILL_STATUSES.includes(
      bill.status as (typeof UNISSUED_BILL_STATUSES)[number],
    );

    if (!issued && bill.id !== finalBillId) {
      return false;
    }

    return billOutstanding(bill).greaterThan(0);
  });

const sumBillOutstanding = (
  bills: BillAttributes[],
  finalBillId: number | null,
): Decimal =>
  outstandingBillsOf(bills, finalBillId).reduce<Decimal>(
    (total, bill) => total.plus(billOutstanding(bill)),
    zero(),
  );

const nextBillStatus = (bill: BillAttributes, paid: Decimal): BillAttributes['status'] => {
  if (paid.greaterThanOrEqualTo(toMoney(bill.totalAmount))) {
    return 'paid';
  }

  if (paid.lessThanOrEqualTo(0)) return bill.status;
  return 'partial';
};

interface ContractContext {
  contract: ContractAttributes;
  room: RoomAttributes;
  deposits: DepositAttributes[];
}

/**
 * Khóa theo thứ tự cố định rooms -> deposits -> contracts để tránh deadlock.
 */
const loadContractContext = async (
  contractId: number,
  transaction: Transaction,
): Promise<ContractContext> => {
  const info = (await Contract.findByPk(contractId, {
    attributes: ['id', 'roomId'],
    transaction,
  })) as unknown as { id: number; roomId: number } | null;

  if (info === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  const room = (await Room.findByPk(info.roomId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as unknown as RoomAttributes | null;

  if (room === null) {
    throw appError('ROOM_NOT_FOUND');
  }

  const deposits = (await Deposit.findAll({
    where: { contractId },
    order: [['id', 'ASC']],
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as unknown as DepositAttributes[];

  const contract = (await Contract.findByPk(contractId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as unknown as ContractAttributes | null;

  if (contract === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  return { contract, room, deposits };
};

const loadFinalBill = async (
  contractId: number,
  billId: number,
  transaction: Transaction,
  lock = false,
): Promise<BillAttributes> => {
  const bill = (await Bill.findByPk(billId, {
    ...(lock ? { lock: transaction.LOCK.UPDATE } : {}),
    transaction,
  })) as unknown as BillAttributes | null;

  if (bill === null) {
    throw appError('BILL_NOT_FOUND');
  }

  if (bill.contractId !== contractId) {
    throw appError('INVALID_REFERENCE');
  }

  return bill;
};

const loadContractBills = async (
  contractId: number,
  transaction: Transaction,
  lock = false,
): Promise<BillAttributes[]> =>
  (await Bill.findAll({
    where: { contractId },
    order: [
      ['dueDate', 'ASC'],
      ['id', 'ASC'],
    ],
    ...(lock ? { lock: transaction.LOCK.UPDATE } : {}),
    transaction,
  })) as unknown as BillAttributes[];

const sumSuccessRefundForContract = async (
  contractId: number,
  transaction: Transaction,
): Promise<Decimal> => {
  const deposits = (await Deposit.findAll({
    where: { contractId },
    attributes: ['id'],
    transaction,
  })) as unknown as Array<{ id: number }>;

  if (deposits.length === 0) {
    return zero();
  }

  const total = (await DepositRefundTransfer.sum('amount', {
    where: {
      depositId: { [Op.in]: deposits.map((deposit) => deposit.id) },
      status: 'success',
    },
    transaction,
  })) as unknown as string | number | null;

  return toMoney(total ?? 0);
};

const getSettlementById = async (settlementId: number) => {
  const settlement = (await ContractSettlement.findByPk(settlementId)) as unknown as
    | ContractSettlementAttributes
    | null;

  if (settlement === null) {
    throw appError('SETTLEMENT_NOT_FOUND');
  }

  return mapSettlement(settlement);
};

const formatAdminSettlement = (
  row: settlementRepository.SettlementAdminRow,
) => ({
  ...row,
  depositHeld: formatMoney(row.depositHeld),
  damageDeduction: formatMoney(row.damageDeduction),
  unpaidDeduction: formatMoney(row.unpaidDeduction),
  otherDeduction: formatMoney(row.otherDeduction),
  refundAmount: formatMoney(row.refundAmount),
  amountDue: formatMoney(row.amountDue),
});

export const listAdminSettlements = async (query: {
  status?: ContractSettlementAttributes['status'];
  houseId?: number;
  page: number;
  limit: number;
}) => {
  const { rows, total } = await settlementRepository.listSettlementsForAdmin({
    status: query.status,
    houseId: query.houseId,
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });

  return {
    items: rows.map(formatAdminSettlement),
    page: query.page,
    limit: query.limit,
    total,
  };
};

export const getAdminSettlementDetail = async (settlementId: number) => {
  const row = await settlementRepository.findSettlementAdminRow(settlementId);

  if (row === null) {
    throw appError('SETTLEMENT_NOT_FOUND');
  }

  return formatAdminSettlement(row);
};

export const getContractSettlement = async (contractId: number) => {
  const settlement = (await ContractSettlement.findOne({
    where: { contractId },
  })) as unknown as ContractSettlementAttributes | null;

  return settlement === null ? null : mapSettlement(settlement);
};

export const createSettlement = async (
  actorId: number,
  contractId: number,
  input: CreateSettlementInput,
  context: RequestContext,
) => {
  const settlementId = await withTransactionRetry(async (transaction) => {
    const { contract, deposits } = await loadContractContext(contractId, transaction);

    if (
      !SETTLEABLE_CONTRACT_STATUSES.includes(
        contract.status as (typeof SETTLEABLE_CONTRACT_STATUSES)[number],
      )
    ) {
      throw appError('CONTRACT_INVALID_STATE');
    }

    const existing = (await ContractSettlement.findOne({
      where: { contractId },
      transaction,
    })) as unknown as ContractSettlementAttributes | null;

    if (existing !== null) {
      throw appError('SETTLEMENT_EXISTS');
    }

    const depositHeld = sumDepositHeld(deposits);

    let finalBillId: number | null = null;

    if (input.finalBillId !== undefined && input.finalBillId !== null) {
      const bill = await loadFinalBill(contractId, input.finalBillId, transaction);
      finalBillId = bill.id;
    }

    const bills = await loadContractBills(contractId, transaction);
    const unpaidDeduction = sumBillOutstanding(bills, finalBillId);

    const damageDeduction = toMoney(input.damageDeduction ?? 0);
    const otherDeduction = toMoney(input.otherDeduction ?? 0);
    const { refundAmount, amountDue } = deriveAmounts(
      depositHeld,
      damageDeduction,
      unpaidDeduction,
      otherDeduction,
    );

    if (refundAmount.greaterThan(depositHeld)) {
      throw appError('SETTLEMENT_UNBALANCED');
    }

    let settlement: ContractSettlementAttributes;

    try {
      settlement = (await ContractSettlement.create(
        {
          contractId,
          finalBillId,
          depositHeld: depositHeld.toFixed(2),
          damageDeduction: damageDeduction.toFixed(2),
          unpaidDeduction: unpaidDeduction.toFixed(2),
          otherDeduction: otherDeduction.toFixed(2),
          refundAmount: refundAmount.toFixed(2),
          amountDue: amountDue.toFixed(2),
          debtDueDate: input.debtDueDate ?? null,
          status: 'draft',
          note: input.note ?? null,
        },
        { transaction },
      )) as unknown as ContractSettlementAttributes;
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        throw appError('SETTLEMENT_EXISTS');
      }
      throw error;
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'settlement.create',
        entityType: 'contract_settlement',
        entityId: settlement.id,
        description: `Lập bản quyết toán cho hợp đồng ${contract.contractCode}.`,
        newData: {
          depositHeld: depositHeld.toFixed(2),
          unpaidDeduction: unpaidDeduction.toFixed(2),
          refundAmount: refundAmount.toFixed(2),
          amountDue: amountDue.toFixed(2),
        },
        context,
      },
      { transaction },
    );

    return settlement.id;
  });

  return getSettlementById(settlementId);
};

export const updateSettlement = async (
  actorId: number,
  settlementId: number,
  input: UpdateSettlementInput,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const settlement = (await ContractSettlement.findByPk(settlementId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as ContractSettlementAttributes | null;

    if (settlement === null) {
      throw appError('SETTLEMENT_NOT_FOUND');
    }

    if (settlement.status !== 'draft') {
      throw appError('SETTLEMENT_INVALID_STATE');
    }

    const { deposits } = await loadContractContext(settlement.contractId, transaction);

    const depositHeld = sumDepositHeld(deposits);

    const finalBillId =
      input.finalBillId !== undefined ? input.finalBillId : settlement.finalBillId;

    if (finalBillId !== null) {
      await loadFinalBill(settlement.contractId, finalBillId, transaction);
    }

    const bills = await loadContractBills(settlement.contractId, transaction);
    const unpaidDeduction = sumBillOutstanding(bills, finalBillId);

    const damageDeduction = toMoney(
      input.damageDeduction ?? settlement.damageDeduction,
    );
    const otherDeduction = toMoney(
      input.otherDeduction ?? settlement.otherDeduction,
    );
    const { refundAmount, amountDue } = deriveAmounts(
      depositHeld,
      damageDeduction,
      unpaidDeduction,
      otherDeduction,
    );

    if (refundAmount.greaterThan(depositHeld)) {
      throw appError('SETTLEMENT_UNBALANCED');
    }

    await ContractSettlement.update(
      {
        finalBillId,
        depositHeld: depositHeld.toFixed(2),
        damageDeduction: damageDeduction.toFixed(2),
        unpaidDeduction: unpaidDeduction.toFixed(2),
        otherDeduction: otherDeduction.toFixed(2),
        refundAmount: refundAmount.toFixed(2),
        amountDue: amountDue.toFixed(2),
        debtDueDate:
          input.debtDueDate !== undefined
            ? input.debtDueDate
            : settlement.debtDueDate,
        note: input.note !== undefined ? input.note : settlement.note,
      },
      { where: { id: settlementId }, transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'settlement.update',
        entityType: 'contract_settlement',
        entityId: settlement.id,
        description: 'Cập nhật bản quyết toán.',
        oldData: {
          finalBillId: settlement.finalBillId,
          refundAmount: settlement.refundAmount,
          amountDue: settlement.amountDue,
        },
        newData: {
          finalBillId,
          refundAmount: refundAmount.toFixed(2),
          amountDue: amountDue.toFixed(2),
        },
        context,
      },
      { transaction },
    );
  });

  return getSettlementById(settlementId);
};

export const confirmSettlement = async (
  actorId: number,
  settlementId: number,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const settlement = (await ContractSettlement.findByPk(settlementId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as ContractSettlementAttributes | null;

    if (settlement === null) {
      throw appError('SETTLEMENT_NOT_FOUND');
    }

    if (settlement.status !== 'draft') {
      throw appError('SETTLEMENT_INVALID_STATE');
    }

    const successRefund = await sumSuccessRefundForContract(
      settlement.contractId,
      transaction,
    );

    if (toMoney(settlement.refundAmount).lessThan(successRefund)) {
      throw appError('SETTLEMENT_UNBALANCED');
    }

    const [updated] = await ContractSettlement.update(
      { status: 'confirmed' },
      { where: { id: settlementId, status: 'draft' }, transaction },
    );

    if (updated !== 1) {
      throw appError('SETTLEMENT_INVALID_STATE');
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'settlement.confirm',
        entityType: 'contract_settlement',
        entityId: settlementId,
        description: 'Xác nhận bản quyết toán.',
        oldData: { status: 'draft' },
        newData: { status: 'confirmed' },
        context,
      },
      { transaction },
    );
  });

  return getSettlementById(settlementId);
};

export const completeSettlement = async (
  actorId: number,
  settlementId: number,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const settlement = (await ContractSettlement.findByPk(settlementId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as ContractSettlementAttributes | null;

    if (settlement === null) {
      throw appError('SETTLEMENT_NOT_FOUND');
    }

    if (settlement.status === 'completed') {
      return;
    }

    if (settlement.status !== 'confirmed') {
      throw appError('SETTLEMENT_INVALID_STATE');
    }

    const { contract, room, deposits } = await loadContractContext(
      settlement.contractId,
      transaction,
    );

    if (
      !COMPLETABLE_CONTRACT_STATUSES.includes(
        contract.status as (typeof COMPLETABLE_CONTRACT_STATUSES)[number],
      )
    ) {
      throw appError('CONTRACT_INVALID_STATE');
    }

    const moveOutHandover = (await HandoverRecord.findOne({
      where: { contractId: contract.id, type: 'move_out' },
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as {
      tenantSignedAt: Date | null;
      landlordSignedAt: Date | null;
    } | null;

    if (
      moveOutHandover === null ||
      moveOutHandover.tenantSignedAt === null ||
      moveOutHandover.landlordSignedAt === null
    ) {
      throw appError('SETTLEMENT_NOT_READY', {
        message:
          'Cần hoàn tất biên bản bàn giao trả phòng có đủ chữ ký của người thuê và chủ trọ trước khi hoàn tất quyết toán.',
      });
    }

    if (settlement.finalBillId === null) {
      throw appError('SETTLEMENT_NOT_READY');
    }

    const bills = await loadContractBills(contract.id, transaction, true);
    const finalBill =
      bills.find((bill) => bill.id === settlement.finalBillId) ?? null;

    if (finalBill === null) {
      throw appError('SETTLEMENT_NOT_READY');
    }

    if (
      !ISSUED_BILL_STATUSES.includes(
        finalBill.status as (typeof ISSUED_BILL_STATUSES)[number],
      )
    ) {
      throw appError('SETTLEMENT_NOT_READY');
    }

    const countedDeposits = deposits.filter(isCountedDeposit);
    const depositHeld = sumDepositHeld(countedDeposits);

    if (!moneyEquals(depositHeld, settlement.depositHeld)) {
      throw appError('SETTLEMENT_UNBALANCED');
    }

    const unpaidBills = outstandingBillsOf(bills, settlement.finalBillId);
    const totalOutstanding = unpaidBills.reduce<Decimal>(
      (total, bill) => total.plus(billOutstanding(bill)),
      zero(),
    );

    if (!moneyEquals(totalOutstanding, settlement.unpaidDeduction)) {
      throw appError('SETTLEMENT_UNBALANCED');
    }

    const transfers = (countedDeposits.length === 0
      ? []
      : await DepositRefundTransfer.findAll({
          where: {
            depositId: { [Op.in]: countedDeposits.map((deposit) => deposit.id) },
          },
          transaction,
          lock: transaction.LOCK.UPDATE,
        })) as unknown as Array<{ depositId: number; amount: string; status: string }>;

    if (transfers.some((transfer) => transfer.status === 'pending')) {
      throw appError('SETTLEMENT_NOT_READY');
    }

    const successRefund = transfers
      .filter((transfer) => transfer.status === 'success')
      .reduce<Decimal>((total, transfer) => total.plus(toMoney(transfer.amount)), zero());

    if (!moneyEquals(successRefund, settlement.refundAmount)) {
      throw appError('SETTLEMENT_NOT_READY');
    }

    const [claimed] = await ContractSettlement.update(
      { status: 'completed', settledBy: actorId, settledAt: new Date() },
      { where: { id: settlementId, status: 'confirmed' }, transaction },
    );

    if (claimed !== 1) {
      return;
    }

    const paidAt = new Date();

    const approvedRequest = (await MoveOutRequest.findOne({
      where: { contractId: contract.id, status: 'approved' },
      order: [
        ['handledAt', 'DESC'],
        ['id', 'DESC'],
      ],
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as { expectedMoveOutDate: string | null } | null;

    const today = todayDateOnly();
    const requestedMoveOutDate = approvedRequest?.expectedMoveOutDate ?? null;
    const moveOutDate =
      requestedMoveOutDate !== null && requestedMoveOutDate <= today
        ? requestedMoveOutDate
        : today;

    const offsetAmount = minMoney(
      toMoney(settlement.unpaidDeduction),
      toMoney(settlement.depositHeld),
    );

    if (offsetAmount.greaterThan(0)) {
      let remainingOffset = offsetAmount;
      const allocations: Array<{ bill: BillAttributes; amount: Decimal }> = [];

      for (const item of unpaidBills) {
        if (!remainingOffset.greaterThan(0)) {
          break;
        }

        const applied = minMoney(billOutstanding(item), remainingOffset);

        if (!applied.greaterThan(0)) {
          continue;
        }

        allocations.push({ bill: item, amount: applied });
        remainingOffset = remainingOffset.minus(applied);
      }

      if (remainingOffset.greaterThan(0) || allocations.length === 0) {
        throw appError('SETTLEMENT_UNBALANCED');
      }

      const payment = (await Payment.create(
        {
          paymentCode: generateBusinessCode('PAY'),
          billId: null,
          depositId: null,
          payerId: contract.tenantId,
          landlordId: contract.landlordId,
          amount: offsetAmount.toFixed(2),
          method: 'deposit_offset',
          status: 'success',
          idempotencyKey: `settlement:${settlementId}`,
          confirmedBy: actorId,
          confirmedAt: paidAt,
          paidAt,
          transferContent: `Bù trừ cọc khi quyết toán hợp đồng ${contract.contractCode}`,
        },
        { transaction },
      )) as unknown as { id: number };

      for (const allocation of allocations) {
        await PaymentAllocation.create(
          {
            paymentId: payment.id,
            billId: allocation.bill.id,
            amount: allocation.amount.toFixed(2),
          },
          { transaction },
        );

        const paid = toMoney(allocation.bill.paidAmount).plus(allocation.amount);
        const nextStatus = nextBillStatus(allocation.bill, paid);

        await Bill.update(
          {
            paidAmount: paid.toFixed(2),
            status: nextStatus,
            paidAt:
              nextStatus === 'paid'
                ? (allocation.bill.paidAt ?? paidAt)
                : allocation.bill.paidAt,
          },
          { where: { id: allocation.bill.id }, transaction },
        );
      }
    }

    let debtBillId: number | null = null;

    if (toMoney(settlement.amountDue).greaterThan(0)) {
      const debtDueDate =
        settlement.debtDueDate ?? addDaysDateOnly(today, 7);

      debtBillId = await createAdhocBill(
        actorId,
        contract.id,
        {
          items: [
            {
              itemType: 'other',
              description: `Công nợ còn lại khi quyết toán hợp đồng ${contract.contractCode}`,
              quantity: '1',
              unitPrice: formatMoney(toMoney(settlement.amountDue)),
            },
          ],
          periodStart: moveOutDate,
          periodEnd: moveOutDate,
          month: Number(today.slice(5, 7)),
          year: Number(today.slice(0, 4)),
          dueDate: debtDueDate,
          note: `Hóa đơn công nợ tự động khi quyết toán hợp đồng ${contract.contractCode} (quyết toán #${settlementId}).`,
          issue: true,
        },
        context,
        transaction,
      );
    }

    for (const deposit of countedDeposits) {
      const depositSuccess = transfers
        .filter(
          (transfer) =>
            transfer.depositId === deposit.id && transfer.status === 'success',
        )
        .reduce<Decimal>(
          (total, transfer) => total.plus(toMoney(transfer.amount)),
          zero(),
        );

      const forfeited = toMoney(deposit.amount).minus(depositSuccess);

      if (forfeited.lessThan(0)) {
        throw appError('SETTLEMENT_UNBALANCED');
      }

      await Deposit.update(
        {
          refundAmount: depositSuccess.toFixed(2),
          forfeitedAmount: forfeited.toFixed(2),
          refundedAt: new Date(),
          refundedBy: actorId,
          status: forfeited.greaterThan(0) ? 'forfeited' : 'refunded',
        },
        { where: { id: deposit.id }, transaction },
      );
      await markDepositPaymentsRefunded(deposit.id, transaction);
    }

    await MoveOutRequest.update(
      { status: 'completed' },
      { where: { contractId: contract.id, status: 'approved' }, transaction },
    );

    await MoveOutRequest.update(
      { status: 'canceled' },
      { where: { contractId: contract.id, status: 'pending' }, transaction },
    );

    const occupants = (await ContractOccupant.findAll({
      where: { contractId: contract.id, moveOutDate: null },
      attributes: ['id', 'moveInDate'],
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as Array<{ id: number; moveInDate: string | null }>;

    for (const occupant of occupants) {
      if (occupant.moveInDate !== null && occupant.moveInDate > moveOutDate) {
        continue;
      }

      await ContractOccupant.update(
        { moveOutDate },
        { where: { id: occupant.id }, transaction },
      );
    }

    const [liquidated] = await Contract.update(
      { status: 'liquidated' },
      {
        where: {
          id: contract.id,
          status: { [Op.in]: [...COMPLETABLE_CONTRACT_STATUSES] },
        },
        transaction,
      },
    );

    if (liquidated !== 1) {
      throw appError('CONTRACT_INVALID_STATE');
    }

    const heldDeposits = (await Deposit.count({
      where: { roomId: room.id, status: 'held' },
      transaction,
    })) as unknown as number;

    const nextRoomStatus =
      room.status === 'maintenance'
        ? 'maintenance'
        : heldDeposits > 0
          ? 'reserved'
          : 'available';

    await Room.update(
      {
        currentPeople: 0,
        status: nextRoomStatus,
        version: room.version + 1,
      },
      { where: { id: room.id }, transaction },
    );

    const houseId = room.houseId;

    await notify(
      contract.tenantId,
      'contract',
      'Quyết toán trả phòng hoàn tất',
      `Hợp đồng ${contract.contractCode} đã được quyết toán. Hoàn cọc: ${formatVnd(settlement.refundAmount)}, còn phải trả: ${formatVnd(settlement.amountDue)}.`,
      'contract_settlement',
      settlementId,
      ['in_app'],
      { transaction },
    );

    await notifyHouseMembers(
      {
        houseId,
        type: 'contract',
        title: 'Quyết toán trả phòng hoàn tất',
        message: `Hợp đồng ${contract.contractCode} đã được quyết toán và phòng đã được giải phóng.`,
        relatedType: 'contract_settlement',
        relatedId: settlementId,
      },
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'settlement.complete',
        entityType: 'contract_settlement',
        entityId: settlementId,
        description: `Hoàn tất quyết toán hợp đồng ${contract.contractCode}.`,
        oldData: { status: 'confirmed' },
        newData: {
          status: 'completed',
          refundAmount: formatMoney(settlement.refundAmount),
          amountDue: formatMoney(settlement.amountDue),
          contractStatus: 'liquidated',
          roomStatus: nextRoomStatus,
          debtBillId,
          moveOutDate,
        },
        context,
      },
      { transaction },
    );
  });

  return getSettlementById(settlementId);
};

