import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import {
  approveMoveOutRequest,
  cancelMoveOutRequest,
  createMoveOutRequest,
  listMoveOutRequests,
  rejectMoveOutRequest,
} from '../../services/moveOut.service';
import {
  completeSettlement,
  confirmSettlement,
  createSettlement,
  getContractSettlement,
} from '../../services/settlement.service';
import type { RequestContext } from '../../services/session.service';
import { resetDatabase } from '../helpers/database';
import {
  createBill,
  createContract,
  createDeposit,
  createHandoverRecord,
  createHouse,
  createMoveOutRequest as seedMoveOutRequest,
  createRoom,
  createUser,
  insertRow,
  updateRow,
} from '../helpers/factories';

const context: RequestContext = {
  ipAddress: '127.0.0.1',
  userAgent: 'vitest',
};

const vnDate = (offsetDays: number): string => {
  const ms = Date.now() + offsetDays * 86_400_000 + 7 * 3_600_000;
  return new Date(ms).toISOString().slice(0, 10);
};

const setup = async () => {
  const landlord = await createUser(sequelize, { fullName: 'Landlord' });
  const tenant = await createUser(sequelize, { fullName: 'Tenant' });
  const stranger = await createUser(sequelize, { fullName: 'Stranger' });
  const house = await createHouse(sequelize, landlord);
  const room = await createRoom(sequelize, house, {
    maxPeople: 3,
    currentPeople: 1,
    status: 'full',
  });
  const contract = await createContract(
    sequelize,
    { roomId: room, landlordId: landlord, tenantId: tenant },
    { status: 'active' },
  );

  return { landlord, tenant, stranger, house, room, contract };
};

const getRequestStatus = async (requestId: number): Promise<string | undefined> =>
  (
    await sequelize.query<{ status: string }>(
      'SELECT status FROM move_out_requests WHERE id = ?',
      { replacements: [requestId], type: QueryTypes.SELECT },
    )
  )[0]?.status;

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('moveOut.service', () => {
  it('lets the tenant create a move-out request and blocks duplicates', async () => {
    const { tenant, contract } = await setup();
    const expectedMoveOutDate = vnDate(35);

    const request = await createMoveOutRequest(
      tenant,
      contract,
      { expectedMoveOutDate, reason: 'Chuyển công tác' },
      context,
    );

    expect(request).toMatchObject({
      contractId: contract,
      requestedBy: tenant,
      expectedMoveOutDate,
      status: 'pending',
    });

    const list = await listMoveOutRequests(contract);
    expect(list).toHaveLength(1);

    await expect(
      createMoveOutRequest(tenant, contract, { expectedMoveOutDate }, context),
    ).rejects.toMatchObject({ code: 'MOVE_OUT_REQUEST_EXISTS' });
  });

  it('rejects a move-out date in the past', async () => {
    const { tenant, contract } = await setup();

    await expect(
      createMoveOutRequest(tenant, contract, { expectedMoveOutDate: vnDate(-3) }, context),
    ).rejects.toMatchObject({ code: 'MOVE_OUT_DATE_INVALID' });
  });

  it('rejects a move-out date shorter than the contract notice period', async () => {
    const { tenant, contract } = await setup();

    await expect(
      createMoveOutRequest(tenant, contract, { expectedMoveOutDate: vnDate(10) }, context),
    ).rejects.toMatchObject({ code: 'MOVE_OUT_DATE_INVALID' });
  });

  it('forbids a stranger from creating or cancelling a request', async () => {
    const { tenant, stranger, contract } = await setup();
    const request = await createMoveOutRequest(
      tenant,
      contract,
      { expectedMoveOutDate: vnDate(35) },
      context,
    );

    await expect(
      createMoveOutRequest(stranger, contract, { expectedMoveOutDate: vnDate(35) }, context),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await expect(
      cancelMoveOutRequest(stranger, request.id, context),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('only lets the representative occupant create a move-out request', async () => {
    const { tenant, contract } = await setup();
    const occupant = await createUser(sequelize, { fullName: 'Occupant' });
    const representative = await createUser(sequelize, { fullName: 'Representative' });

    await insertRow(sequelize, 'contract_occupants', {
      contractId: contract,
      userId: occupant,
      fullName: 'Occupant',
      isRepresentative: false,
      moveOutDate: null,
    });
    await insertRow(sequelize, 'contract_occupants', {
      contractId: contract,
      userId: representative,
      fullName: 'Representative',
      isRepresentative: true,
      moveOutDate: null,
    });

    await expect(
      createMoveOutRequest(occupant, contract, { expectedMoveOutDate: vnDate(35) }, context),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const request = await createMoveOutRequest(
      representative,
      contract,
      { expectedMoveOutDate: vnDate(35) },
      context,
    );
    expect(request.requestedBy).toBe(representative);

    const tenantRequest = await createMoveOutRequest(
      tenant,
      contract,
      { expectedMoveOutDate: vnDate(35) },
      context,
    ).catch((error: { code?: string }) => error);
    expect(tenantRequest).toMatchObject({ code: 'MOVE_OUT_REQUEST_EXISTS' });
  });

  it('approves a pending request at most once', async () => {
    const { landlord, tenant, contract } = await setup();
    const request = await createMoveOutRequest(
      tenant,
      contract,
      { expectedMoveOutDate: vnDate(35) },
      context,
    );

    const approved = await approveMoveOutRequest(landlord, request.id, context);
    expect(approved.status).toBe('approved');
    expect(await getContractSettlement(contract)).toMatchObject({
      contractId: contract,
      status: 'draft',
    });

    await expect(
      approveMoveOutRequest(landlord, request.id, context),
    ).rejects.toMatchObject({ code: 'MOVE_OUT_REQUEST_INVALID_STATE' });
  });

  it('rejects a pending request with a reason', async () => {
    const { landlord, tenant, contract } = await setup();
    const request = await createMoveOutRequest(
      tenant,
      contract,
      { expectedMoveOutDate: vnDate(35) },
      context,
    );

    const rejected = await rejectMoveOutRequest(
      landlord,
      request.id,
      { rejectReason: 'Chưa hết hạn hợp đồng' },
      context,
    );

    expect(rejected.status).toBe('rejected');
    expect(rejected.rejectReason).toBe('Chưa hết hạn hợp đồng');
  });

  it('lets the requester cancel and marks approved requests completed on settlement', async () => {
    const { landlord, tenant, contract } = await setup();
    const cancellable = await createMoveOutRequest(
      tenant,
      contract,
      { expectedMoveOutDate: vnDate(35) },
      context,
    );
    const canceled = await cancelMoveOutRequest(tenant, cancellable.id, context);
    expect(canceled.status).toBe('canceled');

    const approved = await seedMoveOutRequest(
      sequelize,
      { contractId: contract, requestedBy: tenant },
      { status: 'approved' },
    );
    await expect(
      cancelMoveOutRequest(tenant, approved, context),
    ).rejects.toMatchObject({ code: 'MOVE_OUT_REQUEST_INVALID_STATE' });
    await expect(
      seedMoveOutRequest(
        sequelize,
        { contractId: contract, requestedBy: tenant },
        { status: 'pending' },
      ),
    ).rejects.toThrow();

    const deposit = await createDeposit(
      sequelize,
      { userId: tenant, roomId: await getRoomId(contract) },
      { amount: '3000000.00' },
    );
    await updateRow(sequelize, 'deposits', deposit, {
      contractId: contract,
      status: 'converted',
    });
    const finalBillId = await createBill(
      sequelize,
      { contractId: contract, landlordId: landlord },
      {
        billType: 'final',
        roomAmount: '3000000.00',
        totalAmount: '3000000.00',
        dueDate: '2026-02-15',
      },
    );

    const settlement = await createSettlement(
      landlord,
      contract,
      { finalBillId },
      context,
    );
    await confirmSettlement(landlord, settlement.id, context);
    await updateRow(sequelize, 'contracts', contract, { status: 'finished' });
    await createHandoverRecord(sequelize, contract, {
      type: 'move_out',
      tenantSignedAt: new Date(),
      landlordSignedAt: new Date(),
    });
    await completeSettlement(landlord, settlement.id, context);

    expect(await getRequestStatus(approved)).toBe('completed');
  });
});

const getRoomId = async (contractId: number): Promise<number> =>
  (
    await sequelize.query<{ roomId: number }>(
      'SELECT roomId FROM contracts WHERE id = ?',
      { replacements: [contractId], type: QueryTypes.SELECT },
    )
  )[0]?.roomId ?? 0;
