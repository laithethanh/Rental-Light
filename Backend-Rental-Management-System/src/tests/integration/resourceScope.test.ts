import type { Request } from 'express';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import {
  getHouseIdOf,
  getResourceScope,
  type ResourceType,
} from '../../services/resourceScope.service';
import { resetDatabase } from '../helpers/database';
import {
  createBill,
  createContract,
  createContractSettlement,
  createConversation,
  createDeposit,
  createHandoverRecord,
  createHouse,
  createMaintenanceRequest,
  createMoveOutRequest,
  createPayment,
  createPaymentAllocation,
  createRentalRequest,
  createReview,
  createRoom,
  createRoomService,
  createService,
  createUsage,
  createUser,
} from '../helpers/factories';

const newRequest = (): Request => ({}) as Request;

interface ScopeContext {
  landlord: number;
  otherLandlord: number;
  tenant: number;
  otherTenant: number;
  house: number;
  room: number;
  service: number;
  contract: number;
  bill: number;
}

const createScopeContext = async (): Promise<ScopeContext> => {
  const landlord = await createUser(sequelize);
  const otherLandlord = await createUser(sequelize);
  const tenant = await createUser(sequelize);
  const otherTenant = await createUser(sequelize);
  const house = await createHouse(sequelize, landlord);
  const room = await createRoom(sequelize, house);
  const service = await createService(sequelize, house);
  await createRoomService(sequelize, { roomId: room, serviceId: service, houseId: house });
  const contract = await createContract(sequelize, {
    roomId: room,
    landlordId: landlord,
    tenantId: tenant,
  });
  const bill = await createBill(sequelize, { contractId: contract, landlordId: landlord });

  return { landlord, otherLandlord, tenant, otherTenant, house, room, service, contract, bill };
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('getResourceScope', () => {
  it('resolves a house to its landlord and house id', async () => {
    const context = await createScopeContext();
    const scope = await getResourceScope(newRequest(), 'house', context.house);

    expect(scope).toEqual({
      houseId: context.house,
      ownerUserIds: [context.landlord],
      subjectUserIds: [],
    });
  });

  it('resolves a room through its house', async () => {
    const context = await createScopeContext();
    const scope = await getResourceScope(newRequest(), 'room', context.room);

    expect(scope?.houseId).toBe(context.house);
    expect(scope?.ownerUserIds).toEqual([context.landlord]);
  });

  it('resolves a service through its house', async () => {
    const context = await createScopeContext();
    const scope = await getResourceScope(newRequest(), 'service', context.service);

    expect(scope?.houseId).toBe(context.house);
  });

  it('resolves a contract with owner and tenant subjects', async () => {
    const context = await createScopeContext();
    const scope = await getResourceScope(newRequest(), 'contract', context.contract);

    expect(scope).toEqual({
      houseId: context.house,
      ownerUserIds: [context.landlord],
      subjectUserIds: [context.tenant],
    });
  });

  it('resolves a bill through its contract and keeps the bill landlord', async () => {
    const context = await createScopeContext();
    const scope = await getResourceScope(newRequest(), 'bill', context.bill);

    expect(scope?.houseId).toBe(context.house);
    expect(scope?.ownerUserIds).toContain(context.landlord);
    expect(scope?.subjectUserIds).toEqual([context.tenant]);
  });

  it('resolves a deposit with the depositor as subject', async () => {
    const context = await createScopeContext();
    const deposit = await createDeposit(sequelize, {
      userId: context.tenant,
      roomId: context.room,
    });

    const scope = await getResourceScope(newRequest(), 'deposit', deposit);

    expect(scope?.houseId).toBe(context.house);
    expect(scope?.subjectUserIds).toEqual([context.tenant]);
  });

  it('resolves a rental request with the requester as subject', async () => {
    const context = await createScopeContext();
    const rentalRequest = await createRentalRequest(sequelize, {
      userId: context.tenant,
      roomId: context.room,
    });

    const scope = await getResourceScope(newRequest(), 'rental_request', rentalRequest);

    expect(scope?.houseId).toBe(context.house);
    expect(scope?.subjectUserIds).toEqual([context.tenant]);
  });

  it('resolves a maintenance request with the tenant as subject', async () => {
    const context = await createScopeContext();
    const maintenance = await createMaintenanceRequest(sequelize, {
      roomId: context.room,
      tenantId: context.tenant,
    });

    const scope = await getResourceScope(newRequest(), 'maintenance_request', maintenance);

    expect(scope?.houseId).toBe(context.house);
    expect(scope?.subjectUserIds).toEqual([context.tenant]);
  });

  it('keeps unbilled electric water usage landlord-only', async () => {
    const context = await createScopeContext();
    const usage = await createUsage(sequelize, {
      roomId: context.room,
      serviceId: context.service,
    });

    const scope = await getResourceScope(newRequest(), 'electric_water_usage', usage);

    expect(scope).toEqual({
      houseId: context.house,
      ownerUserIds: [context.landlord],
      subjectUserIds: [],
    });
  });

  it('resolves billed electric water usage through its bill', async () => {
    const context = await createScopeContext();
    const usage = await createUsage(
      sequelize,
      {
        roomId: context.room,
        serviceId: context.service,
      },
      { billId: context.bill },
    );

    const scope = await getResourceScope(newRequest(), 'electric_water_usage', usage);

    expect(scope?.houseId).toBe(context.house);
    expect(scope?.ownerUserIds).toContain(context.landlord);
    expect(scope?.subjectUserIds).toEqual([context.tenant]);
  });

  it('resolves a contract settlement through the contract', async () => {
    const context = await createScopeContext();
    const settlement = await createContractSettlement(sequelize, context.contract);

    const scope = await getResourceScope(newRequest(), 'contract_settlement', settlement);

    expect(scope?.houseId).toBe(context.house);
    expect(scope?.subjectUserIds).toEqual([context.tenant]);
  });

  it('resolves a handover record through the contract', async () => {
    const context = await createScopeContext();
    const handover = await createHandoverRecord(sequelize, context.contract);

    const scope = await getResourceScope(newRequest(), 'handover_record', handover);

    expect(scope?.houseId).toBe(context.house);
  });

  it('resolves a move-out request through the contract', async () => {
    const context = await createScopeContext();
    const moveOut = await createMoveOutRequest(sequelize, {
      contractId: context.contract,
      requestedBy: context.tenant,
    });

    const scope = await getResourceScope(newRequest(), 'move_out_request', moveOut);

    expect(scope?.houseId).toBe(context.house);
    expect(scope?.subjectUserIds).toEqual([context.tenant]);
  });

  it('resolves a review with the reviewer as subject', async () => {
    const context = await createScopeContext();
    const review = await createReview(sequelize, {
      houseId: context.house,
      userId: context.otherTenant,
      contractId: context.contract,
    });

    const scope = await getResourceScope(newRequest(), 'review', review);

    expect(scope?.houseId).toBe(context.house);
    expect(scope?.ownerUserIds).toEqual([context.landlord]);
    expect(scope?.subjectUserIds).toEqual([context.otherTenant]);
  });

  it('resolves a conversation with landlord owner and tenant subject', async () => {
    const context = await createScopeContext();
    const conversation = await createConversation(
      sequelize,
      { houseId: context.house, tenantId: context.tenant, landlordId: context.landlord },
      { roomId: context.room },
    );

    const scope = await getResourceScope(newRequest(), 'conversation', conversation);

    expect(scope).toEqual({
      houseId: context.house,
      ownerUserIds: [context.landlord],
      subjectUserIds: [context.tenant],
    });
  });

  it('resolves a payment that targets a bill', async () => {
    const context = await createScopeContext();
    const payment = await createPayment(
      sequelize,
      { payerId: context.tenant, landlordId: context.landlord },
      { billId: context.bill },
    );

    const scope = await getResourceScope(newRequest(), 'payment', payment);

    expect(scope?.houseId).toBe(context.house);
    expect(scope?.ownerUserIds).toContain(context.landlord);
    expect(scope?.subjectUserIds).toEqual([context.tenant]);
  });

  it('resolves a payment that targets a deposit', async () => {
    const context = await createScopeContext();
    const deposit = await createDeposit(sequelize, {
      userId: context.tenant,
      roomId: context.room,
    });
    const payment = await createPayment(
      sequelize,
      { payerId: context.tenant, landlordId: context.landlord },
      { depositId: deposit },
    );

    const scope = await getResourceScope(newRequest(), 'payment', payment);

    expect(scope?.houseId).toBe(context.house);
    expect(scope?.subjectUserIds).toEqual([context.tenant]);
  });

  it('resolves a payment through its earliest allocation', async () => {
    const context = await createScopeContext();
    const payment = await createPayment(sequelize, {
      payerId: context.tenant,
      landlordId: context.landlord,
    });
    await createPaymentAllocation(sequelize, { paymentId: payment, billId: context.bill });

    const scope = await getResourceScope(newRequest(), 'payment', payment);

    expect(scope?.houseId).toBe(context.house);
  });

  it('resolves multiple allocations when every bill belongs to the same house', async () => {
    const context = await createScopeContext();
    const secondBill = await createBill(
      sequelize,
      { contractId: context.contract, landlordId: context.landlord },
      {
        month: 2,
        periodStart: '2026-02-01',
        periodEnd: '2026-02-28',
        dueDate: '2026-02-28',
      },
    );
    const payment = await createPayment(sequelize, {
      payerId: context.tenant,
      landlordId: context.landlord,
    });

    await createPaymentAllocation(sequelize, { paymentId: payment, billId: context.bill });
    await createPaymentAllocation(sequelize, { paymentId: payment, billId: secondBill });

    const scope = await getResourceScope(newRequest(), 'payment', payment);

    expect(scope?.houseId).toBe(context.house);
    expect(scope?.ownerUserIds).toContain(context.landlord);
  });

  it('denies a payment whose allocations span different houses', async () => {
    const context = await createScopeContext();
    const otherHouse = await createHouse(sequelize, context.otherLandlord);
    const otherRoom = await createRoom(sequelize, otherHouse);
    const otherContract = await createContract(sequelize, {
      roomId: otherRoom,
      landlordId: context.otherLandlord,
      tenantId: context.otherTenant,
    });
    const otherBill = await createBill(sequelize, {
      contractId: otherContract,
      landlordId: context.otherLandlord,
    });
    const payment = await createPayment(sequelize, {
      payerId: context.tenant,
      landlordId: context.landlord,
    });

    await createPaymentAllocation(sequelize, { paymentId: payment, billId: context.bill });
    await createPaymentAllocation(sequelize, { paymentId: payment, billId: otherBill });

    await expect(getResourceScope(newRequest(), 'payment', payment)).resolves.toBeNull();
  });

  it('keeps a payment without a target but still exposes payer and landlord', async () => {
    const context = await createScopeContext();
    const payment = await createPayment(sequelize, {
      payerId: context.tenant,
      landlordId: context.landlord,
    });

    const scope = await getResourceScope(newRequest(), 'payment', payment);

    expect(scope).toEqual({
      houseId: null,
      ownerUserIds: [context.landlord],
      subjectUserIds: [context.tenant],
    });
  });

  it('returns null for a missing resource', async () => {
    expect(await getResourceScope(newRequest(), 'room', 999_999)).toBeNull();
  });

  it('returns null for an unsupported resource type', async () => {
    expect(await getResourceScope(newRequest(), 'bogus' as ResourceType, 1)).toBeNull();
  });

  it('returns null house ids for missing resources', async () => {
    expect(await getHouseIdOf(newRequest(), 'contract', 999_999)).toBeNull();
  });

  it('caches the scope promise per request', async () => {
    const context = await createScopeContext();
    const request = newRequest();

    const first = getResourceScope(request, 'room', context.room);
    const second = getResourceScope(request, 'room', context.room);

    expect(first).toBe(second);
    await expect(first).resolves.toMatchObject({ houseId: context.house });
  });

  it('uses a separate cache for each request', async () => {
    const context = await createScopeContext();
    const firstRequest = newRequest();
    const secondRequest = newRequest();

    const first = getResourceScope(firstRequest, 'room', context.room);
    const second = getResourceScope(secondRequest, 'room', context.room);

    expect(first).not.toBe(second);
    await expect(first).resolves.toMatchObject({ houseId: context.house });
    await expect(second).resolves.toMatchObject({ houseId: context.house });
  });
});
