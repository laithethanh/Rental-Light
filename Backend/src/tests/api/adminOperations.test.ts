import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { hashPassword } from '../../services/password.service';
import { clearAccessCache } from '../../services/rbac.service';
import { resetDatabase } from '../helpers/database';
import {
  createBill,
  createContract,
  createContractSettlement,
  createDeposit,
  createHouse,
  createMaintenanceRequest,
  createPayment,
  createRoleAssignment,
  createRoom,
  createUser,
  findRoleId,
  toE164Phone,
} from '../helpers/factories';
import { bearer, loginAs } from '../helpers/http';

const PASSWORD = 'correct-horse-battery';
let passwordHash: string;

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  await resetDatabase(sequelize);
  await clearAccessCache();
});

afterAll(async () => {
  await sequelize.close();
});

describe('admin operations read endpoints', () => {
  it('returns lists and details across operational resources', async () => {
    const phone = '0914100001';
    const adminId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
    });
    await createRoleAssignment(sequelize, {
      userId: adminId,
      roleId: await findRoleId(sequelize, 'admin'),
      scopeType: 'platform',
    });

    const landlordId = await createUser(sequelize, { fullName: 'Landlord One' });
    const tenantId = await createUser(sequelize, { fullName: 'Tenant One' });
    const houseId = await createHouse(sequelize, landlordId);
    const roomId = await createRoom(sequelize, houseId, { roomNumber: 'P101' });
    const contractId = await createContract(sequelize, { roomId, landlordId, tenantId });
    const billId = await createBill(sequelize, { contractId, landlordId });
    const paymentId = await createPayment(
      sequelize,
      { payerId: tenantId, landlordId },
      { billId, amount: '3000000.00', status: 'success' },
    );
    const depositId = await createDeposit(sequelize, { userId: tenantId, roomId }, { status: 'held' });
    const settlementId = await createContractSettlement(sequelize, contractId);
    const maintenanceId = await createMaintenanceRequest(sequelize, {
      roomId,
      tenantId,
      contractId,
    });

    const { agent, accessToken } = await loginAs(phone, PASSWORD);
    const get = (url: string) =>
      agent.get(url).set('Authorization', bearer(accessToken));

    const payments = await get('/api/admin/payments');
    expect(payments.status).toBe(200);
    expect(payments.body.data[0].landlord).toMatchObject({
      id: landlordId,
      fullName: 'Landlord One',
    });

    const payment = await get(`/api/admin/payments/${paymentId}`);
    expect(payment.status).toBe(200);
    expect(payment.body.data.payment).toMatchObject({
      id: paymentId,
      payer: { id: tenantId, fullName: 'Tenant One' },
      landlord: { id: landlordId, fullName: 'Landlord One' },
      room: { roomNumber: 'P101' },
    });

    const contracts = await get('/api/admin/contracts');
    expect(contracts.status).toBe(200);
    expect(contracts.body.data[0]).toMatchObject({ id: contractId });
    const contract = await get(`/api/admin/contracts/${contractId}`);
    expect(contract.status).toBe(200);
    expect(contract.body.data.contract).toMatchObject({ id: contractId });

    const deposits = await get('/api/admin/deposits');
    expect(deposits.status).toBe(200);
    expect(deposits.body.data[0]).toMatchObject({ id: depositId });
    const deposit = await get(`/api/admin/deposits/${depositId}`);
    expect(deposit.status).toBe(200);
    expect(deposit.body.data.deposit).toMatchObject({ id: depositId });

    const settlements = await get('/api/admin/settlements');
    expect(settlements.status).toBe(200);
    expect(settlements.body.data[0]).toMatchObject({ id: settlementId, contractId });
    const settlement = await get(`/api/admin/settlements/${settlementId}`);
    expect(settlement.status).toBe(200);
    expect(settlement.body.data.settlement).toMatchObject({ id: settlementId, houseId });

    const maintenance = await get('/api/admin/maintenance-requests');
    expect(maintenance.status).toBe(200);
    expect(maintenance.body.data[0]).toMatchObject({ id: maintenanceId });
    const maintenanceDetail = await get(`/api/admin/maintenance-requests/${maintenanceId}`);
    expect(maintenanceDetail.status).toBe(200);
    expect(maintenanceDetail.body.data.maintenanceRequest).toMatchObject({ id: maintenanceId });

    const bills = await get('/api/admin/bills');
    expect(bills.status).toBe(200);
    expect(bills.body.data[0]).toMatchObject({ id: billId });
    const bill = await get(`/api/admin/bills/${billId}`);
    expect(bill.status).toBe(200);
    expect(bill.body.data).toMatchObject({ bill: { id: billId } });
  });
});
