import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import {
  activateContract,
  addOccupant,
  cancelContract,
  createContract,
  createHandover,
  createRentChange,
  expireContracts,
  extendContract,
  finishContract,
  getContractDetail,
  liquidateContract,
  listContracts,
  moveOutOccupant,
  sendContractForSignature,
  terminateContract,
  updateOccupant,
  signHandover,
  updateContract,
  uploadSignedContract,
} from '../../services/contract.service';
import type { RequestContext } from '../../services/session.service';
import { resetDatabase } from '../helpers/database';
import {
  createContractSettlement,
  createDeposit,
  createHouse,
  createMediaAsset,
  createRentalRequest,
  createRoom,
  createUser,
  insertRow,
  nextSequence,
  toE164Phone,
  updateRow,
} from '../helpers/factories';

const context: RequestContext = {
  ipAddress: '127.0.0.1',
  userAgent: 'vitest',
};

const createPhoneUser = async (fullName: string) => {
  const n = nextSequence();
  const local = `09${String(n).padStart(8, '0').slice(-8)}`;
  const phone = toE164Phone(local);
  const id = await createUser(sequelize, { fullName, phone });

  return { id, phone };
};

const vnDate = (offsetDays = 0): string => {
  const ms = Date.now() + offsetDays * 86_400_000 + 7 * 3_600_000;
  return new Date(ms).toISOString().slice(0, 10);
};

const setup = async () => {
  const landlord = await createPhoneUser('Landlord');
  const tenant = await createPhoneUser('Tenant');
  const house = await createHouse(sequelize, landlord.id, {
    listingStatus: 'published',
  });
  const room = await createRoom(sequelize, house, {
    priceRoom: '3000000.00',
    depositAmount: '3000000.00',
    maxPeople: 3,
    status: 'available',
  });

  return { landlord, tenant, house, room };
};

const createDraft = async (
  input: {
    landlordId: number;
    tenantPhone: string;
    roomId: number;
    depositAmount?: string;
    startDate?: string;
    endDate?: string;
  },
) =>
  createContract(
    input.landlordId,
    (
      await sequelize.query<{ houseId: number }>(
        'SELECT houseId FROM rooms WHERE id = :roomId',
        {
          replacements: { roomId: input.roomId },
          type: QueryTypes.SELECT,
        },
      )
    )[0]?.houseId ?? 0,
    {
      roomId: input.roomId,
      tenantPhone: input.tenantPhone,
      startDate: input.startDate ?? '2026-01-01',
      endDate: input.endDate ?? '2027-01-01',
      ...(input.depositAmount === undefined
        ? {}
        : { depositAmount: input.depositAmount }),
    },
    context,
  );

const sendAndUpload = async (landlordId: number, contractId: number) => {
  await sendContractForSignature(landlordId, contractId, context);
  const mediaId = await createMediaAsset(sequelize, landlordId, {
    purpose: 'contract_pdf',
    status: 'uploaded',
  });
  await uploadSignedContract(landlordId, contractId, mediaId, context);

  return mediaId;
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('contract.service', () => {
  it('creates a draft contract with a representative occupant from the tenant', async () => {
    const { landlord, tenant, house, room } = await setup();

    const contract = await createContract(
      landlord.id,
      house,
      {
        roomId: room,
        tenantPhone: tenant.phone,
        startDate: '2026-01-01',
        endDate: '2027-01-01',
      },
      context,
    );

    expect(contract.status).toBe('draft');
    expect(contract.monthlyRent).toBe('3000000.00');
    expect(contract.depositAmount).toBe('3000000.00');
    expect(contract.landlord.id).toBe(landlord.id);
    expect(contract.tenant.id).toBe(tenant.id);
    expect(contract.occupants).toHaveLength(1);
    expect(contract.occupants[0]?.isRepresentative).toBe(true);
    expect(contract.occupants[0]?.userId).toBe(tenant.id);
  });

  it('rejects a second open contract for the same room', async () => {
    const { landlord, tenant, room } = await setup();

    await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
    });

    await expect(
      createDraft({
        landlordId: landlord.id,
        tenantPhone: tenant.phone,
        roomId: room,
      }),
    ).rejects.toMatchObject({ code: 'CONTRACT_ROOM_HAS_OPEN_CONTRACT' });
  });

  it('rejects creating a contract for a room under maintenance', async () => {
    const { landlord, tenant, room } = await setup();
    await updateRow(sequelize, 'rooms', room, { status: 'maintenance' });

    await expect(
      createDraft({ landlordId: landlord.id, tenantPhone: tenant.phone, roomId: room }),
    ).rejects.toMatchObject({ code: 'ROOM_NOT_AVAILABLE' });
  });

  it('rejects creating a contract when another tenant holds a deposit on the room', async () => {
    const { landlord, tenant, room } = await setup();
    const otherTenant = await createPhoneUser('Other Tenant');
    await createDeposit(sequelize, { userId: otherTenant.id, roomId: room }, { status: 'held' });

    await expect(
      createDraft({ landlordId: landlord.id, tenantPhone: tenant.phone, roomId: room }),
    ).rejects.toMatchObject({ code: 'DEPOSIT_ROOM_ALREADY_HELD' });
  });

  it('rejects activating a contract when the room is under maintenance', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
    });
    await sendAndUpload(landlord.id, draft.id);
    await updateRow(sequelize, 'rooms', room, { status: 'maintenance' });

    await expect(activateContract(landlord.id, draft.id, context)).rejects.toMatchObject({
      code: 'ROOM_NOT_AVAILABLE',
    });
  });

  it('rejects activating a contract when another tenant holds a deposit on the room', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
    });
    await sendAndUpload(landlord.id, draft.id);
    const otherTenant = await createPhoneUser('Other Tenant');
    await createDeposit(sequelize, { userId: otherTenant.id, roomId: room }, { status: 'pending' });

    await expect(activateContract(landlord.id, draft.id, context)).rejects.toMatchObject({
      code: 'DEPOSIT_ROOM_ALREADY_HELD',
    });
  });

  it('rejects a non-positive monthly rent and a negative deposit', async () => {
    const { landlord, tenant, house, room } = await setup();

    await expect(
      createContract(
        landlord.id,
        house,
        {
          roomId: room,
          tenantPhone: tenant.phone,
          startDate: '2026-01-01',
          endDate: '2027-01-01',
          monthlyRent: '0.00',
        },
        context,
      ),
    ).rejects.toMatchObject({ code: 'CONTRACT_AMOUNT_INVALID' });

    await expect(
      createContract(
        landlord.id,
        house,
        {
          roomId: room,
          tenantPhone: tenant.phone,
          startDate: '2026-01-01',
          endDate: '2027-01-01',
          depositAmount: '-1.00',
        },
        context,
      ),
    ).rejects.toMatchObject({ code: 'CONTRACT_AMOUNT_INVALID' });
  });

  it('requires the signed pdf and a held deposit before activation', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
    });

    await sendContractForSignature(landlord.id, draft.id, context);

    await expect(
      activateContract(landlord.id, draft.id, context),
    ).rejects.toMatchObject({ code: 'CONTRACT_SIGNED_FILE_REQUIRED' });

    const mediaId = await createMediaAsset(sequelize, landlord.id, {
      purpose: 'contract_pdf',
      status: 'uploaded',
    });
    await uploadSignedContract(landlord.id, draft.id, mediaId, context);

    await expect(
      activateContract(landlord.id, draft.id, context),
    ).rejects.toMatchObject({ code: 'CONTRACT_DEPOSIT_NOT_HELD' });

    const depositId = await createDeposit(
      sequelize,
      { userId: tenant.id, roomId: room },
      { status: 'held' },
    );

    const active = await activateContract(landlord.id, draft.id, context);

    expect(active.status).toBe('active');

    const deposit = await sequelize.query<{
      status: string;
      contractId: number | null;
    }>('SELECT status, contractId FROM deposits WHERE id = :depositId', {
      replacements: { depositId },
      type: QueryTypes.SELECT,
    });

    expect(deposit[0]?.status).toBe('converted');
    expect(Number(deposit[0]?.contractId)).toBe(draft.id);

    const roomRow = await sequelize.query<{
      status: string;
      currentPeople: number;
    }>('SELECT status, currentPeople FROM rooms WHERE id = :roomId', {
      replacements: { roomId: room },
      type: QueryTypes.SELECT,
    });

    expect(roomRow[0]?.status).toBe('partially_rented');
    expect(Number(roomRow[0]?.currentPeople)).toBe(1);
  });

  it('links a shared-room occupant by phone, completes their request, and fills the room by capacity', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
      depositAmount: '0.00',
    });

    await sendAndUpload(landlord.id, draft.id);
    await activateContract(landlord.id, draft.id, context);

    const second = await createPhoneUser('Second Tenant');
    const third = await createPhoneUser('Third Tenant');
    const secondRequest = await createRentalRequest(
      sequelize,
      { userId: second.id, roomId: room },
      { status: 'confirmed' },
    );

    const added = await addOccupant(
      landlord.id,
      draft.id,
      {
        fullName: 'Second Tenant',
        phone: second.phone,
        moveInDate: '2026-01-01',
      },
      context,
    );

    expect(added?.userId).toBe(second.id);
    const completed = await sequelize.query<{ status: string }>(
      'SELECT status FROM rental_requests WHERE id = :requestId',
      { replacements: { requestId: secondRequest }, type: QueryTypes.SELECT },
    );
    expect(completed[0]?.status).toBe('completed');

    const partiallyRented = await sequelize.query<{
      status: string;
      currentPeople: number;
    }>('SELECT status, currentPeople FROM rooms WHERE id = :roomId', {
      replacements: { roomId: room },
      type: QueryTypes.SELECT,
    });
    expect(partiallyRented[0]?.status).toBe('partially_rented');
    expect(Number(partiallyRented[0]?.currentPeople)).toBe(2);

    await addOccupant(
      landlord.id,
      draft.id,
      {
        userId: third.id,
        fullName: 'Third Tenant',
        phone: third.phone,
        moveInDate: '2026-01-01',
      },
      context,
    );

    const full = await sequelize.query<{
      status: string;
      currentPeople: number;
    }>('SELECT status, currentPeople FROM rooms WHERE id = :roomId', {
      replacements: { roomId: room },
      type: QueryTypes.SELECT,
    });
    expect(full[0]?.status).toBe('full');
    expect(Number(full[0]?.currentPeople)).toBe(3);
  });

  it('lets only one concurrent activation succeed', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
      depositAmount: '0.00',
    });

    await sendAndUpload(landlord.id, draft.id);

    const results = await Promise.allSettled([
      activateContract(landlord.id, draft.id, context),
      activateContract(landlord.id, draft.id, context),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const contract = await getContractDetail(draft.id);
    expect(contract.status).toBe('active');
  });

  it('does not allow editing after the contract was sent for signature', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
    });

    await sendContractForSignature(landlord.id, draft.id, context);

    await expect(
      updateContract(
        landlord.id,
        draft.id,
        { monthlyRent: '3500000.00' },
        context,
      ),
    ).rejects.toMatchObject({ code: 'CONTRACT_NOT_EDITABLE' });
  });

  it('extends an active contract without creating a new open contract', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
      depositAmount: '0.00',
    });

    await sendAndUpload(landlord.id, draft.id);
    await activateContract(landlord.id, draft.id, context);

    await extendContract(
      landlord.id,
      draft.id,
      { endDate: '2027-06-30', newRent: '3200000.00', effectiveFrom: '2027-01-01' },
      context,
    );

    const detail = await getContractDetail(draft.id);
    expect(detail.status).toBe('active');
    expect(detail.endDate).toBe('2027-06-30');
    expect(detail.monthlyRent).toBe('3000000.00');
    expect(detail.rentChanges).toHaveLength(1);
    expect(detail.rentChanges[0]?.newRent).toBe('3200000.00');

    const openContracts = await sequelize.query<{ total: number }>(
      `SELECT COUNT(*) AS total FROM contracts
        WHERE roomId = :roomId AND status IN ('draft', 'pending_signature', 'active')`,
      { replacements: { roomId: room }, type: QueryTypes.SELECT },
    );

    expect(Number(openContracts[0]?.total)).toBe(1);
  });

  it('requires a new representative before the representative moves out', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
      depositAmount: '0.00',
    });

    await sendAndUpload(landlord.id, draft.id);
    await activateContract(landlord.id, draft.id, context);

    const representative = (
      await getContractDetail(draft.id)
    ).occupants.find((occupant) => occupant.isRepresentative);
    expect(representative).toBeDefined();

    await expect(
      moveOutOccupant(
        landlord.id,
        draft.id,
        representative?.id ?? 0,
        { moveOutDate: '2026-06-01' },
        context,
      ),
    ).rejects.toMatchObject({ code: 'OCCUPANT_REPRESENTATIVE_REQUIRED' });

    const replacement = await createPhoneUser('Replacement Tenant');
    const second = await addOccupant(
      landlord.id,
      draft.id,
      {
        userId: replacement.id,
        fullName: 'Second Occupant',
        phone: replacement.phone,
        moveInDate: '2026-01-01',
      },
      context,
    );
    expect(second).not.toBeNull();

    await moveOutOccupant(
      landlord.id,
      draft.id,
      representative?.id ?? 0,
      {
        moveOutDate: '2026-06-01',
        newRepresentativeOccupantId: second?.id ?? 0,
      },
      context,
    );

    const detail = await getContractDetail(draft.id);
    const oldRepresentative = detail.occupants.find(
      (occupant) => occupant.id === representative?.id,
    );
    const newRepresentative = detail.occupants.find(
      (occupant) => occupant.id === second?.id,
    );

    expect(oldRepresentative?.moveOutDate).toBe('2026-06-01');
    expect(oldRepresentative?.isRepresentative).toBe(false);
    expect(newRepresentative?.isRepresentative).toBe(true);

    const roomRow = await sequelize.query<{ currentPeople: number }>(
      'SELECT currentPeople FROM rooms WHERE id = :roomId',
      { replacements: { roomId: room }, type: QueryTypes.SELECT },
    );
    expect(Number(roomRow[0]?.currentPeople)).toBe(1);

    const contractRow = await sequelize.query<{ tenantId: number }>(
      'SELECT tenantId FROM contracts WHERE id = :contractId',
      { replacements: { contractId: draft.id }, type: QueryTypes.SELECT },
    );
    expect(Number(contractRow[0]?.tenantId)).toBe(replacement.id);
  });

  it('does not let the sole representative drop their role', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
      depositAmount: '0.00',
    });

    await sendAndUpload(landlord.id, draft.id);
    await activateContract(landlord.id, draft.id, context);

    const representative = (
      await getContractDetail(draft.id)
    ).occupants.find((occupant) => occupant.isRepresentative);
    expect(representative).toBeDefined();

    await expect(
      updateOccupant(
        landlord.id,
        draft.id,
        representative?.id ?? 0,
        { isRepresentative: false },
        context,
      ),
    ).rejects.toMatchObject({ code: 'OCCUPANT_REPRESENTATIVE_REQUIRED' });
  });

  it('rejects occupant links to a non-existent user account', async () => {
    const { landlord, tenant, house, room } = await setup();

    await expect(
      createContract(
        landlord.id,
        house,
        {
          roomId: room,
          tenantPhone: tenant.phone,
          startDate: '2026-01-01',
          endDate: '2027-01-01',
          occupants: [{ userId: 999_999_999, fullName: 'Ghost Occupant' }],
        },
        context,
      ),
    ).rejects.toMatchObject({ code: 'USER_NOT_FOUND' });

    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
      depositAmount: '0.00',
    });

    await expect(
      addOccupant(
        landlord.id,
        draft.id,
        { userId: 999_999_999, fullName: 'Ghost Occupant' },
        context,
      ),
    ).rejects.toMatchObject({ code: 'USER_NOT_FOUND' });
  });

  it('rejects activation when the held deposit amount does not match the contract', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
    });

    await sendAndUpload(landlord.id, draft.id);

    await createDeposit(
      sequelize,
      { userId: tenant.id, roomId: room },
      { status: 'held', amount: '1000000.00' },
    );

    await expect(
      activateContract(landlord.id, draft.id, context),
    ).rejects.toMatchObject({ code: 'CONTRACT_DEPOSIT_MISMATCH' });
  });

  it('rejects linking a deposit whose amount differs from the contract', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
    });
    const depositId = await createDeposit(
      sequelize,
      { userId: tenant.id, roomId: room },
      { status: 'held', amount: '1000000.00' },
    );

    await expect(
      updateContract(landlord.id, draft.id, { depositId }, context),
    ).rejects.toMatchObject({ code: 'CONTRACT_DEPOSIT_MISMATCH' });
  });

  it('snapshots room assets into a handover and signs it once per side', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
    });

    await insertRow(sequelize, 'room_assets', {
      roomId: room,
      name: 'Air conditioner',
      quantity: 1,
      conditionStatus: 'good',
    });

    const handover = await createHandover(
      landlord.id,
      draft.id,
      { type: 'move_in' },
      context,
    );

    expect(handover.items).toHaveLength(1);
    expect(handover.items[0]?.itemName).toBe('Air conditioner');

    await expect(
      createHandover(landlord.id, draft.id, { type: 'move_in' }, context),
    ).rejects.toMatchObject({ code: 'HANDOVER_ALREADY_EXISTS' });

    await signHandover(landlord.id, handover.id, context);
    await signHandover(tenant.id, handover.id, context);

    await expect(
      signHandover(tenant.id, handover.id, context),
    ).rejects.toMatchObject({ code: 'HANDOVER_ALREADY_SIGNED' });
  });

  it('detaches a held deposit without losing it when a draft is canceled', async () => {
    const { landlord, tenant, room } = await setup();
    const depositId = await createDeposit(
      sequelize,
      { userId: tenant.id, roomId: room },
      { status: 'held' },
    );

    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
    });

    await updateContract(
      landlord.id,
      draft.id,
      { depositId },
      context,
    );

    const canceled = await cancelContract(
      landlord.id,
      draft.id,
      'Khách đổi ý',
      context,
    );

    expect(canceled.status).toBe('terminated');

    const deposit = await sequelize.query<{
      status: string;
      contractId: number | null;
    }>('SELECT status, contractId FROM deposits WHERE id = :depositId', {
      replacements: { depositId },
      type: QueryTypes.SELECT,
    });

    expect(deposit[0]?.status).toBe('held');
    expect(deposit[0]?.contractId).toBeNull();
  });

  it('records a rent change and rejects a duplicate effective date', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
      depositAmount: '0.00',
    });

    await sendAndUpload(landlord.id, draft.id);
    await activateContract(landlord.id, draft.id, context);

    await createRentChange(
      landlord.id,
      draft.id,
      { newRent: '3100000.00', effectiveFrom: '2026-07-01' },
      context,
    );

    await expect(
      createRentChange(
        landlord.id,
        draft.id,
        { newRent: '3200000.00', effectiveFrom: '2026-07-01' },
        context,
      ),
    ).rejects.toMatchObject({ code: 'RENT_CHANGE_DATE_TAKEN' });
  });

  it('finishes an active contract and releases the room', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
      depositAmount: '0.00',
    });

    await sendAndUpload(landlord.id, draft.id);
    await activateContract(landlord.id, draft.id, context);

    await expect(
      finishContract(landlord.id, draft.id, context),
    ).rejects.toMatchObject({ code: 'CONTRACT_SETTLEMENT_REQUIRED' });

    await createContractSettlement(sequelize, draft.id, {
      status: 'confirmed',
    });

    const finished = await finishContract(landlord.id, draft.id, context);
    expect(finished.status).toBe('finished');

    const roomRow = await sequelize.query<{
      status: string;
      currentPeople: number;
    }>('SELECT status, currentPeople FROM rooms WHERE id = :roomId', {
      replacements: { roomId: room },
      type: QueryTypes.SELECT,
    });

    expect(roomRow[0]?.status).toBe('available');
    expect(Number(roomRow[0]?.currentPeople)).toBe(0);

    await expect(
      finishContract(landlord.id, draft.id, context),
    ).rejects.toMatchObject({ code: 'CONTRACT_INVALID_STATE' });
  });

  it('terminates and liquidates an active contract', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
      depositAmount: '0.00',
    });

    await sendAndUpload(landlord.id, draft.id);
    await activateContract(landlord.id, draft.id, context);

    await expect(
      terminateContract(
        landlord.id,
        draft.id,
        'Người thuê chuyển đi',
        context,
      ),
    ).rejects.toMatchObject({ code: 'CONTRACT_SETTLEMENT_REQUIRED' });

    const settlementId = await createContractSettlement(sequelize, draft.id, {
      status: 'confirmed',
    });

    const terminated = await terminateContract(
      landlord.id,
      draft.id,
      'Người thuê chuyển đi',
      context,
    );
    expect(terminated.status).toBe('terminated');

    const contractRow = await sequelize.query<{
      terminatedAt: Date | null;
      terminationReason: string | null;
    }>(
      'SELECT terminatedAt, terminationReason FROM contracts WHERE id = :contractId',
      { replacements: { contractId: draft.id }, type: QueryTypes.SELECT },
    );

    expect(contractRow[0]?.terminatedAt).not.toBeNull();
    expect(contractRow[0]?.terminationReason).toBe('Người thuê chuyển đi');

    await expect(
      liquidateContract(landlord.id, draft.id, 'Đã quyết toán', context),
    ).rejects.toMatchObject({ code: 'SETTLEMENT_NOT_READY' });

    await updateRow(sequelize, 'contract_settlements', settlementId, {
      status: 'completed',
    });

    const liquidated = await liquidateContract(
      landlord.id,
      draft.id,
      'Đã quyết toán',
      context,
    );
    expect(liquidated.status).toBe('liquidated');
  });

  it('rejects invalid lifecycle transitions', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
      depositAmount: '0.00',
    });

    await expect(
      finishContract(landlord.id, draft.id, context),
    ).rejects.toMatchObject({ code: 'CONTRACT_INVALID_STATE' });

    await sendAndUpload(landlord.id, draft.id);
    await activateContract(landlord.id, draft.id, context);

    await expect(
      liquidateContract(landlord.id, draft.id, null, context),
    ).rejects.toMatchObject({ code: 'CONTRACT_INVALID_STATE' });

    await createContractSettlement(sequelize, draft.id, {
      status: 'confirmed',
    });

    await finishContract(landlord.id, draft.id, context);

    await expect(
      terminateContract(landlord.id, draft.id, null, context),
    ).rejects.toMatchObject({ code: 'CONTRACT_INVALID_STATE' });
  });

  it('rejects activation when active occupants exceed room capacity', async () => {
    const { landlord, tenant, room } = await setup();
    const extra = await createPhoneUser('Extra Occupant');
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
      depositAmount: '0.00',
    });

    await addOccupant(
      landlord.id,
      draft.id,
      {
        userId: extra.id,
        fullName: 'Extra Occupant',
        phone: extra.phone,
        moveInDate: '2026-01-01',
      },
      context,
    );
    await sendAndUpload(landlord.id, draft.id);
    await updateRow(sequelize, 'rooms', room, { maxPeople: 1 });

    await expect(
      activateContract(landlord.id, draft.id, context),
    ).rejects.toMatchObject({ code: 'OCCUPANT_LIMIT_EXCEEDED' });
  });

  it('expires an active contract whose end date has passed', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
      depositAmount: '0.00',
      startDate: '2020-01-01',
      endDate: '2020-02-01',
    });

    await sendAndUpload(landlord.id, draft.id);
    await activateContract(landlord.id, draft.id, context);

    await expect(expireContracts()).resolves.toBe(0);

    const unsettled = await getContractDetail(draft.id);
    expect(unsettled.status).toBe('active');

    const occupiedRoom = await sequelize.query<{ status: string }>(
      'SELECT status FROM rooms WHERE id = :roomId',
      { replacements: { roomId: room }, type: QueryTypes.SELECT },
    );
    expect(occupiedRoom[0]?.status).not.toBe('available');

    await createContractSettlement(sequelize, draft.id, { status: 'confirmed' });

    await expect(expireContracts()).resolves.toBe(1);

    const detail = await getContractDetail(draft.id);
    expect(detail.status).toBe('finished');

    const roomRow = await sequelize.query<{ status: string }>(
      'SELECT status FROM rooms WHERE id = :roomId',
      { replacements: { roomId: room }, type: QueryTypes.SELECT },
    );
    expect(roomRow[0]?.status).toBe('available');

    await expect(expireContracts()).resolves.toBe(0);
  });

  it('reminds once per day when a contract is near its end date', async () => {
    const { landlord, tenant, room } = await setup();
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
      depositAmount: '0.00',
      startDate: vnDate(-30),
      endDate: vnDate(3),
    });

    await sendAndUpload(landlord.id, draft.id);
    await activateContract(landlord.id, draft.id, context);

    await sequelize.query('DELETE FROM notifications WHERE userId = :userId', {
      replacements: { userId: tenant.id },
    });

    await expect(expireContracts()).resolves.toBe(0);
    await expect(expireContracts()).resolves.toBe(0);

    const rows = await sequelize.query<{ total: number }>(
      `SELECT COUNT(*) AS total FROM notifications
       WHERE userId = :userId AND relatedType = 'contract'
         AND relatedId = :contractId AND title = 'Hợp đồng sắp hết hạn'`,
      {
        replacements: { userId: tenant.id, contractId: draft.id },
        type: QueryTypes.SELECT,
      },
    );

    expect(Number(rows[0]?.total)).toBe(1);
  });

  it('masks sensitive occupant data for other tenants', async () => {
    const { landlord, tenant, room } = await setup();
    const other = await createPhoneUser('Other Occupant');
    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
      depositAmount: '0.00',
    });

    await sendAndUpload(landlord.id, draft.id);
    await activateContract(landlord.id, draft.id, context);

    await addOccupant(
      landlord.id,
      draft.id,
      {
        userId: other.id,
        fullName: 'Other Occupant',
        phone: other.phone,
        idCardNumber: '012345678901',
        dateOfBirth: '1995-05-05',
        hometown: 'Hà Nội',
        moveInDate: '2026-01-01',
      },
      context,
    );

    const ownerView = await getContractDetail(draft.id, {
      userId: landlord.id,
      permissions: [],
    });
    const ownerOther = ownerView.occupants.find(
      (occupant) => occupant.userId === other.id,
    );
    expect(ownerOther?.phone).toBe(other.phone);
    expect(ownerOther?.idCardNumber).toBe('012345678901');
    expect(ownerOther?.hometown).toBe('Hà Nội');

    const tenantView = await getContractDetail(draft.id, {
      userId: tenant.id,
      permissions: [],
    });
    const tenantSelf = tenantView.occupants.find(
      (occupant) => occupant.userId === tenant.id,
    );
    const tenantOther = tenantView.occupants.find(
      (occupant) => occupant.userId === other.id,
    );

    expect(tenantSelf?.phone).toBe(tenant.phone);
    expect(tenantOther?.fullName).toBe('Other Occupant');
    expect(tenantOther?.phone).toBeNull();
    expect(tenantOther?.idCardNumber).toBeNull();
    expect(tenantOther?.dateOfBirth).toBeNull();
    expect(tenantOther?.hometown).toBeNull();

  });

  it('lists contracts by participation context', async () => {
    const { landlord, tenant, room } = await setup();

    const draft = await createDraft({
      landlordId: landlord.id,
      tenantPhone: tenant.phone,
      roomId: room,
    });

    const asTenantOfTenant = await listContracts(tenant.id, false, {
      as: 'tenant',
      page: 1,
      limit: 20,
    });
    const asTenantOfLandlord = await listContracts(landlord.id, false, {
      as: 'tenant',
      page: 1,
      limit: 20,
    });
    const asLandlordOfLandlord = await listContracts(landlord.id, false, {
      as: 'landlord',
      page: 1,
      limit: 20,
    });
    const asLandlordOfTenant = await listContracts(tenant.id, false, {
      as: 'landlord',
      page: 1,
      limit: 20,
    });

    expect(asTenantOfTenant.items.map((item) => item.id)).toContain(draft.id);
    expect(asTenantOfLandlord.items).toHaveLength(0);
    expect(asLandlordOfLandlord.items.map((item) => item.id)).toContain(draft.id);
    expect(asLandlordOfTenant.items).toHaveLength(0);
  });
});
