import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { Bill, Contract, ElectricWaterUsage } from '../../models';
import { markOverdueBills, sendBillReminders } from '../../services/billingJobs.service';
import {
  cancelBill,
  createAdhocBill,
  generateMonthlyBills,
  getBill,
  updateBill,
} from '../../services/bill.service';
import { upsertRoomReadings } from '../../services/meterReading.service';
import type { RequestContext } from '../../services/session.service';
import { resetDatabase } from '../helpers/database';
import {
  createBill,
  createContract,
  createHouse,
  createRoom,
  createRoomService,
  createService,
  createUsage,
  createUser,
  insertRow,
  nextSequence,
} from '../helpers/factories';

const context: RequestContext = { ipAddress: '127.0.0.1', userAgent: 'vitest' };

const createUserWithPhone = async (fullName: string): Promise<number> => {
  const n = nextSequence();

  return createUser(sequelize, {
    fullName,
    phone: `+849${String(n).padStart(8, '0').slice(-8)}`,
  });
};

interface SetupOptions {
  startDate?: string;
  endDate?: string | null;
  monthlyRent?: string;
  paymentCycle?: number;
  paymentDueDay?: number;
}

const setup = async (options: SetupOptions = {}) => {
  const landlord = await createUserWithPhone('Landlord');
  const tenant = await createUserWithPhone('Tenant');
  const house = await createHouse(sequelize, landlord, {
    listingStatus: 'published',
  });
  const room = await createRoom(sequelize, house, {
    priceRoom: options.monthlyRent ?? '3000000.00',
    status: 'full',
  });
  const contract = await createContract(
    sequelize,
    { roomId: room, landlordId: landlord, tenantId: tenant },
    {
      startDate: options.startDate ?? '2026-01-01',
      endDate: options.endDate === undefined ? '2026-12-31' : options.endDate,
      monthlyRent: options.monthlyRent ?? '3000000.00',
      paymentCycle: options.paymentCycle ?? 1,
      paymentDueDay: options.paymentDueDay ?? 5,
    },
  );

  return { landlord, tenant, house, room, contract };
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('billing.service', () => {
  it('generates an exact full-month bill with meter usage and skips reruns', async () => {
    const { landlord, house, room, contract } = await setup();
    const service = await createService(sequelize, house, {
      name: 'Điện',
      calcType: 'meter',
      price: '3500.00',
    });
    await createRoomService(sequelize, { roomId: room, serviceId: service, houseId: house });
    await createUsage(sequelize, { roomId: room, serviceId: service }, {
      month: 1,
      year: 2026,
      oldValue: '100.00',
      newValue: '150.00',
      usageValue: '50.00',
    });

    const result = await generateMonthlyBills(
      landlord,
      house,
      { month: 1, year: 2026 },
      context,
    );

    expect(result.created).toHaveLength(1);
    expect(result.skipped).toHaveLength(0);
    expect(result.created[0]).toMatchObject({
      contractId: contract,
      dueDate: '2026-02-05',
      roomAmount: '3000000.00',
      serviceAmount: '175000.00',
      totalAmount: '3175000.00',
    });

    const detail = await getBill(result.created[0].billId as number);
    expect(detail.bill.totalAmount).toBe('3175000.00');
    expect(detail.usage).toHaveLength(1);
    expect(detail.usage[0].usageValue).toBe('50.00');

    const rerun = await generateMonthlyBills(
      landlord,
      house,
      { month: 1, year: 2026 },
      context,
    );
    expect(rerun.created).toHaveLength(0);
    expect(rerun.skipped.map((item) => item.reason)).toEqual(['exists']);
  });

  it('generates a bill only at the end of a multi-month payment cycle', async () => {
    const { landlord, house, contract } = await setup({
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      paymentCycle: 3,
    });

    const firstMonth = await generateMonthlyBills(
      landlord,
      house,
      { month: 1, year: 2026 },
      context,
    );
    expect(firstMonth.created).toHaveLength(0);
    expect(firstMonth.skipped).toEqual([
      expect.objectContaining({ contractId: contract, reason: 'not_cycle_end' }),
    ]);

    const cycleEnd = await generateMonthlyBills(
      landlord,
      house,
      { month: 3, year: 2026 },
      context,
    );
    expect(cycleEnd.created).toHaveLength(1);
    expect(cycleEnd.created[0]).toMatchObject({
      contractId: contract,
      periodStart: '2026-01-01',
      periodEnd: '2026-03-31',
      dueDate: '2026-04-05',
      roomAmount: '9000000.00',
      totalAmount: '9000000.00',
    });

    const nextCycleStart = await generateMonthlyBills(
      landlord,
      house,
      { month: 4, year: 2026 },
      context,
    );
    expect(nextCycleStart.created).toHaveLength(0);
    expect(nextCycleStart.skipped.map((item) => item.reason)).toEqual([
      'not_cycle_end',
    ]);

    const nextCycleEnd = await generateMonthlyBills(
      landlord,
      house,
      { month: 6, year: 2026 },
      context,
    );
    expect(nextCycleEnd.created).toHaveLength(1);
    expect(nextCycleEnd.created[0]).toMatchObject({
      contractId: contract,
      periodStart: '2026-04-01',
      periodEnd: '2026-06-30',
      roomAmount: '9000000.00',
      totalAmount: '9000000.00',
    });
  });

  it('prorates the final partial cycle of a multi-month contract', async () => {
    const { landlord, house, contract } = await setup({
      startDate: '2026-01-01',
      endDate: '2026-05-20',
      paymentCycle: 3,
    });

    const result = await generateMonthlyBills(
      landlord,
      house,
      { month: 5, year: 2026 },
      context,
    );

    expect(result.created).toHaveLength(1);
    expect(result.created[0]).toMatchObject({
      contractId: contract,
      periodStart: '2026-04-01',
      periodEnd: '2026-05-20',
      roomAmount: '4935483.87',
      totalAmount: '4935483.87',
    });
  });

  it('rejects generating bills for a future period', async () => {
    const { landlord, house, contract } = await setup();
    const futureYear = new Date().getFullYear() + 1;

    await expect(
      generateMonthlyBills(landlord, house, { month: 1, year: futureYear }, context),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    await expect(
      createAdhocBill(
        landlord,
        contract,
        {
          month: 1,
          year: futureYear,
          periodStart: `${futureYear}-01-01`,
          periodEnd: `${futureYear}-01-31`,
          issue: false,
          items: [],
        },
        context,
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('prorates a mid-month start and mid-month rent change', async () => {
    const { landlord, house, contract } = await setup({
      startDate: '2026-01-16',
      monthlyRent: '3000000.00',
    });
    await insertRow(sequelize, 'contract_rent_changes', {
      contractId: contract,
      newRent: '3100000.00',
      effectiveFrom: '2026-01-21',
      reason: 'Tăng giá',
    });

    const result = await generateMonthlyBills(
      landlord,
      house,
      { month: 1, year: 2026 },
      context,
    );

    expect(result.created).toHaveLength(1);
    expect(result.created[0].periodStart).toBe('2026-01-16');
    expect(result.created[0].periodEnd).toBe('2026-01-31');
    expect(result.created[0].roomAmount).toBe('1583870.97');
    expect(result.created[0].totalAmount).toBe('1583870.97');

    const detail = await getBill(result.created[0].billId as number);
    expect(detail.details).toHaveLength(2);
  });

  it('uses the reset value as usage when the meter is reset', async () => {
    const { landlord, house, room, contract } = await setup();
    const service = await createService(sequelize, house, {
      name: 'Nước',
      calcType: 'meter',
      price: '3500.00',
    });
    await createRoomService(sequelize, { roomId: room, serviceId: service, houseId: house });

    await upsertRoomReadings(landlord, room, {
      month: 1,
      year: 2026,
      readings: [
        {
          serviceId: service,
          oldValue: '999.00',
          newValue: '20.00',
          isMeterReset: true,
        },
      ],
    });

    const result = await generateMonthlyBills(
      landlord,
      house,
      { month: 1, year: 2026 },
      context,
    );

    expect(result.created).toHaveLength(1);
    expect(result.created[0].serviceAmount).toBe('70000.00');
    expect(result.created[0].totalAmount).toBe('3070000.00');
    expect(result.created[0].contractId).toBe(contract);
  });

  it('assigns increasing sequence numbers for same-day adhoc bills and rejects duplicates', async () => {
    const { landlord, contract } = await setup();

    const first = await createAdhocBill(
      landlord,
      contract,
      {
        items: [{ itemType: 'other', description: 'Phí khác', unitPrice: '10000.00' }],
        issue: false,
      },
      context,
    );
    const second = await createAdhocBill(
      landlord,
      contract,
      {
        items: [{ itemType: 'other', description: 'Phí khác 2', unitPrice: '20000.00' }],
        issue: false,
      },
      context,
    );

    const firstBill = await getBill(first);
    const secondBill = await getBill(second);

    expect(firstBill.bill.sequenceNumber).toBe(1);
    expect(secondBill.bill.sequenceNumber).toBe(2);
    expect(secondBill.bill.periodStart).toBe(firstBill.bill.periodStart);

    await expect(
      insertRow(sequelize, 'bills', {
        billCode: `BILL-DUP-${nextSequence()}`,
        contractId: contract,
        landlordId: landlord,
        billType: 'adhoc',
        month: firstBill.bill.month,
        year: firstBill.bill.year,
        periodStart: firstBill.bill.periodStart,
        periodEnd: firstBill.bill.periodStart,
        roomAmount: '0.00',
        serviceAmount: '0.00',
        otherAmount: '10000.00',
        discountAmount: '0.00',
        lateFee: '0.00',
        totalAmount: '10000.00',
        paidAmount: '0.00',
        status: 'draft',
        sequenceNumber: 1,
        dueDate: firstBill.bill.periodStart,
      }),
    ).rejects.toThrow();
  });

  it('rejects edits to non-draft bills and cancellation of a bill with payments', async () => {
    const { landlord, contract } = await setup();
    const issued = await createBill(
      sequelize,
      { contractId: contract, landlordId: landlord },
      { status: 'unpaid' },
    );
    const partial = await createBill(
      sequelize,
      { contractId: contract, landlordId: landlord },
      {
        status: 'partial',
        paidAmount: '100000.00',
        month: 2,
        periodStart: '2026-02-01',
        periodEnd: '2026-02-28',
        dueDate: '2026-02-28',
      },
    );

    await expect(
      updateBill(landlord, issued, { otherAmount: '1000.00' }, context),
    ).rejects.toMatchObject({ code: 'BILL_NOT_EDITABLE' });

    await expect(
      cancelBill(landlord, partial, 'Thử hủy', context),
    ).rejects.toMatchObject({ code: 'BILL_HAS_PAYMENTS' });
  });

  it('generates the final month bill for a finished contract', async () => {
    const { landlord, house, contract } = await setup({ endDate: '2026-01-31' });
    await Contract.update({ status: 'finished' }, { where: { id: contract } });

    const result = await generateMonthlyBills(
      landlord,
      house,
      { month: 1, year: 2026 },
      context,
    );

    expect(result.created).toHaveLength(1);
    expect(result.created[0]).toMatchObject({
      contractId: contract,
      periodStart: '2026-01-01',
      periodEnd: '2026-01-31',
    });
  });

  it('splits meter usage between two contracts when a tenant changes mid-month', async () => {
    const { landlord, house, room, contract: firstContract } = await setup();
    await Contract.update(
      { status: 'finished', endDate: '2026-01-15' },
      { where: { id: firstContract } },
    );

    const nextTenant = await createUserWithPhone('Next Tenant');
    const secondContract = await createContract(
      sequelize,
      { roomId: room, landlordId: landlord, tenantId: nextTenant },
      { startDate: '2026-01-16', endDate: '2026-12-31' },
    );

    const service = await createService(sequelize, house, {
      name: 'Điện',
      calcType: 'meter',
      price: '3500.00',
    });
    await createRoomService(sequelize, { roomId: room, serviceId: service, houseId: house });

    await createUsage(sequelize, { roomId: room, serviceId: service }, {
      readingType: 'monthly',
      oldValue: '100.00',
      newValue: '200.00',
      usageValue: '100.00',
    });
    await createUsage(sequelize, { roomId: room, serviceId: service }, {
      readingType: 'move_out',
      oldValue: '100.00',
      newValue: '150.00',
      usageValue: '50.00',
    });
    await createUsage(sequelize, { roomId: room, serviceId: service }, {
      readingType: 'move_in',
      oldValue: '150.00',
      newValue: '150.00',
      usageValue: '0.00',
    });

    const result = await generateMonthlyBills(
      landlord,
      house,
      { month: 1, year: 2026 },
      context,
    );

    expect(result.created).toHaveLength(2);

    const first = result.created.find((bill) => bill.contractId === firstContract);
    const second = result.created.find((bill) => bill.contractId === secondContract);

    expect(first).toMatchObject({
      periodStart: '2026-01-01',
      periodEnd: '2026-01-15',
      serviceAmount: '175000.00',
      roomAmount: '1451612.90',
    });
    expect(second).toMatchObject({
      periodStart: '2026-01-16',
      periodEnd: '2026-01-31',
      serviceAmount: '175000.00',
      roomAmount: '1548387.10',
    });

    const firstDetail = await getBill(first!.billId as number);
    const secondDetail = await getBill(second!.billId as number);

    expect(firstDetail.usage).toHaveLength(1);
    expect(firstDetail.usage[0].readingType).toBe('move_out');
    expect(secondDetail.usage).toHaveLength(2);
    expect(secondDetail.usage.map((row) => row.readingType).sort()).toEqual([
      'monthly',
      'move_in',
    ]);
  });

  it('unlocks meter usage on cancel and regenerates with the next sequence number', async () => {
    const { landlord, house, room } = await setup();
    const service = await createService(sequelize, house, {
      name: 'Điện',
      calcType: 'meter',
      price: '3500.00',
    });
    await createRoomService(sequelize, { roomId: room, serviceId: service, houseId: house });
    const usageId = await createUsage(sequelize, { roomId: room, serviceId: service }, {
      month: 1,
      year: 2026,
      oldValue: '100.00',
      newValue: '150.00',
      usageValue: '50.00',
    });

    const first = await generateMonthlyBills(
      landlord,
      house,
      { month: 1, year: 2026 },
      context,
    );
    const firstBillId = first.created[0].billId as number;

    await cancelBill(landlord, firstBillId, 'Sai chỉ số', context);

    const unlocked = (await ElectricWaterUsage.findByPk(usageId)) as unknown as {
      billId: number | null;
    };
    expect(unlocked.billId).toBeNull();

    const regenerated = await generateMonthlyBills(
      landlord,
      house,
      { month: 1, year: 2026 },
      context,
    );

    expect(regenerated.created).toHaveLength(1);
    const secondBillId = regenerated.created[0].billId as number;
    const detail = await getBill(secondBillId);

    expect(detail.bill.sequenceNumber).toBe(2);
    expect(detail.usage).toHaveLength(1);
  });

  it('labels a bill due in two days as upcoming instead of overdue', async () => {
    const { landlord, tenant, contract } = await setup();
    const billId = await createBill(
      sequelize,
      { contractId: contract, landlordId: landlord },
      {
        status: 'unpaid',
        dueDate: '2026-03-12',
        month: 3,
        year: 2026,
        periodStart: '2026-03-01',
        periodEnd: '2026-03-31',
      },
    );

    const sent = await sendBillReminders(new Date('2026-03-10T00:00:00+07:00'));
    expect(sent).toBe(1);

    const [notification] = await sequelize.query<{ title: string }>(
      `SELECT title FROM notifications
        WHERE userId = :tenant AND relatedType = 'bill' AND relatedId = :billId
        ORDER BY id DESC LIMIT 1`,
      { replacements: { tenant, billId }, type: QueryTypes.SELECT },
    );

    expect(notification?.title).toBe('Hóa đơn sắp đến hạn');
  });

  it('marks a bill overdue and applies the late fee only once', async () => {
    const { landlord, contract } = await setup();
    const billId = await createBill(
      sequelize,
      { contractId: contract, landlordId: landlord },
      {
        status: 'unpaid',
        roomAmount: '3000000.00',
        totalAmount: '3000000.00',
        dueDate: '2026-01-05',
        month: 1,
        year: 2026,
        periodStart: '2026-01-01',
        periodEnd: '2026-01-31',
      },
    );
    await sequelize.query(
      "UPDATE app_settings SET lateFeePercent = '5.00', lateFeeGraceDays = 0 WHERE id = 1",
    );

    const jobTime = new Date('2026-02-01T00:00:00+07:00');
    expect(await markOverdueBills(jobTime)).toBe(1);

    const bill = (await Bill.findByPk(billId)) as unknown as {
      status: string;
      lateFee: string;
      totalAmount: string;
    };
    expect(bill.status).toBe('overdue');
    expect(bill.lateFee).toBe('150000.00');
    expect(bill.totalAmount).toBe('3150000.00');

    expect(await markOverdueBills(jobTime)).toBe(0);
    const unchanged = (await Bill.findByPk(billId)) as unknown as {
      lateFee: string;
      totalAmount: string;
    };
    expect(unchanged.lateFee).toBe('150000.00');
    expect(unchanged.totalAmount).toBe('3150000.00');
  });
});
