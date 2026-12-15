import { QueryTypes } from 'sequelize';
import Decimal from 'decimal.js';
import {
  Contract,
  ContractOccupant,
  ContractRentChange,
  Deposit,
  DepositRefundTransfer,
  HandoverItem,
  HandoverRecord,
  MoveOutRequest,
  RentalRequest,
  Room,
  sequelize,
} from '../../models';
import type { AuthSeedResult } from './auth';
import type { PropertySeedResult, RoomAssetRef } from './property';
import {
  type ContractRef,
  type DepositRef,
  type HouseRef,
  type RoomRef,
  chance,
  dateAgo,
  dateAhead,
  dateOnly,
  faker,
  fixedMoney,
  idCardFor,
  insertRows,
  pick,
} from './context';

const CONTRACT_COUNTS = {
  active: 1000,
  finished: 160,
  terminated: 80,
  liquidated: 60,
  draft: 40,
  pending_signature: 40,
} as const;

export interface TenancySeedResult {
  contracts: ContractRef[];
  deposits: DepositRef[];
  activeContracts: ContractRef[];
  roomAssetsByRoom: Map<number, RoomAssetRef[]>;
}

const contractStatuses = Object.entries(CONTRACT_COUNTS).flatMap(([status, count]) =>
  Array.from({ length: count }, () => status),
);

const buildContractDates = (status: string): {
  startDate: string;
  endDate: string;
  signedAt: Date | null;
  terminatedAt: Date | null;
} => {
  if (status === 'draft') {
    const start = dateAhead(faker.number.int({ min: 5, max: 30 }));
    return {
      startDate: dateOnly(start),
      endDate: dateOnly(dateAhead(faker.number.int({ min: 370, max: 400 }))),
      signedAt: null,
      terminatedAt: null,
    };
  }

  if (status === 'pending_signature') {
    const start = dateAhead(faker.number.int({ min: 3, max: 20 }));
    return {
      startDate: dateOnly(start),
      endDate: dateOnly(dateAhead(faker.number.int({ min: 368, max: 400 }))),
      signedAt: null,
      terminatedAt: null,
    };
  }

  if (status === 'active') {
    const start = dateAgo(faker.number.int({ min: 25, max: 180 }));
    return {
      startDate: dateOnly(start),
      endDate: dateOnly(new Date(start.getTime() + 365 * 24 * 60 * 60 * 1000)),
      signedAt: start,
      terminatedAt: null,
    };
  }

  if (status === 'finished') {
    const start = dateAgo(faker.number.int({ min: 420, max: 700 }));
    return {
      startDate: dateOnly(start),
      endDate: dateOnly(new Date(start.getTime() + 365 * 24 * 60 * 60 * 1000)),
      signedAt: start,
      terminatedAt: null,
    };
  }

  if (status === 'terminated') {
    const start = dateAgo(faker.number.int({ min: 220, max: 360 }));
    return {
      startDate: dateOnly(start),
      endDate: dateOnly(dateAhead(faker.number.int({ min: 100, max: 280 }))),
      signedAt: start,
      terminatedAt: dateAgo(faker.number.int({ min: 10, max: 80 })),
    };
  }

  const start = dateAgo(faker.number.int({ min: 430, max: 720 }));
  return {
    startDate: dateOnly(start),
    endDate: dateOnly(new Date(start.getTime() + 365 * 24 * 60 * 60 * 1000)),
    signedAt: start,
    terminatedAt: dateAgo(faker.number.int({ min: 30, max: 100 })),
  };
};

const seedRentalRequests = async (
  auth: AuthSeedResult,
  rooms: RoomRef[],
): Promise<void> => {
  const statuses = [
    'pending',
    'confirmed',
    'rejected',
    'canceled',
    'viewed',
    'no_show',
    'completed',
  ] as const;
  const rows: Array<Record<string, unknown>> = [];

  for (let index = 0; index < 500; index += 1) {
    const status = statuses[index % statuses.length] ?? 'pending';
    const room = pick(rooms);
    const tenant = pick(auth.tenants);
    const landlord = pick(auth.landlords);
    const createdAt =
      status === 'pending' ? dateAgo(0) : dateAgo(faker.number.int({ min: 1, max: 180 }));
    const handled = status !== 'pending' && status !== 'canceled';

    rows.push({
      userId: tenant.id,
      roomId: room.id,
      appointmentDate:
        status === 'pending'
          ? dateAhead(faker.number.int({ min: 1, max: 20 }))
          : dateAhead(faker.number.int({ min: -90, max: 20 })),
      quantityPeople: faker.number.int({ min: 1, max: 4 }),
      expectedMoveInDate: chance(0.7) ? dateOnly(dateAhead(faker.number.int({ min: 1, max: 90 }))) : null,
      note: chance(0.5) ? faker.lorem.sentence() : null,
      status,
      rejectReason: status === 'rejected' ? 'Phòng đã được thuê' : null,
      handledBy: handled ? (chance(0.5) ? landlord.id : pick(auth.landlords).id) : null,
      handledAt: handled ? dateAgo(faker.number.int({ min: 0, max: 30 })) : null,
      createdAt,
      updatedAt: status === 'pending' ? createdAt : dateAgo(faker.number.int({ min: 0, max: 10 })),
    });
  }

  await insertRows(RentalRequest, rows);
};

const seedContracts = async (
  auth: AuthSeedResult,
  property: PropertySeedResult,
): Promise<ContractRef[]> => {
  const houseById = new Map<number, HouseRef>(
    property.houses.map((house) => [house.id, house]),
  );
  const usableRooms = property.rooms.filter(
    (room) => room.maxPeople > 0,
  );
  const usedRooms = new Set<number>();
  const roomsForContracts: RoomRef[] = [];

  for (const room of usableRooms) {
    if (roomsForContracts.length >= contractStatuses.length) {
      break;
    }
    if (!usedRooms.has(room.id)) {
      usedRooms.add(room.id);
      roomsForContracts.push(room);
    }
  }

  if (roomsForContracts.length < contractStatuses.length) {
    throw new Error(
      `Not enough rooms for contracts: ${roomsForContracts.length}/${contractStatuses.length}`,
    );
  }

  const rows: Array<Record<string, unknown>> = [];

  contractStatuses.forEach((status, index) => {
    const room = roomsForContracts[index] as RoomRef;
    const house = houseById.get(room.houseId);
    if (house === undefined) {
      throw new Error(`Missing house for room ${room.id}`);
    }
    const tenant = pick(auth.tenants);
    const dates = buildContractDates(status);
    const contractPdf = auth.media.contractPdf[0] ?? null;

    rows.push({
      contractCode: `CON${String(index + 1).padStart(8, '0')}`,
      roomId: room.id,
      landlordId: house.landlordId,
      tenantId: tenant.id,
      renewedFromContractId: null,
      startDate: dates.startDate,
      endDate: dates.endDate,
      monthlyRent: room.priceRoom,
      depositAmount: room.depositAmount,
      paymentCycle: chance(0.8) ? 1 : 3,
      paymentDueDay: pick([5, 10, 15, 20]),
      noticeDays: 30,
      status,
      signedAt: dates.signedAt,
      terminatedAt: dates.terminatedAt,
      terminationReason:
        status === 'terminated' || status === 'liquidated'
          ? pick(['Chuyển công tác', 'Thay đổi nhu cầu', 'Hết nhu cầu thuê'])
          : null,
      contractPdfMediaId: status === 'draft' ? null : contractPdf,
      note: chance(0.3) ? faker.lorem.sentence() : null,
      createdBy: house.landlordId,
      createdAt: dates.signedAt ?? dateAgo(faker.number.int({ min: 1, max: 30 })),
      updatedAt: dateAgo(faker.number.int({ min: 0, max: 10 })),
    });
  });

  await insertRows(Contract, rows);
  const dbRows = await sequelize.query<{
    id: number;
    roomId: number;
    landlordId: number;
    tenantId: number;
    monthlyRent: string;
    depositAmount: string;
    status: string;
    startDate: string;
    endDate: string | null;
  }>(
    `SELECT id, roomId, landlordId, tenantId, monthlyRent, depositAmount, status, startDate, endDate
       FROM contracts ORDER BY id ASC`,
    { type: QueryTypes.SELECT },
  );

  return dbRows.map((row) => ({
    id: Number(row.id),
    roomId: Number(row.roomId),
    landlordId: Number(row.landlordId),
    tenantId: Number(row.tenantId),
    monthlyRent: row.monthlyRent,
    depositAmount: row.depositAmount,
    status: row.status,
    startDate: dateOnly(new Date(row.startDate)),
    endDate: row.endDate === null ? null : dateOnly(new Date(row.endDate)),
  }));
};

const seedOccupants = async (
  contracts: ContractRef[],
  rooms: RoomRef[],
  auth: AuthSeedResult,
  property: PropertySeedResult,
): Promise<void> => {
  const roomById = new Map(rooms.map((room) => [room.id, room]));
  const usersById = new Map(auth.users.map((user) => [user.id, user]));
  const roomAssetsByRoom = new Map<number, RoomAssetRef[]>();
  for (const asset of property.roomAssets) {
    const list = roomAssetsByRoom.get(asset.roomId) ?? [];
    list.push(asset);
    roomAssetsByRoom.set(asset.roomId, list);
  }

  const rows: Array<Record<string, unknown>> = [];
  const roomPeople = new Map<
    number,
    { count: number; status: 'available' | 'full' | 'partially_rented' }
  >();

  for (const contract of contracts) {
    const room = roomById.get(contract.roomId);
    const tenant = usersById.get(contract.tenantId);
    if (room === undefined || tenant === undefined) {
      continue;
    }

    const movedOut =
      contract.status === 'finished' ||
      contract.status === 'terminated' ||
      contract.status === 'liquidated';
    const active = contract.status === 'active';
    const occupantCount = active
      ? Math.max(1, Math.min(room.maxPeople, faker.number.int({ min: 1, max: 2 })))
      : faker.number.int({ min: 1, max: 2 });
    const moveOutDate = movedOut
      ? contract.endDate ?? dateOnly(dateAgo(faker.number.int({ min: 1, max: 60 })))
      : null;

    for (let index = 0; index < occupantCount; index += 1) {
      const representative = index === 0;
      const userId = representative ? tenant.id : chance(0.4) ? pick(auth.tenants).id : null;
      const residenceStatus =
        movedOut
          ? pick(['not_registered', 'expired'] as const)
          : pick(['not_registered', 'registered', 'expired'] as const);
      const kycMedia = auth.media.kyc[(contract.id + index) % Math.max(1, auth.media.kyc.length)] ?? null;

      rows.push({
        contractId: contract.id,
        userId,
        fullName: representative ? tenant.fullName : faker.person.fullName(),
        phone: representative ? tenant.phone : chance(0.6) ? `+849${faker.string.numeric(8)}` : null,
        idCardNumber: idCardFor(contract.id * 10 + index),
        dateOfBirth: dateOnly(dateAgo(faker.number.int({ min: 18 * 365, max: 60 * 365 }))),
        gender: pick(['male', 'female', 'other'] as const),
        hometown: faker.location.city(),
        permanentAddress: faker.location.streetAddress(),
        idCardFrontMediaId: kycMedia,
        idCardBackMediaId: kycMedia,
        isRepresentative: representative,
        moveInDate: contract.startDate,
        moveOutDate: moveOutDate,
        residenceStatus,
        residenceRegisteredAt:
          residenceStatus === 'registered'
            ? dateOnly(dateAgo(faker.number.int({ min: 1, max: 300 })))
            : null,
        createdAt: dateAgo(faker.number.int({ min: 1, max: 500 })),
        updatedAt: dateAgo(1),
      });
    }

    if (active) {
      roomPeople.set(room.id, {
        count: occupantCount,
        status: occupantCount >= room.maxPeople ? 'full' : 'partially_rented',
      });
    } else if (movedOut) {
      roomPeople.set(room.id, { count: 0, status: 'available' });
    }

    if (chance(0.25) && active) {
      await insertRows(ContractRentChange, [
        {
          contractId: contract.id,
          newRent: fixedMoney(new Decimal(contract.monthlyRent).times(1.05)),
          effectiveFrom: dateOnly(dateAgo(faker.number.int({ min: 1, max: 60 }))),
          reason: 'Điều chỉnh giá thuê định kỳ',
          createdBy: contract.landlordId,
          createdAt: dateAgo(2),
        },
      ]);
    }
  }

  await insertRows(ContractOccupant, rows);

  for (const [roomId, value] of roomPeople) {
    await Room.update(
      { currentPeople: value.count, status: value.status, version: faker.number.int({ min: 1, max: 5 }) },
      { where: { id: roomId } },
    );
  }
};

const seedHandovers = async (
  contracts: ContractRef[],
  property: PropertySeedResult,
): Promise<void> => {
  const assetsByRoom = new Map<number, RoomAssetRef[]>();
  for (const asset of property.roomAssets) {
    const list = assetsByRoom.get(asset.roomId) ?? [];
    list.push(asset);
    assetsByRoom.set(asset.roomId, list);
  }

  const handoverRows: Array<Record<string, unknown>> = [];
  for (const contract of contracts) {
    if (contract.status === 'draft' || contract.status === 'pending_signature') {
      continue;
    }

    handoverRows.push({
      contractId: contract.id,
      type: 'move_in',
      handoverAt: new Date(`${contract.startDate}T09:00:00.000Z`),
      note: 'Bàn giao phòng cho người thuê',
      tenantSignedAt: new Date(`${contract.startDate}T09:15:00.000Z`),
      landlordSignedAt: new Date(`${contract.startDate}T09:10:00.000Z`),
      recordedBy: contract.landlordId,
      createdAt: new Date(`${contract.startDate}T09:20:00.000Z`),
    });

    if (
      contract.status === 'finished' ||
      contract.status === 'terminated' ||
      contract.status === 'liquidated'
    ) {
      const end = contract.endDate ?? dateOnly(dateAgo(10));
      handoverRows.push({
        contractId: contract.id,
        type: 'move_out',
        handoverAt: new Date(`${end}T15:00:00.000Z`),
        note: 'Bàn giao trả phòng',
        tenantSignedAt: new Date(`${end}T15:10:00.000Z`),
        landlordSignedAt: new Date(`${end}T15:12:00.000Z`),
        recordedBy: contract.landlordId,
        createdAt: new Date(`${end}T15:15:00.000Z`),
      });
    }
  }

  await insertRows(HandoverRecord, handoverRows);
  const dbRows = await sequelize.query<{ id: number; contractId: number; type: string }>(
    'SELECT id, contractId, type FROM handover_records ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );
  const conditions = ['good', 'damaged', 'needs_repair', 'missing'] as const;
  const itemRows: Array<Record<string, unknown>> = [];
  const contractById = new Map(contracts.map((contract) => [contract.id, contract]));

  for (const handover of dbRows) {
    const contract = contractById.get(Number(handover.contractId));
    if (contract === undefined) {
      continue;
    }
    const assets = assetsByRoom.get(contract.roomId) ?? [];
    for (let index = 0; index < 3; index += 1) {
      const asset = assets[index];
      itemRows.push({
        handoverId: Number(handover.id),
        roomAssetId: asset?.id ?? null,
        itemName: asset?.name ?? pick(['Giường', 'Tủ quần áo', 'Máy lạnh']),
        conditionStatus: conditions[(Number(handover.id) + index) % conditions.length],
        note: chance(0.2) ? 'Ghi nhận khi bàn giao' : null,
        photoMediaId: null,
      });
    }
  }

  await insertRows(HandoverItem, itemRows);
};

const seedMoveOutRequests = async (contracts: ContractRef[]): Promise<void> => {
  const statuses = ['pending', 'approved', 'rejected', 'canceled', 'completed'] as const;
  const candidates = contracts.filter(
    (contract) =>
      contract.status === 'active' ||
      contract.status === 'finished' ||
      contract.status === 'terminated' ||
      contract.status === 'liquidated',
  );
  const rows: Array<Record<string, unknown>> = [];

  for (let index = 0; index < 300; index += 1) {
    const contract = candidates[index % candidates.length];
    if (contract === undefined) {
      continue;
    }
    const status = statuses[index % statuses.length] ?? 'pending';
    const handled = status === 'approved' || status === 'rejected' || status === 'completed';
    rows.push({
      contractId: contract.id,
      requestedBy: contract.tenantId,
      expectedMoveOutDate: dateOnly(dateAhead(faker.number.int({ min: -20, max: 90 }))),
      reason: pick(['Chuyển công tác', 'Về quê', 'Tìm phòng gần nơi làm việc']),
      status,
      rejectReason: status === 'rejected' ? 'Chưa đủ thời gian báo trước' : null,
      handledBy: handled ? contract.landlordId : null,
      handledAt: handled ? dateAgo(faker.number.int({ min: 1, max: 20 })) : null,
      createdAt: dateAgo(faker.number.int({ min: 1, max: 60 })),
    });
  }

  await insertRows(MoveOutRequest, rows);
};

const seedDeposits = async (
  contracts: ContractRef[],
  rooms: RoomRef[],
  auth: AuthSeedResult,
): Promise<DepositRef[]> => {
  const roomById = new Map(rooms.map((room) => [room.id, room]));
  const usedRooms = new Set(contracts.map((contract) => contract.roomId));
  const extraRooms = rooms.filter((room) => !usedRooms.has(room.id));
  const rows: Array<Record<string, unknown>> = [];
  const transferRows: Array<Record<string, unknown>> = [];
  let transferIndex = 0;

  for (const contract of contracts) {
    const room = roomById.get(contract.roomId);
    if (room === undefined) {
      continue;
    }
    const amount = fixedMoney(new Decimal(contract.depositAmount).greaterThan(0)
      ? contract.depositAmount
      : new Decimal(room.depositAmount).greaterThan(0)
        ? room.depositAmount
        : room.priceRoom);
    const base = {
      userId: contract.tenantId,
      roomId: contract.roomId,
      rentalRequestId: null,
      contractId: contract.id,
      amount,
      expiredAt: dateAgo(faker.number.int({ min: 1, max: 100 })),
      refundReason: null,
      refundedAt: null,
      refundedBy: null,
      createdAt: dateAgo(faker.number.int({ min: 1, max: 500 })),
      updatedAt: dateAgo(1),
    };

    if (contract.status === 'active') {
      rows.push({
        ...base,
        depositCode: `DEP-A-${contract.id}`,
        status: 'converted',
        refundAmount: '0.00',
        forfeitedAmount: '0.00',
      });
    } else if (contract.status === 'finished' || contract.status === 'terminated') {
      rows.push({
        ...base,
        depositCode: `DEP-R-${contract.id}`,
        status: 'refunded',
        refundAmount: '0.00',
        forfeitedAmount: '0.00',
        refundReason: 'Hoàn cọc khi kết thúc hợp đồng',
        refundedAt: dateAgo(faker.number.int({ min: 1, max: 60 })),
        refundedBy: auth.admins[0]?.id ?? null,
      });
      transferRows.push({
        depositId: 0,
        amount,
        transferMethod: ['cash', 'bank_transfer'][
          transferIndex++
        % 2],
        transferCode: `REF-${contract.id}`,
        receiverAccount: null,
        status: 'success',
        confirmedBy: auth.admins[0]?.id ?? null,
        confirmedAt: dateAgo(faker.number.int({ min: 1, max: 60 })),
        note: 'Hoàn cọc đã xác nhận',
        createdAt: dateAgo(faker.number.int({ min: 1, max: 60 })),
        updatedAt: dateAgo(1),
        contractId: contract.id,
      });
    } else if (contract.status === 'liquidated') {
      rows.push({
        ...base,
        depositCode: `DEP-F-${contract.id}`,
        status: 'forfeited',
        refundAmount: '0.00',
        forfeitedAmount: amount,
        refundReason: 'Giữ cọc do vi phạm hợp đồng',
      });
    }
  }

  const extraStatuses = ['pending', 'held', 'expired', 'canceled'] as const;
  extraStatuses.forEach((status, index) => {
    for (let count = 0; count < 5; count += 1) {
      const room = extraRooms[index * 5 + count];
      if (room === undefined) {
        continue;
      }
      const amount = fixedMoney(new Decimal(room.depositAmount).greaterThan(0)
        ? room.depositAmount
        : room.priceRoom);
      rows.push({
        depositCode: `DEP-X-${status}-${count}`,
        userId: pick(auth.tenants).id,
        roomId: room.id,
        rentalRequestId: null,
        contractId: null,
        amount,
        status,
        expiredAt:
          status === 'pending' || status === 'held'
            ? dateAhead(faker.number.int({ min: 1, max: 7 }))
            : dateAgo(faker.number.int({ min: 1, max: 30 })),
        refundAmount: '0.00',
        forfeitedAmount: '0.00',
        refundReason: status === 'canceled' ? 'Người thuê hủy cọc' : null,
        refundedAt: null,
        refundedBy: null,
        createdAt: dateAgo(faker.number.int({ min: 1, max: 60 })),
        updatedAt: dateAgo(1),
      });
    }
  });

  await insertRows(Deposit, rows);
  const dbRows = await sequelize.query<{
    id: number;
    userId: number;
    roomId: number;
    contractId: number | null;
    amount: string;
    status: string;
  }>(
    'SELECT id, userId, roomId, contractId, amount, status FROM deposits ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );

  const depositByContract = new Map(
    dbRows
      .filter((row) => row.contractId !== null)
      .map((row) => [Number(row.contractId), Number(row.id)]),
  );

  const transferRowsWithDeposit: Array<Record<string, unknown>> = [];
  for (const row of transferRows) {
    const depositId = depositByContract.get(Number(row.contractId));
    if (depositId === undefined) {
      continue;
    }
    transferRowsWithDeposit.push({
      depositId,
      amount: row.amount,
      transferMethod: row.transferMethod,
      transferCode: row.transferCode,
      receiverAccount: row.receiverAccount,
      status: row.status,
      confirmedBy: row.confirmedBy,
      confirmedAt: row.confirmedAt,
      note: row.note,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  await insertRows(DepositRefundTransfer, transferRowsWithDeposit);

  const extraTransfers = [
    { status: 'pending', method: 'bank_transfer', amountFactor: 0.1, targetStatus: 'held' },
    { status: 'failed', method: 'cash', amountFactor: 0.1, targetStatus: 'converted' },
    { status: 'canceled', method: 'bank_transfer', amountFactor: 0.1, targetStatus: 'converted' },
  ];
  for (let index = 0; index < extraTransfers.length; index += 1) {
    const extra = extraTransfers[index];
    const target = dbRows.filter((row) => row.status === extra?.targetStatus)[index];
    if (target === undefined || extra === undefined) {
      continue;
    }
    await insertRows(DepositRefundTransfer, [
      {
        depositId: Number(target.id),
        amount: fixedMoney(new Decimal(target.amount).times(extra.amountFactor)),
        transferMethod: extra.method,
        transferCode: `REF-EXTRA-${index}`,
        receiverAccount: null,
        status: extra.status,
        confirmedBy: null,
        confirmedAt: null,
        note: 'Bản ghi minh họa trạng thái chuyển khoản',
        createdAt: dateAgo(5),
        updatedAt: dateAgo(1),
      },
    ]);
  }

  return dbRows.map((row) => ({
    id: Number(row.id),
    userId: Number(row.userId),
    roomId: Number(row.roomId),
    contractId: row.contractId === null ? null : Number(row.contractId),
    amount: row.amount,
    status: row.status,
  }));
};

export const seedTenancy = async (
  auth: AuthSeedResult,
  property: PropertySeedResult,
): Promise<TenancySeedResult> => {
  await seedRentalRequests(auth, property.rooms);
  const contracts = await seedContracts(auth, property);
  await seedOccupants(contracts, property.rooms, auth, property);
  await seedHandovers(contracts, property);
  await seedMoveOutRequests(contracts);
  const deposits = await seedDeposits(contracts, property.rooms, auth);

  return {
    contracts,
    deposits,
    activeContracts: contracts.filter((contract) => contract.status === 'active'),
    roomAssetsByRoom: new Map(
      property.roomAssets.reduce<Array<[number, RoomAssetRef[]]>>((acc, asset) => {
        const current = acc.find(([roomId]) => roomId === asset.roomId);
        if (current === undefined) {
          acc.push([asset.roomId, [asset]]);
        } else {
          current[1].push(asset);
        }
        return acc;
      }, []),
    ),
  };
};
