import {
  Op,
  UniqueConstraintError,
  type Transaction,
  type WhereOptions,
} from 'sequelize';
import {
  Contract,
  ContractOccupant,
  ContractRentChange,
  ContractSettlement,
  Deposit,
  HandoverItem,
  HandoverRecord,
  House,
  LandlordProfile,
  RentalRequest,
  Room,
  RoomAsset,
  User,
  type AssetConditionStatus,
  type ContractAttributes,
  type ContractOccupantAttributes,
  type ContractRentChangeAttributes,
  type ContractStatus,
  type DepositAttributes,
  type HandoverItemAttributes,
  type HandoverRecordAttributes,
  type RentalRequestAttributes,
  type ResidenceStatus,
  type RoomAttributes,
  type RoomStatus,
} from '../models';
import { PERMISSION_CODES } from '../constants/rbac';
import * as repository from '../repositories/contract.repository';
import type { EffectivePermission } from '../types/user';
import { appError } from '../utils/AppError';
import { generateBusinessCode } from '../utils/businessCode';
import { getVietnamTimeParts } from '../utils/dateTime';
import { logger } from '../utils/logger';
import { formatMoney, moneyEquals, toMoney } from '../utils/money';
import { normalizeVietnamesePhone } from '../utils/phone';
import { mapUniqueConstraintError } from '../utils/sequelizeErrors';
import { withTransactionRetry } from '../utils/transaction';
import { recordActivity } from './activityLog.service';
import { attachMedia } from './media/mediaAttachment.service';
import { notify, notifyHouseMembers } from './notification.service';
import type { RequestContext } from './session.service';
import type {
  AddOccupantInput,
  CreateContractInput,
  CreateHandoverInput,
  CreateRentChangeInput,
  ExtendContractInput,
  ListContractsQuery,
  MoveOutOccupantInput,
  UpdateContractInput,
  UpdateOccupantInput,
  UpdateOccupantResidenceInput,
} from '../validators/contract.validator';

const OPEN_CONTRACT_STATUSES: ContractStatus[] = [
  'draft',
  'pending_signature',
  'active',
];

const TERMINAL_CONTRACT_STATUSES: ContractStatus[] = [
  'finished',
  'terminated',
  'liquidated',
];

type HouseRow = { id: number; landlordId: number; name: string };
type RoomRef = { id: number; roomId: number };
type UserRow = { id: number; fullName: string; phone: string };
type AssetRow = {
  id: number;
  name: string;
  conditionStatus: AssetConditionStatus;
  note: string | null;
};
type LandlordProfileRow = { kycStatus: string };
type ContractRef = { id: number; roomId: number; status: ContractStatus };

const DAY_MS = 24 * 60 * 60 * 1000;
const CONTRACT_EXPIRY_BATCH_SIZE = 200;
const CONTRACT_EXPIRY_INTERVAL_MS = 24 * 60 * 60 * 1000;

export interface ContractViewer {
  userId: number;
  permissions: EffectivePermission[];
}

const dateOnlyInVietnam = (reference: Date): string => {
  const { year, month, day } = getVietnamTimeParts(reference);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

const todayDateOnly = (): string => dateOnlyInVietnam(new Date());

const dateOnlyToUtcMillis = (date: string): number =>
  Date.parse(`${date}T00:00:00Z`);

const daysBetweenDateOnly = (from: string, to: string): number =>
  Math.round((dateOnlyToUtcMillis(to) - dateOnlyToUtcMillis(from)) / DAY_MS);

const createWithUniqueGuard = async <T>(
  operation: () => Promise<T>,
): Promise<T> => {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      throw mapUniqueConstraintError(error);
    }

    throw error;
  }
};

const assertContractDates = (startDate: string, endDate: string | null): void => {
  if (endDate !== null && endDate <= startDate) {
    throw appError('CONTRACT_DATES_INVALID');
  }
};

const assertContractAmounts = (monthlyRent: string, depositAmount: string): void => {
  if (
    !toMoney(monthlyRent).greaterThan(0) ||
    toMoney(depositAmount).lessThan(0)
  ) {
    throw appError('CONTRACT_AMOUNT_INVALID');
  }
};

const assertPaymentTerms = (paymentCycle: number, paymentDueDay: number): void => {
  if (paymentDueDay < 1 || paymentDueDay > 28) {
    throw appError('CONTRACT_PAYMENT_DAY_INVALID');
  }

  if (paymentCycle < 1 || paymentCycle > 12) {
    throw appError('CONTRACT_CYCLE_INVALID');
  }
};

const resolveResidenceDate = (
  status: ResidenceStatus | undefined,
  date: string | null | undefined,
): string | null => {
  if (status === 'not_registered') {
    return null;
  }

  if (status === 'registered') {
    return date ?? todayDateOnly();
  }

  return date ?? null;
};

const lockContract = async (
  contractId: number,
  transaction: Transaction,
): Promise<ContractAttributes> => {
  const contract = (await Contract.findByPk(contractId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as unknown as ContractAttributes | null;

  if (contract === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  return contract;
};

const lockContractAndRoom = async (
  contractId: number,
  transaction: Transaction,
): Promise<{ contract: ContractAttributes; room: RoomAttributes }> => {
  const info = (await Contract.findByPk(contractId, {
    attributes: ['id', 'roomId'],
    transaction,
  })) as unknown as RoomRef | null;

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

  const contract = await lockContract(contractId, transaction);

  return { contract, room };
};

const requireContractSettlementStatus = async (
  contractId: number,
  allowedStatuses: string[],
  transaction: Transaction,
): Promise<void> => {
  const settlement = (await ContractSettlement.findOne({
    where: { contractId },
    attributes: ['id', 'status'],
    transaction,
  })) as unknown as { id: number; status: string } | null;

  if (settlement === null) {
    throw appError('CONTRACT_SETTLEMENT_REQUIRED');
  }

  if (!allowedStatuses.includes(settlement.status)) {
    throw appError('SETTLEMENT_NOT_READY');
  }
};

const findTenantByPhone = async (
  phone: string,
  transaction: Transaction,
): Promise<UserRow> => {
  const normalized = normalizeVietnamesePhone(phone);

  if (!normalized.ok) {
    throw appError('VALIDATION_ERROR', {
      details: [{ path: 'tenantPhone', message: normalized.reason }],
    });
  }

  const user = (await User.findOne({
    where: { phone: normalized.value },
    attributes: ['id', 'fullName', 'phone'],
    transaction,
  })) as unknown as UserRow | null;

  if (user === null) {
    throw appError('CONTRACT_TENANT_NOT_FOUND');
  }

  return user;
};

const ensureOccupantUsersExist = async (
  links: Array<{ userId: number | null | undefined; path: string }>,
  transaction: Transaction,
): Promise<void> => {
  const provided = links.filter(
    (link): link is { userId: number; path: string } =>
      link.userId !== null && link.userId !== undefined,
  );

  if (provided.length === 0) {
    return;
  }

  const seen = new Set<number>();

  for (const link of provided) {
    if (seen.has(link.userId)) {
      throw appError('VALIDATION_ERROR', {
        details: [
          {
            path: link.path,
            message: 'Tài khoản đã được gắn cho người ở khác.',
          },
        ],
      });
    }

    seen.add(link.userId);
  }

  const users = await User.findAll({
    where: { id: { [Op.in]: [...seen] } },
    attributes: ['id'],
    transaction,
  });

  if (users.length !== seen.size) {
    const found = new Set(
      users.map((user) => (user.get({ plain: true }) as { id: number }).id),
    );

    throw appError('USER_NOT_FOUND', {
      message: 'Không tìm thấy tài khoản người ở.',
      details: provided
        .filter((link) => !found.has(link.userId))
        .map((link) => ({
          path: link.path,
          message: 'Không tìm thấy tài khoản người dùng.',
        })),
    });
  }
};

const ensureLandlordKyc = async (
  landlordId: number,
  transaction: Transaction,
): Promise<void> => {
  const profile = (await LandlordProfile.findByPk(landlordId, {
    attributes: ['kycStatus'],
    transaction,
  })) as unknown as LandlordProfileRow | null;

  if (profile === null || profile.kycStatus !== 'approved') {
    throw appError('LANDLORD_KYC_REQUIRED');
  }
};

const assertDepositLinkable = (
  deposit: DepositAttributes,
  roomId: number,
  tenantId: number,
  contractId: number | null,
  contractDepositAmount: string,
): void => {
  if (deposit.status !== 'held') {
    throw appError('CONTRACT_DEPOSIT_NOT_HELD');
  }

  if (deposit.roomId !== roomId || deposit.userId !== tenantId) {
    throw appError('CONTRACT_DEPOSIT_MISMATCH');
  }

  if (deposit.contractId !== null && deposit.contractId !== contractId) {
    throw appError('CONTRACT_DEPOSIT_MISMATCH');
  }

  if (!moneyEquals(deposit.amount, contractDepositAmount)) {
    throw appError('CONTRACT_DEPOSIT_MISMATCH', {
      message: 'Số tiền cọc không khớp với hợp đồng.',
    });
  }
};

const assertRenewalSource = async (
  renewedFromContractId: number,
  roomId: number,
  transaction: Transaction,
): Promise<void> => {
  const previous = (await Contract.findByPk(renewedFromContractId, {
    attributes: ['id', 'roomId', 'status'],
    transaction,
  })) as unknown as ContractRef | null;

  if (previous === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  if (
    previous.roomId !== roomId ||
    (previous.status !== 'finished' && previous.status !== 'liquidated')
  ) {
    throw appError('CONTRACT_EXTEND_INVALID', {
      message: 'Hợp đồng cũ không hợp lệ để gia hạn.',
      details: [
        {
          path: 'renewedFromContractId',
          message: 'Hợp đồng cũ phải cùng phòng và đã kết thúc.',
        },
      ],
    });
  }
};

const attachOccupantImage = async (
  occupantId: number,
  actorId: number,
  mediaId: number,
  side: 'front' | 'back',
  transaction: Transaction,
): Promise<void> => {
  await attachMedia({
    mediaId,
    actorId,
    purpose: 'kyc',
    transaction,
    attach: async (media) => {
      await ContractOccupant.update(
        side === 'front'
          ? { idCardFrontMediaId: media.id }
          : { idCardBackMediaId: media.id },
        { where: { id: occupantId }, transaction },
      );
    },
  });
};

const canViewAllOccupantData = (
  viewer: ContractViewer,
  contract: Pick<repository.ContractRow, 'landlordId' | 'houseId'>,
): boolean => {
  if (viewer.userId === contract.landlordId) {
    return true;
  }

  return viewer.permissions.some(
    (permission) =>
      (permission.code === PERMISSION_CODES.CONTRACT_VIEW ||
        permission.code === PERMISSION_CODES.CONTRACT_MANAGE) &&
      permission.scopeType === 'platform',
  );
};

const mapOccupant = (
  occupant: ContractOccupantAttributes,
  includeSensitive: boolean,
) => ({
  id: occupant.id,
  userId: occupant.userId,
  fullName: occupant.fullName,
  phone: includeSensitive ? occupant.phone : null,
  idCardNumber: includeSensitive ? occupant.idCardNumber : null,
  dateOfBirth: includeSensitive ? occupant.dateOfBirth : null,
  gender: includeSensitive ? occupant.gender : null,
  hometown: includeSensitive ? occupant.hometown : null,
  permanentAddress: includeSensitive ? occupant.permanentAddress : null,
  idCardFrontMediaId: includeSensitive ? occupant.idCardFrontMediaId : null,
  idCardBackMediaId: includeSensitive ? occupant.idCardBackMediaId : null,
  isRepresentative: occupant.isRepresentative,
  moveInDate: occupant.moveInDate,
  moveOutDate: occupant.moveOutDate,
  residenceStatus: occupant.residenceStatus,
  residenceRegisteredAt: includeSensitive ? occupant.residenceRegisteredAt : null,
  createdAt: occupant.createdAt,
  updatedAt: occupant.updatedAt,
});

const mapRentChange = (change: ContractRentChangeAttributes) => ({
  id: change.id,
  newRent: formatMoney(change.newRent),
  effectiveFrom: change.effectiveFrom,
  reason: change.reason,
  createdBy: change.createdBy,
  createdAt: change.createdAt,
});

const mapHandover = (
  record: HandoverRecordAttributes,
  items: HandoverItemAttributes[],
) => ({
  id: record.id,
  type: record.type,
  handoverAt: record.handoverAt,
  note: record.note,
  tenantSignedAt: record.tenantSignedAt,
  landlordSignedAt: record.landlordSignedAt,
  recordedBy: record.recordedBy,
  createdAt: record.createdAt,
  items: items.map((item) => ({
    id: item.id,
    roomAssetId: item.roomAssetId,
    itemName: item.itemName,
    conditionStatus: item.conditionStatus,
    note: item.note,
    photoMediaId: item.photoMediaId,
  })),
});

const mapContractRow = (
  row: repository.ContractRow,
  includeTenantPhone = true,
) => ({
  id: row.id,
  contractCode: row.contractCode,
  status: row.status,
  startDate: row.startDate,
  endDate: row.endDate,
  monthlyRent: formatMoney(row.monthlyRent),
  depositAmount: formatMoney(row.depositAmount),
  paymentCycle: row.paymentCycle,
  paymentDueDay: row.paymentDueDay,
  noticeDays: row.noticeDays,
  signedAt: row.signedAt,
  terminatedAt: row.terminatedAt,
  terminationReason: row.terminationReason,
  contractPdfMediaId: row.contractPdfMediaId,
  note: row.note,
  createdBy: row.createdBy,
  renewedFromContractId: row.renewedFromContractId,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  room: {
    id: row.roomId,
    roomNumber: row.roomNumber,
    house: {
      id: row.houseId,
      name: row.houseName,
      slug: row.houseSlug,
      address: row.houseAddress,
    },
  },
  tenant: {
    id: row.tenantId,
    fullName: row.tenantFullName,
    phone: includeTenantPhone ? row.tenantPhone : null,
  },
  landlord: {
    id: row.landlordId,
    fullName: row.landlordFullName,
    phone: row.landlordPhone,
  },
});

const listOccupantRows = async (
  contractId: number,
  transaction?: Transaction,
): Promise<ContractOccupantAttributes[]> => {
  const occupants = await ContractOccupant.findAll({
    where: { contractId },
    order: [
      ['isRepresentative', 'DESC'],
      ['id', 'ASC'],
    ],
    ...(transaction === undefined ? {} : { transaction }),
  });

  return occupants.map(
    (occupant) => occupant.get({ plain: true }) as ContractOccupantAttributes,
  );
};

const listRentChangeRows = async (
  contractId: number,
  transaction?: Transaction,
): Promise<ContractRentChangeAttributes[]> => {
  const changes = await ContractRentChange.findAll({
    where: { contractId },
    order: [
      ['effectiveFrom', 'ASC'],
      ['id', 'ASC'],
    ],
    ...(transaction === undefined ? {} : { transaction }),
  });

  return changes.map(
    (change) => change.get({ plain: true }) as ContractRentChangeAttributes,
  );
};

const listHandoverRows = async (
  contractId: number,
  transaction?: Transaction,
): Promise<HandoverRecordAttributes[]> => {
  const records = await HandoverRecord.findAll({
    where: { contractId },
    order: [
      ['handoverAt', 'DESC'],
      ['id', 'DESC'],
    ],
    ...(transaction === undefined ? {} : { transaction }),
  });

  return records.map(
    (record) => record.get({ plain: true }) as HandoverRecordAttributes,
  );
};

const findHandoverItems = async (
  handoverIds: number[],
  transaction?: Transaction,
): Promise<Map<number, HandoverItemAttributes[]>> => {
  if (handoverIds.length === 0) {
    return new Map();
  }

  const items = await HandoverItem.findAll({
    where: { handoverId: { [Op.in]: handoverIds } },
    order: [['id', 'ASC']],
    ...(transaction === undefined ? {} : { transaction }),
  });

  const byHandover = new Map<number, HandoverItemAttributes[]>();

  for (const item of items) {
    const plain = item.get({ plain: true }) as HandoverItemAttributes;
    const list = byHandover.get(plain.handoverId) ?? [];
    list.push(plain);
    byHandover.set(plain.handoverId, list);
  }

  return byHandover;
};

const buildHandovers = async (
  contractId: number,
  transaction?: Transaction,
) => {
  const records = await listHandoverRows(contractId, transaction);
  const itemsByHandover = await findHandoverItems(
    records.map((record) => record.id),
    transaction,
  );

  return records.map((record) =>
    mapHandover(record, itemsByHandover.get(record.id) ?? []),
  );
};

const buildDetail = async (
  row: repository.ContractRow,
  viewer?: ContractViewer,
) => {
  const [occupants, rentChanges, handovers] = await Promise.all([
    listOccupantRows(row.id),
    listRentChangeRows(row.id),
    buildHandovers(row.id),
  ]);

  const canViewAll =
    viewer === undefined ? true : canViewAllOccupantData(viewer, row);

  return {
    ...mapContractRow(
      row,
      canViewAll || (viewer !== undefined && viewer.userId === row.tenantId),
    ),
    occupants: occupants.map((occupant) =>
      mapOccupant(
        occupant,
        canViewAll ||
          (viewer !== undefined && occupant.userId === viewer.userId),
      ),
    ),
    rentChanges: rentChanges.map(mapRentChange),
    handovers,
  };
};

const getHandoverDetail = async (
  handoverId: number,
  transaction?: Transaction,
) => {
  const record = (await HandoverRecord.findByPk(handoverId, {
    ...(transaction === undefined ? {} : { transaction }),
  })) as unknown as HandoverRecordAttributes | null;

  if (record === null) {
    throw appError('HANDOVER_NOT_FOUND');
  }

  const itemsByHandover = await findHandoverItems([record.id], transaction);

  return mapHandover(record, itemsByHandover.get(record.id) ?? []);
};

const syncRoomPeople = async (
  contract: ContractAttributes,
  room: RoomAttributes,
  transaction: Transaction,
): Promise<void> => {
  const activeCount = await ContractOccupant.count({
    where: { contractId: contract.id, moveOutDate: null },
    transaction,
  });

  if (activeCount > room.maxPeople) {
    throw appError('OCCUPANT_LIMIT_EXCEEDED');
  }

  const nextStatus: RoomStatus =
    contract.status === 'active'
      ? activeCount >= room.maxPeople
        ? 'full'
        : 'partially_rented'
      : room.status;

  await Room.update(
    {
      currentPeople: activeCount,
      status: nextStatus,
      version: room.version + 1,
    },
    { where: { id: room.id }, transaction },
  );
};

const ensureContractMutable = (contract: ContractAttributes): void => {
  if (TERMINAL_CONTRACT_STATUSES.includes(contract.status)) {
    throw appError('CONTRACT_INVALID_STATE');
  }
};

const releaseRoomAfterContractEnd = async (
  room: RoomAttributes,
  contractId: number,
  transaction: Transaction,
): Promise<void> => {
  const otherOpen = await Contract.count({
    where: {
      roomId: room.id,
      id: { [Op.ne]: contractId },
      status: { [Op.in]: OPEN_CONTRACT_STATUSES },
    },
    transaction,
  });

  if (otherOpen > 0) {
    return;
  }

  const heldDeposits = await Deposit.count({
    where: { roomId: room.id, status: 'held' },
    transaction,
  });

  const nextStatus: RoomStatus =
    room.status === 'maintenance'
      ? 'maintenance'
      : heldDeposits > 0
        ? 'reserved'
        : 'available';

  await Room.update(
    {
      currentPeople: 0,
      status: nextStatus,
      version: room.version + 1,
    },
    { where: { id: room.id }, transaction },
  );
};

export const listContracts = async (
  userId: number,
  canViewAll: boolean,
  input: ListContractsQuery,
) => {
  const { rows, total } = await repository.listContracts({
    userId,
    canViewAll,
    as: input.as,
    houseId: input.houseId,
    status: input.status,
    limit: input.limit,
    offset: (input.page - 1) * input.limit,
  });

  return {
    items: rows.map((row) =>
      mapContractRow(row, canViewAll || row.tenantId === userId),
    ),
    total,
    page: input.page,
    limit: input.limit,
  };
};

export const getContractDetail = async (
  contractId: number,
  viewer?: ContractViewer,
) => {
  const row = await repository.findContractRow(contractId);

  if (row === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  return buildDetail(row, viewer);
};

export const createContract = async (
  actorId: number,
  houseId: number,
  input: CreateContractInput,
  context: RequestContext,
) => {
  const contractId = await withTransactionRetry(async (transaction) => {
    const room = (await Room.findByPk(input.roomId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as RoomAttributes | null;

    if (room === null || room.houseId !== houseId) {
      throw appError('ROOM_NOT_FOUND');
    }

    if (room.status === 'maintenance') {
      throw appError('ROOM_NOT_AVAILABLE', {
        message: 'Phòng đang bảo trì nên không thể tạo hợp đồng.',
      });
    }

    const house = (await House.findByPk(houseId, {
      attributes: ['id', 'landlordId', 'name'],
      transaction,
    })) as unknown as HouseRow | null;

    if (house === null) {
      throw appError('HOUSE_NOT_FOUND');
    }

    await ensureLandlordKyc(house.landlordId, transaction);

    const tenant = await findTenantByPhone(input.tenantPhone, transaction);

    const startDate = input.startDate;
    const endDate = input.endDate ?? null;
    assertContractDates(startDate, endDate);

    const monthlyRent = formatMoney(input.monthlyRent ?? room.priceRoom);
    const depositAmount = formatMoney(input.depositAmount ?? room.depositAmount);
    assertContractAmounts(monthlyRent, depositAmount);

    const paymentCycle = input.paymentCycle ?? 1;
    const paymentDueDay = input.paymentDueDay ?? 5;
    assertPaymentTerms(paymentCycle, paymentDueDay);

    const noticeDays = input.noticeDays ?? 30;
    const extras = input.occupants ?? [];

    if (1 + extras.length > room.maxPeople) {
      throw appError('OCCUPANT_LIMIT_EXCEEDED');
    }

    if (extras.some((extra) => extra.userId === tenant.id)) {
      throw appError('VALIDATION_ERROR', {
        details: [
          {
            path: 'occupants',
            message: 'Người thuê đã là người đại diện nên không thể thêm trùng.',
          },
        ],
      });
    }

    await ensureOccupantUsersExist(
      extras.map((extra, index) => ({
        userId: extra.userId,
        path: `occupants.${index}.userId`,
      })),
      transaction,
    );

    const blockingDeposit = await Deposit.count({
      where: {
        roomId: room.id,
        status: { [Op.in]: ['pending', 'held'] },
        userId: { [Op.ne]: tenant.id },
      },
      transaction,
    });

    if (blockingDeposit > 0) {
      throw appError('DEPOSIT_ROOM_ALREADY_HELD');
    }

    const openCount = await Contract.count({
      where: { roomId: room.id, status: { [Op.in]: OPEN_CONTRACT_STATUSES } },
      transaction,
    });

    if (openCount > 0) {
      throw appError('CONTRACT_ROOM_HAS_OPEN_CONTRACT');
    }

    if (
      input.renewedFromContractId !== undefined &&
      input.renewedFromContractId !== null
    ) {
      await assertRenewalSource(
        input.renewedFromContractId,
        room.id,
        transaction,
      );
    }

    let deposit: DepositAttributes | null = null;

    if (input.depositId !== undefined && input.depositId !== null) {
      deposit = (await Deposit.findByPk(input.depositId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      })) as unknown as DepositAttributes | null;

      if (deposit === null) {
        throw appError('DEPOSIT_NOT_FOUND');
      }

      assertDepositLinkable(
        deposit,
        room.id,
        tenant.id,
        null,
        depositAmount,
      );
    }

    const contract = await createWithUniqueGuard(() =>
      Contract.create(
        {
          contractCode: generateBusinessCode('CON'),
          roomId: room.id,
          landlordId: house.landlordId,
          tenantId: tenant.id,
          renewedFromContractId: input.renewedFromContractId ?? null,
          startDate,
          endDate,
          monthlyRent,
          depositAmount,
          paymentCycle,
          paymentDueDay,
          noticeDays,
          status: 'draft',
          signedAt: null,
          terminatedAt: null,
          terminationReason: null,
          contractPdfMediaId: null,
          note: input.note ?? null,
          createdBy: actorId,
        },
        { transaction },
      ),
    );

    const contractRecord = contract.get({ plain: true }) as ContractAttributes;

    await createWithUniqueGuard(() =>
      ContractOccupant.create(
        {
          contractId: contractRecord.id,
          userId: tenant.id,
          fullName: tenant.fullName,
          phone: tenant.phone,
          idCardNumber: null,
          dateOfBirth: null,
          gender: null,
          hometown: null,
          permanentAddress: null,
          idCardFrontMediaId: null,
          idCardBackMediaId: null,
          isRepresentative: true,
          moveInDate: startDate,
          moveOutDate: null,
          residenceStatus: 'not_registered',
          residenceRegisteredAt: null,
        },
        { transaction },
      ),
    );

    for (const extra of extras) {
      const created = await createWithUniqueGuard(() =>
        ContractOccupant.create(
          {
            contractId: contractRecord.id,
            userId: extra.userId ?? null,
            fullName: extra.fullName,
            phone: extra.phone ?? null,
            idCardNumber: extra.idCardNumber ?? null,
            dateOfBirth: extra.dateOfBirth ?? null,
            gender: extra.gender ?? null,
            hometown: extra.hometown ?? null,
            permanentAddress: extra.permanentAddress ?? null,
            idCardFrontMediaId: null,
            idCardBackMediaId: null,
            isRepresentative: false,
            moveInDate: extra.moveInDate ?? startDate,
            moveOutDate: null,
            residenceStatus: extra.residenceStatus ?? 'not_registered',
            residenceRegisteredAt: resolveResidenceDate(
              extra.residenceStatus,
              extra.residenceRegisteredAt,
            ),
          },
          { transaction },
        ),
      );

      const occupantId = (created.get({ plain: true }) as ContractOccupantAttributes)
        .id;

      if (extra.idCardFrontMediaId !== undefined && extra.idCardFrontMediaId !== null) {
        await attachOccupantImage(
          occupantId,
          actorId,
          extra.idCardFrontMediaId,
          'front',
          transaction,
        );
      }

      if (extra.idCardBackMediaId !== undefined && extra.idCardBackMediaId !== null) {
        await attachOccupantImage(
          occupantId,
          actorId,
          extra.idCardBackMediaId,
          'back',
          transaction,
        );
      }
    }

    if (deposit !== null) {
      await Deposit.update(
        { contractId: contractRecord.id },
        { where: { id: deposit.id }, transaction },
      );
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.create',
        entityType: 'contract',
        entityId: contractRecord.id,
        description: `Lập hợp đồng ${contractRecord.contractCode}.`,
        newData: {
          contractCode: contractRecord.contractCode,
          roomId: room.id,
          tenantId: tenant.id,
          startDate,
          endDate,
          monthlyRent,
          depositAmount,
        },
        context,
      },
      { transaction },
    );

    return contractRecord.id;
  });

  return getContractDetail(contractId);
};

export const updateContract = async (
  actorId: number,
  contractId: number,
  input: UpdateContractInput,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const info = (await Contract.findByPk(contractId, {
      attributes: ['id', 'roomId'],
      transaction,
    })) as unknown as RoomRef | null;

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

    let linkedDeposit: DepositAttributes | null = null;

    if (input.depositId !== undefined && input.depositId !== null) {
      linkedDeposit = (await Deposit.findByPk(input.depositId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      })) as unknown as DepositAttributes | null;

      if (linkedDeposit === null) {
        throw appError('DEPOSIT_NOT_FOUND');
      }
    }

    const contract = await lockContract(contractId, transaction);

    if (contract.status !== 'draft') {
      throw appError('CONTRACT_NOT_EDITABLE');
    }

    const previousTenantId = contract.tenantId;
    let tenant: UserRow | null = null;

    if (input.tenantPhone !== undefined) {
      tenant = await findTenantByPhone(input.tenantPhone, transaction);
    }

    const tenantId = tenant?.id ?? contract.tenantId;
    const startDate = input.startDate ?? contract.startDate;
    const endDate =
      input.endDate === undefined ? contract.endDate : input.endDate;
    assertContractDates(startDate, endDate);

    const monthlyRent = formatMoney(input.monthlyRent ?? contract.monthlyRent);
    const depositAmount = formatMoney(
      input.depositAmount ?? contract.depositAmount,
    );
    assertContractAmounts(monthlyRent, depositAmount);

    const paymentCycle = input.paymentCycle ?? contract.paymentCycle;
    const paymentDueDay = input.paymentDueDay ?? contract.paymentDueDay;
    assertPaymentTerms(paymentCycle, paymentDueDay);

    if (input.depositId === null) {
      await Deposit.update(
        { contractId: null },
        { where: { contractId, status: 'held' }, transaction },
      );
    } else if (linkedDeposit !== null) {
      assertDepositLinkable(
        linkedDeposit,
        contract.roomId,
        tenantId,
        contractId,
        depositAmount,
      );

      await Deposit.update(
        { contractId },
        { where: { id: linkedDeposit.id }, transaction },
      );
    } else if (tenantId !== previousTenantId) {
      await Deposit.update(
        { contractId: null },
        { where: { contractId, status: 'held' }, transaction },
      );
    }

    await Contract.update(
      {
        tenantId,
        startDate,
        endDate,
        monthlyRent,
        depositAmount,
        paymentCycle,
        paymentDueDay,
        noticeDays: input.noticeDays ?? contract.noticeDays,
        note: input.note === undefined ? contract.note : input.note,
      },
      { where: { id: contractId }, transaction },
    );

    if (tenant !== null && tenantId !== previousTenantId) {
      const representative = (await ContractOccupant.findOne({
        where: { contractId, isRepresentative: true },
        transaction,
        lock: transaction.LOCK.UPDATE,
      })) as unknown as ContractOccupantAttributes | null;

      if (representative === null) {
        await ContractOccupant.create(
          {
            contractId,
            userId: tenant.id,
            fullName: tenant.fullName,
            phone: tenant.phone,
            idCardNumber: null,
            dateOfBirth: null,
            gender: null,
            hometown: null,
            permanentAddress: null,
            idCardFrontMediaId: null,
            idCardBackMediaId: null,
            isRepresentative: true,
            moveInDate: startDate,
            moveOutDate: null,
            residenceStatus: 'not_registered',
            residenceRegisteredAt: null,
          },
          { transaction },
        );
      } else {
        await ContractOccupant.update(
          {
            userId: tenant.id,
            fullName: tenant.fullName,
            phone: tenant.phone,
          },
          { where: { id: representative.id }, transaction },
        );
      }
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.update',
        entityType: 'contract',
        entityId: contractId,
        description: `Cập nhật hợp đồng ${contract.contractCode}.`,
        oldData: {
          tenantId: previousTenantId,
          startDate: contract.startDate,
          endDate: contract.endDate,
          monthlyRent: contract.monthlyRent,
          depositAmount: contract.depositAmount,
          paymentCycle: contract.paymentCycle,
          paymentDueDay: contract.paymentDueDay,
          noticeDays: contract.noticeDays,
        },
        newData: {
          tenantId,
          startDate,
          endDate,
          monthlyRent,
          depositAmount,
          paymentCycle,
          paymentDueDay,
        },
        context,
      },
      { transaction },
    );
  });

  return getContractDetail(contractId);
};

export const sendContractForSignature = async (
  actorId: number,
  contractId: number,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const contract = await lockContract(contractId, transaction);

    if (contract.status !== 'draft') {
      throw appError('CONTRACT_INVALID_STATE');
    }

    const [updated] = await Contract.update(
      { status: 'pending_signature' },
      { where: { id: contractId, status: 'draft' }, transaction },
    );

    if (updated !== 1) {
      throw appError('CONTRACT_INVALID_STATE');
    }

    await notify(
      contract.tenantId,
      'contract',
      'Hợp đồng đã sẵn sàng để ký',
      `Hợp đồng ${contract.contractCode} đã được gửi để bạn ký.`,
      'contract',
      contract.id,
      ['in_app', 'push'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.send_for_signature',
        entityType: 'contract',
        entityId: contractId,
        description: `Gửi hợp đồng ${contract.contractCode} để ký.`,
        context,
      },
      { transaction },
    );
  });

  return getContractDetail(contractId);
};

export const uploadSignedContract = async (
  actorId: number,
  contractId: number,
  contractPdfMediaId: number,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const contract = await lockContract(contractId, transaction);

    if (contract.status !== 'pending_signature') {
      throw appError('CONTRACT_INVALID_STATE');
    }

    await attachMedia({
      mediaId: contractPdfMediaId,
      actorId,
      purpose: 'contract_pdf',
      transaction,
      attach: async (media) => {
        await Contract.update(
          { contractPdfMediaId: media.id },
          { where: { id: contractId }, transaction },
        );
      },
    });

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.upload_signed',
        entityType: 'contract',
        entityId: contractId,
        description: `Tải lên bản hợp đồng đã ký ${contract.contractCode}.`,
        newData: { contractPdfMediaId },
        context,
      },
      { transaction },
    );
  });

  return getContractDetail(contractId);
};

export const activateContract = async (
  actorId: number,
  contractId: number,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const info = (await Contract.findByPk(contractId, {
      attributes: ['id', 'roomId', 'tenantId', 'depositAmount'],
      transaction,
    })) as unknown as {
      id: number;
      roomId: number;
      tenantId: number;
      depositAmount: string;
    } | null;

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

    if (room.status === 'maintenance') {
      throw appError('ROOM_NOT_AVAILABLE', {
        message: 'Phòng đang bảo trì nên không thể kích hoạt hợp đồng.',
      });
    }

    const otherOpenContract = await Contract.count({
      where: {
        roomId: room.id,
        id: { [Op.ne]: contractId },
        status: { [Op.in]: OPEN_CONTRACT_STATUSES },
      },
      transaction,
    });

    if (otherOpenContract > 0) {
      throw appError('CONTRACT_ROOM_HAS_OPEN_CONTRACT');
    }

    const blockingDeposit = await Deposit.count({
      where: {
        roomId: room.id,
        status: { [Op.in]: ['pending', 'held'] },
        userId: { [Op.ne]: info.tenantId },
      },
      transaction,
    });

    if (blockingDeposit > 0) {
      throw appError('DEPOSIT_ROOM_ALREADY_HELD');
    }

    const requiresDeposit = toMoney(info.depositAmount).greaterThan(0);
    const depositWhere: WhereOptions = requiresDeposit
      ? {
          roomId: room.id,
          userId: info.tenantId,
          status: 'held',
          [Op.or]: [{ contractId }, { contractId: null }],
        }
      : { contractId, status: 'held' };

    const heldDeposits = (await Deposit.findAll({
      where: depositWhere,
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as DepositAttributes[];

    const contract = await lockContract(contractId, transaction);

    if (contract.status !== 'pending_signature') {
      throw appError('CONTRACT_INVALID_STATE');
    }

    if (contract.contractPdfMediaId === null) {
      throw appError('CONTRACT_SIGNED_FILE_REQUIRED');
    }

    const occupants = (await ContractOccupant.findAll({
      where: { contractId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as ContractOccupantAttributes[];

    const activeOccupants = occupants.filter(
      (occupant) => occupant.moveOutDate === null,
    );
    const representatives = activeOccupants.filter(
      (occupant) => occupant.isRepresentative,
    );

    if (representatives.length === 0) {
      throw appError('OCCUPANT_REPRESENTATIVE_REQUIRED');
    }

    if (representatives.length > 1) {
      throw appError('OCCUPANT_REPRESENTATIVE_CONFLICT');
    }

    if (activeOccupants.length > room.maxPeople) {
      throw appError('OCCUPANT_LIMIT_EXCEEDED');
    }

    if (requiresDeposit && heldDeposits.length === 0) {
      throw appError('CONTRACT_DEPOSIT_NOT_HELD');
    }

    for (const deposit of heldDeposits) {
      if (deposit.roomId !== room.id || deposit.userId !== contract.tenantId) {
        throw appError('CONTRACT_DEPOSIT_MISMATCH');
      }
    }

    const depositsToConvert = requiresDeposit
      ? heldDeposits.filter((deposit) =>
          moneyEquals(deposit.amount, info.depositAmount),
        )
      : heldDeposits;

    if (requiresDeposit && depositsToConvert.length === 0) {
      throw appError('CONTRACT_DEPOSIT_MISMATCH', {
        message: 'Số tiền cọc không khớp với hợp đồng.',
      });
    }

    const [activated] = await Contract.update(
      { status: 'active', signedAt: new Date() },
      { where: { id: contractId, status: 'pending_signature' }, transaction },
    );

    if (activated !== 1) {
      throw appError('CONTRACT_INVALID_STATE');
    }

    for (const deposit of depositsToConvert) {
      await Deposit.update(
        { status: 'converted', contractId },
        { where: { id: deposit.id }, transaction },
      );
    }

    await Room.update(
      {
        currentPeople: activeOccupants.length,
        status: activeOccupants.length >= room.maxPeople ? 'full' : 'partially_rented',
        version: room.version + 1,
      },
      { where: { id: room.id }, transaction },
    );

    await notify(
      contract.tenantId,
      'contract',
      'Hợp đồng đã có hiệu lực',
      `Hợp đồng ${contract.contractCode} đã được kích hoạt.`,
      'contract',
      contract.id,
      ['in_app', 'push'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.activate',
        entityType: 'contract',
        entityId: contractId,
        description: `Kích hoạt hợp đồng ${contract.contractCode}.`,
        newData: { currentPeople: activeOccupants.length },
        context,
      },
      { transaction },
    );
  });

  return getContractDetail(contractId);
};

export const cancelContract = async (
  actorId: number,
  contractId: number,
  terminationReason: string | null,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const info = (await Contract.findByPk(contractId, {
      attributes: ['id', 'roomId'],
      transaction,
    })) as unknown as RoomRef | null;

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

    const heldDeposits = (await Deposit.findAll({
      where: { contractId, status: 'held' },
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as DepositAttributes[];

    const contract = await lockContract(contractId, transaction);

    if (contract.status !== 'draft' && contract.status !== 'pending_signature') {
      throw appError('CONTRACT_INVALID_STATE');
    }

    const [canceled] = await Contract.update(
      {
        status: 'terminated',
        terminatedAt: new Date(),
        terminationReason,
      },
      {
        where: {
          id: contractId,
          status: { [Op.in]: ['draft', 'pending_signature'] },
        },
        transaction,
      },
    );

    if (canceled !== 1) {
      throw appError('CONTRACT_INVALID_STATE');
    }

    for (const deposit of heldDeposits) {
      await Deposit.update(
        { contractId: null },
        { where: { id: deposit.id }, transaction },
      );
    }

    if (room.status === 'reserved') {
      const openContracts = await Contract.count({
        where: {
          roomId: room.id,
          status: { [Op.in]: OPEN_CONTRACT_STATUSES },
        },
        transaction,
      });
      const activeDeposits = await Deposit.count({
        where: { roomId: room.id, status: { [Op.in]: ['pending', 'held'] } },
        transaction,
      });

      if (openContracts === 0 && activeDeposits === 0) {
        await Room.update(
          { status: 'available', version: room.version + 1 },
          { where: { id: room.id }, transaction },
        );
      }
    }

    await notify(
      contract.tenantId,
      'contract',
      'Hợp đồng đã bị hủy',
      `Hợp đồng ${contract.contractCode} đã bị hủy.`,
      'contract',
      contract.id,
      ['in_app', 'push'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.cancel',
        entityType: 'contract',
        entityId: contractId,
        description: `Hủy hợp đồng ${contract.contractCode}.`,
        newData: { terminationReason },
        context,
      },
      { transaction },
    );
  });

  return getContractDetail(contractId);
};

export const finishContract = async (
  actorId: number,
  contractId: number,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const { contract, room } = await lockContractAndRoom(contractId, transaction);

    if (contract.status !== 'active') {
      throw appError('CONTRACT_INVALID_STATE');
    }

    await requireContractSettlementStatus(
      contractId,
      ['confirmed', 'completed'],
      transaction,
    );

    const [updated] = await Contract.update(
      { status: 'finished' },
      { where: { id: contractId, status: 'active' }, transaction },
    );

    if (updated !== 1) {
      throw appError('CONTRACT_INVALID_STATE');
    }

    await releaseRoomAfterContractEnd(room, contractId, transaction);

    await notify(
      contract.tenantId,
      'contract',
      'Hợp đồng đã kết thúc',
      `Hợp đồng ${contract.contractCode} đã kết thúc.`,
      'contract',
      contract.id,
      ['in_app', 'push'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.finish',
        entityType: 'contract',
        entityId: contractId,
        description: `Kết thúc hợp đồng ${contract.contractCode}.`,
        newData: { status: 'finished' },
        context,
      },
      { transaction },
    );
  });

  return getContractDetail(contractId);
};

export const terminateContract = async (
  actorId: number,
  contractId: number,
  terminationReason: string | null,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const { contract, room } = await lockContractAndRoom(contractId, transaction);

    if (contract.status !== 'active') {
      throw appError('CONTRACT_INVALID_STATE');
    }

    await requireContractSettlementStatus(
      contractId,
      ['confirmed', 'completed'],
      transaction,
    );

    const [updated] = await Contract.update(
      {
        status: 'terminated',
        terminatedAt: new Date(),
        terminationReason,
      },
      { where: { id: contractId, status: 'active' }, transaction },
    );

    if (updated !== 1) {
      throw appError('CONTRACT_INVALID_STATE');
    }

    await releaseRoomAfterContractEnd(room, contractId, transaction);

    await notify(
      contract.tenantId,
      'contract',
      'Hợp đồng đã chấm dứt',
      `Hợp đồng ${contract.contractCode} đã chấm dứt.`,
      'contract',
      contract.id,
      ['in_app', 'push'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.terminate',
        entityType: 'contract',
        entityId: contractId,
        description: `Chấm dứt hợp đồng ${contract.contractCode}.`,
        newData: { terminationReason },
        context,
      },
      { transaction },
    );
  });

  return getContractDetail(contractId);
};

export const liquidateContract = async (
  actorId: number,
  contractId: number,
  note: string | null,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const { contract, room } = await lockContractAndRoom(contractId, transaction);

    if (contract.status !== 'finished' && contract.status !== 'terminated') {
      throw appError('CONTRACT_INVALID_STATE');
    }

    await requireContractSettlementStatus(contractId, ['completed'], transaction);

    const [updated] = await Contract.update(
      { status: 'liquidated' },
      {
        where: {
          id: contractId,
          status: { [Op.in]: ['finished', 'terminated'] },
        },
        transaction,
      },
    );

    if (updated !== 1) {
      throw appError('CONTRACT_INVALID_STATE');
    }

    await releaseRoomAfterContractEnd(room, contractId, transaction);

    await notify(
      contract.tenantId,
      'contract',
      'Hợp đồng đã thanh lý',
      `Hợp đồng ${contract.contractCode} đã được thanh lý.`,
      'contract',
      contract.id,
      ['in_app', 'push'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.liquidate',
        entityType: 'contract',
        entityId: contractId,
        description: `Thanh lý hợp đồng ${contract.contractCode}.`,
        newData: { note },
        context,
      },
      { transaction },
    );
  });

  return getContractDetail(contractId);
};

export const expireContracts = async (now = new Date()): Promise<number> => {
  const today = dateOnlyInVietnam(now);
  const candidates = (await Contract.findAll({
    where: { status: 'active', endDate: { [Op.ne]: null } },
    attributes: ['id'],
    order: [['endDate', 'ASC']],
    limit: CONTRACT_EXPIRY_BATCH_SIZE,
  })) as unknown as { id: number }[];

  let finished = 0;

  for (const row of candidates) {
    try {
      const didFinish = await withTransactionRetry(async (transaction) => {
        const { contract, room } = await lockContractAndRoom(
          row.id,
          transaction,
        );

        if (contract.status !== 'active' || contract.endDate === null) {
          return false;
        }

        const remainingDays = daysBetweenDateOnly(today, contract.endDate);

        if (remainingDays < 0) {
          const settlement = (await ContractSettlement.findOne({
            where: { contractId: contract.id },
            attributes: ['id', 'status'],
            transaction,
          })) as unknown as { id: number; status: string } | null;

          if (
            settlement === null ||
            !['confirmed', 'completed'].includes(settlement.status)
          ) {
            return false;
          }

          const [updated] = await Contract.update(
            { status: 'finished' },
            { where: { id: contract.id, status: 'active' }, transaction },
          );

          if (updated !== 1) {
            return false;
          }

          await releaseRoomAfterContractEnd(room, contract.id, transaction);

          await notify(
            contract.tenantId,
            'contract',
            'Hợp đồng đã kết thúc',
            `Hợp đồng ${contract.contractCode} đã hết hạn.`,
            'contract',
            contract.id,
            ['in_app', 'push'],
            { transaction },
          );

          await notifyHouseMembers(
            {
              houseId: room.houseId,
              type: 'contract',
              title: 'Hợp đồng đã kết thúc',
              message: `Hợp đồng ${contract.contractCode} đã hết hạn.`,
              relatedType: 'contract',
              relatedId: contract.id,
            },
            { transaction },
          );

          await recordActivity(
            {
              userId: null,
              actionType: 'contract.expire',
              entityType: 'contract',
              entityId: contract.id,
              description: `Tự động kết thúc hợp đồng ${contract.contractCode}.`,
              newData: { endDate: contract.endDate },
            },
            { transaction },
          );

          return true;
        }

        if (remainingDays <= contract.noticeDays) {
          const message = `Hợp đồng ${contract.contractCode} sẽ hết hạn sau ${remainingDays} ngày.`;

          await notify(
            contract.tenantId,
            'contract',
            'Hợp đồng sắp hết hạn',
            message,
            'contract',
            contract.id,
            ['in_app', 'push'],
            { transaction, dedupePerDay: true },
          );

          await notifyHouseMembers(
            {
              houseId: room.houseId,
              type: 'contract',
              title: 'Hợp đồng sắp hết hạn',
              message,
              relatedType: 'contract',
              relatedId: contract.id,
            },
            { transaction, dedupePerDay: true },
          );
        }

        return false;
      });

      if (didFinish) {
        finished += 1;
      }
    } catch {
      logger.error('contract_expiry_failed', {
        operation: 'contract_expiry',
        reason: 'item_error',
      });
    }
  }

  return finished;
};

let contractExpiryTimer: NodeJS.Timeout | undefined;

const runContractExpiryJob = (): void => {
  void expireContracts().catch(() => {
    logger.error('contract_expiry_failed', {
      operation: 'contract_expiry',
      reason: 'job_error',
    });
  });
};

export const startContractExpiryJob = (): void => {
  if (contractExpiryTimer !== undefined) {
    return;
  }

  contractExpiryTimer = setInterval(
    runContractExpiryJob,
    CONTRACT_EXPIRY_INTERVAL_MS,
  );
  contractExpiryTimer.unref();
};

export const stopContractExpiryJob = (): void => {
  if (contractExpiryTimer !== undefined) {
    clearInterval(contractExpiryTimer);
    contractExpiryTimer = undefined;
  }
};

export const extendContract = async (
  actorId: number,
  contractId: number,
  input: ExtendContractInput,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const contract = await lockContract(contractId, transaction);

    if (contract.status !== 'active') {
      throw appError('CONTRACT_INVALID_STATE');
    }

    if (input.endDate <= contract.startDate) {
      throw appError('CONTRACT_EXTEND_INVALID');
    }

    if (contract.endDate !== null && input.endDate <= contract.endDate) {
      throw appError('CONTRACT_EXTEND_INVALID', {
        message: 'Ngày kết thúc mới phải sau ngày kết thúc hiện tại.',
      });
    }

    if (input.newRent !== undefined) {
      if (!toMoney(input.newRent).greaterThan(0)) {
        throw appError('RENT_CHANGE_INVALID');
      }

      if (
        input.effectiveFrom === undefined ||
        input.effectiveFrom < contract.startDate
      ) {
        throw appError('RENT_CHANGE_INVALID');
      }

      await createWithUniqueGuard(() =>
        ContractRentChange.create(
          {
            contractId,
            newRent: formatMoney(input.newRent as string),
            effectiveFrom: input.effectiveFrom as string,
            reason: input.reason ?? null,
            createdBy: actorId,
          },
          { transaction },
        ),
      );
    }

    await Contract.update(
      { endDate: input.endDate },
      { where: { id: contractId }, transaction },
    );

    await notify(
      contract.tenantId,
      'contract',
      'Hợp đồng được gia hạn',
      `Hợp đồng ${contract.contractCode} đã được gia hạn đến ${input.endDate}.`,
      'contract',
      contract.id,
      ['in_app', 'push'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.extend',
        entityType: 'contract',
        entityId: contractId,
        description: `Gia hạn hợp đồng ${contract.contractCode}.`,
        oldData: { endDate: contract.endDate },
        newData: {
          endDate: input.endDate,
          newRent: input.newRent ?? null,
          effectiveFrom: input.effectiveFrom ?? null,
        },
        context,
      },
      { transaction },
    );
  });

  return getContractDetail(contractId);
};

export const listOccupants = async (
  contractId: number,
  viewer?: ContractViewer,
) => {
  const row = await repository.findContractRow(contractId);

  if (row === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  const canViewAll =
    viewer === undefined ? true : canViewAllOccupantData(viewer, row);

  return (await listOccupantRows(contractId)).map((occupant) =>
    mapOccupant(
      occupant,
      canViewAll ||
        (viewer !== undefined && occupant.userId === viewer.userId),
    ),
  );
};

export const addOccupant = async (
  actorId: number,
  contractId: number,
  input: AddOccupantInput,
  context: RequestContext,
) => {
  const occupantId = await withTransactionRetry(async (transaction) => {
    const { contract, room } = await lockContractAndRoom(
      contractId,
      transaction,
    );
    ensureContractMutable(contract);

    const makeRepresentative = input.isRepresentative ?? false;

    let linkedUserId = input.userId ?? null;
    if (input.userId === undefined && input.phone !== null && input.phone !== undefined) {
      const normalized = normalizeVietnamesePhone(input.phone);
      if (normalized.ok) {
        const linkedUser = (await User.findOne({
          where: { phone: normalized.value },
          attributes: ['id'],
          transaction,
        })) as unknown as { id: number } | null;
        if (linkedUser !== null) {
          linkedUserId = linkedUser.id;
        }
      }
    }

    await ensureOccupantUsersExist(
      [{ userId: linkedUserId, path: 'userId' }],
      transaction,
    );

    if (linkedUserId !== null) {
      const existingLinkedOccupant = await ContractOccupant.count({
        where: { contractId, userId: linkedUserId, moveOutDate: null },
        transaction,
      });

      if (existingLinkedOccupant > 0) {
        throw appError('VALIDATION_ERROR', {
          details: [
            {
              path: 'phone',
              message: 'Tài khoản này đã là người ở đang hoạt động trong hợp đồng.',
            },
          ],
        });
      }
    }

    if (makeRepresentative && linkedUserId === null) {
      throw appError('OCCUPANT_REPRESENTATIVE_REQUIRED', {
        message: 'Người đại diện phải có tài khoản người dùng.',
      });
    }

    if (makeRepresentative) {
      const existingRepresentative = await ContractOccupant.count({
        where: { contractId, isRepresentative: true, moveOutDate: null },
        transaction,
      });

      if (existingRepresentative > 0) {
        throw appError('OCCUPANT_REPRESENTATIVE_CONFLICT');
      }
    }

    const activeCount = await ContractOccupant.count({
      where: { contractId, moveOutDate: null },
      transaction,
    });

    if (activeCount >= room.maxPeople) {
      throw appError('OCCUPANT_LIMIT_EXCEEDED');
    }

    const created = await createWithUniqueGuard(() =>
      ContractOccupant.create(
        {
          contractId,
          userId: linkedUserId,
          fullName: input.fullName,
          phone: input.phone ?? null,
          idCardNumber: input.idCardNumber ?? null,
          dateOfBirth: input.dateOfBirth ?? null,
          gender: input.gender ?? null,
          hometown: input.hometown ?? null,
          permanentAddress: input.permanentAddress ?? null,
          idCardFrontMediaId: null,
          idCardBackMediaId: null,
          isRepresentative: makeRepresentative,
          moveInDate: input.moveInDate ?? contract.startDate,
          moveOutDate: null,
          residenceStatus: input.residenceStatus ?? 'not_registered',
          residenceRegisteredAt: resolveResidenceDate(
            input.residenceStatus,
            input.residenceRegisteredAt,
          ),
        },
        { transaction },
      ),
    );

    const occupant = created.get({ plain: true }) as ContractOccupantAttributes;

    if (input.idCardFrontMediaId !== undefined && input.idCardFrontMediaId !== null) {
      await attachOccupantImage(
        occupant.id,
        actorId,
        input.idCardFrontMediaId,
        'front',
        transaction,
      );
    }

    if (input.idCardBackMediaId !== undefined && input.idCardBackMediaId !== null) {
      await attachOccupantImage(
        occupant.id,
        actorId,
        input.idCardBackMediaId,
        'back',
        transaction,
      );
    }

    if (makeRepresentative && linkedUserId !== null) {
      await Contract.update(
        { tenantId: linkedUserId },
        { where: { id: contractId }, transaction },
      );
    }

    if (linkedUserId !== null) {
      await RentalRequest.update(
        { status: 'completed', handledAt: new Date() },
        {
          where: {
            userId: linkedUserId,
            roomId: room.id,
            status: { [Op.in]: ['pending', 'confirmed', 'viewed', 'no_show'] },
          },
          transaction,
        },
      );
    }

    if (contract.status === 'active') {
      await syncRoomPeople(contract, room, transaction);
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.occupant_add',
        entityType: 'contract',
        entityId: contractId,
        description: `Thêm người ở ${occupant.fullName}.`,
        newData: { occupantId: occupant.id, fullName: occupant.fullName },
        context,
      },
      { transaction },
    );

    return occupant.id;
  });

  const occupants = await listOccupantRows(contractId);
  const created = occupants.find((occupant) => occupant.id === occupantId);

  return created === undefined ? null : mapOccupant(created, true);
};

export const acceptRentalRequestAsOccupant = async (
  actorId: number,
  requestId: number,
  context: RequestContext,
) => {
  return withTransactionRetry(async (transaction) => {
    const requestRef = (await RentalRequest.findByPk(requestId, {
      attributes: ['id', 'userId', 'roomId'],
      transaction,
    })) as unknown as { id: number; userId: number; roomId: number } | null;

    if (requestRef === null) {
      throw appError('RENTAL_REQUEST_NOT_FOUND');
    }

    const room = (await Room.findByPk(requestRef.roomId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as RoomAttributes | null;

    if (room === null) {
      throw appError('ROOM_NOT_FOUND');
    }

    const contractRef = (await Contract.findOne({
      where: { roomId: room.id, status: 'active' },
      attributes: ['id'],
      order: [['id', 'ASC']],
      transaction,
    })) as unknown as { id: number } | null;

    if (contractRef === null) {
      throw appError('CONTRACT_NOT_FOUND', {
        message: 'Phòng chưa có hợp đồng đang hiệu lực.',
      });
    }

    const contract = await lockContract(contractRef.id, transaction);
    ensureContractMutable(contract);

    if (contract.status !== 'active' || contract.roomId !== room.id) {
      throw appError('CONTRACT_INVALID_STATE');
    }

    const request = (await RentalRequest.findByPk(requestId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as RentalRequestAttributes | null;

    if (request === null) {
      throw appError('RENTAL_REQUEST_NOT_FOUND');
    }

    if (request.roomId !== room.id) {
      throw appError('RENTAL_REQUEST_INVALID_STATE');
    }

    const user = (await User.findByPk(request.userId, {
      attributes: ['id', 'fullName', 'phone'],
      transaction,
    })) as unknown as UserRow | null;

    if (user === null) {
      throw appError('USER_NOT_FOUND');
    }

    const existingOccupant = (await ContractOccupant.findOne({
      where: { contractId: contract.id, userId: user.id, moveOutDate: null },
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as ContractOccupantAttributes | null;

    if (request.status === 'completed' && existingOccupant !== null) {
      return {
        contractId: contract.id,
        occupant: mapOccupant(existingOccupant, true),
        rentalRequest: { id: request.id, status: 'completed' as const },
      };
    }

    if (request.status !== 'viewed') {
      throw appError('RENTAL_REQUEST_INVALID_STATE');
    }

    let occupantRow: ContractOccupantAttributes;

    if (existingOccupant !== null) {
      occupantRow = existingOccupant;
    } else {
      const activeCount = await ContractOccupant.count({
        where: { contractId: contract.id, moveOutDate: null },
        transaction,
      });

      if (activeCount >= room.maxPeople) {
        throw appError('OCCUPANT_LIMIT_EXCEEDED');
      }

      const created = await createWithUniqueGuard(() =>
        ContractOccupant.create(
          {
            contractId: contract.id,
            userId: user.id,
            fullName: user.fullName,
            phone: user.phone,
            idCardNumber: null,
            dateOfBirth: null,
            gender: null,
            hometown: null,
            permanentAddress: null,
            idCardFrontMediaId: null,
            idCardBackMediaId: null,
            isRepresentative: false,
            moveInDate: contract.startDate,
            moveOutDate: null,
            residenceStatus: 'not_registered',
            residenceRegisteredAt: null,
          },
          { transaction },
        ),
      );

      occupantRow = created.get({ plain: true }) as ContractOccupantAttributes;
      await syncRoomPeople(contract, room, transaction);
    }

    await RentalRequest.update(
      { status: 'completed', handledBy: actorId, handledAt: new Date() },
      {
        where: {
          userId: user.id,
          roomId: room.id,
          status: { [Op.in]: ['pending', 'confirmed', 'viewed', 'no_show'] },
        },
        transaction,
      },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'rental_request.accept_occupant',
        entityType: 'rental_request',
        entityId: request.id,
        description: `Chấp nhận lịch xem phòng và thêm ${occupantRow.fullName} làm người ở.`,
        oldData: { status: request.status },
        newData: {
          status: 'completed',
          contractId: contract.id,
          occupantId: occupantRow.id,
        },
        context,
      },
      { transaction },
    );

    await notify(
      user.id,
      'request',
      'Yêu cầu xem phòng đã được chấp nhận',
      `Chủ trọ đã thêm bạn làm người ở cho phòng ${room.roomNumber}.`,
      'rental_request',
      request.id,
      ['in_app', 'push'],
      { transaction },
    );

    return {
      contractId: contract.id,
      occupant: mapOccupant(occupantRow, true),
      rentalRequest: { id: request.id, status: 'completed' as const },
    };
  });
};

export const updateOccupant = async (
  actorId: number,
  contractId: number,
  occupantId: number,
  input: UpdateOccupantInput,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const { contract, room } = await lockContractAndRoom(
      contractId,
      transaction,
    );
    ensureContractMutable(contract);

    const occupant = (await ContractOccupant.findOne({
      where: { id: occupantId, contractId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as ContractOccupantAttributes | null;

    if (occupant === null) {
      throw appError('OCCUPANT_NOT_FOUND');
    }

    if (
      input.isRepresentative === false &&
      occupant.isRepresentative &&
      occupant.moveOutDate === null
    ) {
      throw appError('OCCUPANT_REPRESENTATIVE_REQUIRED', {
        message:
          'Không thể bỏ vai trò đại diện. Hãy chuyển vai trò cho người ở khác trước.',
      });
    }

    if (input.isRepresentative === true) {
      if (occupant.moveOutDate !== null) {
        throw appError('CONTRACT_INVALID_STATE', {
          message: 'Người ở đã rời đi không thể làm đại diện.',
        });
      }

      if (occupant.userId === null) {
        throw appError('OCCUPANT_REPRESENTATIVE_REQUIRED', {
          message: 'Người đại diện phải có tài khoản người dùng.',
        });
      }

      const otherRepresentative = await ContractOccupant.count({
        where: {
          contractId,
          isRepresentative: true,
          moveOutDate: null,
          id: { [Op.ne]: occupant.id },
        },
        transaction,
      });

      if (otherRepresentative > 0) {
        throw appError('OCCUPANT_REPRESENTATIVE_CONFLICT');
      }
    }

    await ContractOccupant.update(
      {
        fullName: input.fullName ?? occupant.fullName,
        phone: input.phone === undefined ? occupant.phone : input.phone,
        idCardNumber:
          input.idCardNumber === undefined
            ? occupant.idCardNumber
            : input.idCardNumber,
        dateOfBirth:
          input.dateOfBirth === undefined ? occupant.dateOfBirth : input.dateOfBirth,
        gender: input.gender === undefined ? occupant.gender : input.gender,
        hometown:
          input.hometown === undefined ? occupant.hometown : input.hometown,
        permanentAddress:
          input.permanentAddress === undefined
            ? occupant.permanentAddress
            : input.permanentAddress,
        moveInDate:
          input.moveInDate === undefined ? occupant.moveInDate : input.moveInDate,
        isRepresentative:
          input.isRepresentative === undefined
            ? occupant.isRepresentative
            : input.isRepresentative,
      },
      { where: { id: occupant.id }, transaction },
    );

    if (input.isRepresentative === true && occupant.userId !== null) {
      await Contract.update(
        { tenantId: occupant.userId },
        { where: { id: contractId }, transaction },
      );
    }

    if (input.idCardFrontMediaId !== undefined && input.idCardFrontMediaId !== null) {
      await attachOccupantImage(
        occupant.id,
        actorId,
        input.idCardFrontMediaId,
        'front',
        transaction,
      );
    }

    if (input.idCardBackMediaId !== undefined && input.idCardBackMediaId !== null) {
      await attachOccupantImage(
        occupant.id,
        actorId,
        input.idCardBackMediaId,
        'back',
        transaction,
      );
    }

    if (contract.status === 'active') {
      await syncRoomPeople(contract, room, transaction);
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.occupant_update',
        entityType: 'contract',
        entityId: contractId,
        description: `Cập nhật người ở ${occupant.fullName}.`,
        newData: { occupantId: occupant.id },
        context,
      },
      { transaction },
    );
  });

  const occupants = await listOccupantRows(contractId);
  const updated = occupants.find((occupant) => occupant.id === occupantId);

  return updated === undefined ? null : mapOccupant(updated, true);
};

export const moveOutOccupant = async (
  actorId: number,
  contractId: number,
  occupantId: number,
  input: MoveOutOccupantInput,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const { contract, room } = await lockContractAndRoom(
      contractId,
      transaction,
    );
    ensureContractMutable(contract);

    const occupant = (await ContractOccupant.findOne({
      where: { id: occupantId, contractId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as ContractOccupantAttributes | null;

    if (occupant === null) {
      throw appError('OCCUPANT_NOT_FOUND');
    }

    if (occupant.moveOutDate !== null) {
      return;
    }

    if (
      input.moveOutDate < contract.startDate ||
      (occupant.moveInDate !== null && input.moveOutDate < occupant.moveInDate)
    ) {
      throw appError('OCCUPANT_DATES_INVALID');
    }

    if (occupant.isRepresentative) {
      const newRepresentativeId = input.newRepresentativeOccupantId;

      if (newRepresentativeId === undefined) {
        throw appError('OCCUPANT_REPRESENTATIVE_REQUIRED');
      }

      const newRepresentative = (await ContractOccupant.findOne({
        where: {
          id: newRepresentativeId,
          contractId,
          moveOutDate: null,
        },
        transaction,
        lock: transaction.LOCK.UPDATE,
      })) as unknown as ContractOccupantAttributes | null;

      if (
        newRepresentative === null ||
        newRepresentative.id === occupant.id
      ) {
        throw appError('OCCUPANT_REPRESENTATIVE_REQUIRED');
      }

      if (newRepresentative.userId === null) {
        throw appError('OCCUPANT_REPRESENTATIVE_REQUIRED', {
          message: 'Người đại diện mới phải có tài khoản người dùng.',
        });
      }

      await ContractOccupant.update(
        { isRepresentative: false, moveOutDate: input.moveOutDate },
        { where: { id: occupant.id }, transaction },
      );

      await ContractOccupant.update(
        { isRepresentative: true },
        { where: { id: newRepresentative.id }, transaction },
      );

      await Contract.update(
        { tenantId: newRepresentative.userId },
        { where: { id: contractId }, transaction },
      );
    } else {
      await ContractOccupant.update(
        { moveOutDate: input.moveOutDate },
        { where: { id: occupant.id }, transaction },
      );
    }

    if (contract.status === 'active') {
      await syncRoomPeople(contract, room, transaction);
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.occupant_move_out',
        entityType: 'contract',
        entityId: contractId,
        description: `Ghi nhận ${occupant.fullName} rời đi.`,
        newData: {
          occupantId: occupant.id,
          moveOutDate: input.moveOutDate,
          newRepresentativeOccupantId:
            input.newRepresentativeOccupantId ?? null,
        },
        context,
      },
      { transaction },
    );
  });

  const occupants = await listOccupantRows(contractId);
  const updated = occupants.find((occupant) => occupant.id === occupantId);

  return updated === undefined ? null : mapOccupant(updated, true);
};

export const updateOccupantResidence = async (
  actorId: number,
  contractId: number,
  occupantId: number,
  input: UpdateOccupantResidenceInput,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const occupant = (await ContractOccupant.findOne({
      where: { id: occupantId, contractId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as ContractOccupantAttributes | null;

    if (occupant === null) {
      throw appError('OCCUPANT_NOT_FOUND');
    }

    const registeredAt =
      input.residenceStatus === 'not_registered'
        ? null
        : input.residenceRegisteredAt === undefined
          ? (occupant.residenceRegisteredAt ?? todayDateOnly())
          : input.residenceRegisteredAt;

    await ContractOccupant.update(
      {
        residenceStatus: input.residenceStatus,
        residenceRegisteredAt: registeredAt,
      },
      { where: { id: occupant.id }, transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.occupant_residence',
        entityType: 'contract',
        entityId: contractId,
        description: `Cập nhật tạm trú cho ${occupant.fullName}.`,
        newData: {
          occupantId: occupant.id,
          residenceStatus: input.residenceStatus,
          residenceRegisteredAt: registeredAt,
        },
        context,
      },
      { transaction },
    );
  });

  const occupants = await listOccupantRows(contractId);
  const updated = occupants.find((occupant) => occupant.id === occupantId);

  return updated === undefined ? null : mapOccupant(updated, true);
};

export const listRentChanges = async (contractId: number) => {
  const contract = (await Contract.findByPk(contractId, {
    attributes: ['id'],
  })) as unknown as { id: number } | null;

  if (contract === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  return (await listRentChangeRows(contractId)).map(mapRentChange);
};

export const createRentChange = async (
  actorId: number,
  contractId: number,
  input: CreateRentChangeInput,
  context: RequestContext,
) => {
  const changeId = await withTransactionRetry(async (transaction) => {
    const contract = await lockContract(contractId, transaction);

    if (contract.status !== 'active') {
      throw appError('CONTRACT_INVALID_STATE');
    }

    if (!toMoney(input.newRent).greaterThan(0)) {
      throw appError('RENT_CHANGE_INVALID');
    }

    if (input.effectiveFrom < contract.startDate) {
      throw appError('RENT_CHANGE_INVALID');
    }

    const change = await createWithUniqueGuard(() =>
      ContractRentChange.create(
        {
          contractId,
          newRent: formatMoney(input.newRent),
          effectiveFrom: input.effectiveFrom,
          reason: input.reason ?? null,
          createdBy: actorId,
        },
        { transaction },
      ),
    );

    const plain = change.get({ plain: true }) as ContractRentChangeAttributes;

    await notify(
      contract.tenantId,
      'contract',
      'Giá thuê thay đổi',
      `Hợp đồng ${contract.contractCode} áp dụng giá thuê mới từ ${input.effectiveFrom}.`,
      'contract',
      contract.id,
      ['in_app', 'push'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.rent_change',
        entityType: 'contract',
        entityId: contractId,
        description: `Ghi nhận thay đổi giá thuê hợp đồng ${contract.contractCode}.`,
        newData: {
          newRent: input.newRent,
          effectiveFrom: input.effectiveFrom,
        },
        context,
      },
      { transaction },
    );

    return plain.id;
  });

  const changes = await listRentChangeRows(contractId);
  const created = changes.find((change) => change.id === changeId);

  return created === undefined ? null : mapRentChange(created);
};

const normalizeHandoverItems = async (
  room: RoomAttributes,
  input: CreateHandoverInput,
  transaction: Transaction,
) => {
  const provided = input.items ?? [];

  if (provided.length === 0) {
    const assets = (await RoomAsset.findAll({
      where: { roomId: room.id },
      order: [['id', 'ASC']],
      transaction,
    })) as unknown as AssetRow[];

    return assets.map((asset) => ({
      roomAssetId: asset.id,
      itemName: asset.name,
      conditionStatus: asset.conditionStatus,
      note: asset.note,
      photoMediaId: null,
    }));
  }

  const normalized: {
    roomAssetId: number | null;
    itemName: string;
    conditionStatus: AssetConditionStatus;
    note: string | null;
    photoMediaId: number | null;
  }[] = [];

  for (const item of provided) {
    if (item.roomAssetId !== undefined && item.roomAssetId !== null) {
      const asset = (await RoomAsset.findOne({
        where: { id: item.roomAssetId, roomId: room.id },
        attributes: ['id', 'name', 'conditionStatus', 'note'],
        transaction,
      })) as unknown as AssetRow | null;

      if (asset === null) {
        throw appError('ASSET_NOT_FOUND');
      }

      normalized.push({
        roomAssetId: asset.id,
        itemName: item.itemName ?? asset.name,
        conditionStatus: item.conditionStatus ?? asset.conditionStatus,
        note: item.note ?? null,
        photoMediaId: item.photoMediaId ?? null,
      });
    } else {
      normalized.push({
        roomAssetId: null,
        itemName: item.itemName as string,
        conditionStatus: item.conditionStatus ?? 'good',
        note: item.note ?? null,
        photoMediaId: item.photoMediaId ?? null,
      });
    }
  }

  return normalized;
};

export const listHandovers = async (contractId: number) => {
  const contract = (await Contract.findByPk(contractId, {
    attributes: ['id'],
  })) as unknown as { id: number } | null;

  if (contract === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  return buildHandovers(contractId);
};

export const createHandover = async (
  actorId: number,
  contractId: number,
  input: CreateHandoverInput,
  context: RequestContext,
) => {
  const handoverId = await withTransactionRetry(async (transaction) => {
    const { contract, room } = await lockContractAndRoom(
      contractId,
      transaction,
    );

    if (input.type === 'move_in') {
      if (TERMINAL_CONTRACT_STATUSES.includes(contract.status)) {
        throw appError('CONTRACT_INVALID_STATE');
      }
    } else if (
      contract.status !== 'active' &&
      contract.status !== 'finished' &&
      contract.status !== 'terminated'
    ) {
      throw appError('CONTRACT_INVALID_STATE');
    }

    const existing = await HandoverRecord.count({
      where: { contractId, type: input.type },
      transaction,
    });

    if (existing > 0) {
      throw appError('HANDOVER_ALREADY_EXISTS');
    }

    const items = await normalizeHandoverItems(room, input, transaction);

    const record = await createWithUniqueGuard(() =>
      HandoverRecord.create(
        {
          contractId,
          type: input.type,
          handoverAt: input.handoverAt ?? new Date(),
          note: input.note ?? null,
          tenantSignedAt: null,
          landlordSignedAt: null,
          recordedBy: actorId,
        },
        { transaction },
      ),
    );

    const recordPlain = record.get({
      plain: true,
    }) as HandoverRecordAttributes;

    for (const item of items) {
      const createdItem = await createWithUniqueGuard(() =>
        HandoverItem.create(
          {
            handoverId: recordPlain.id,
            roomAssetId: item.roomAssetId,
            itemName: item.itemName,
            conditionStatus: item.conditionStatus,
            note: item.note,
            photoMediaId: null,
          },
          { transaction },
        ),
      );

      const itemId = (createdItem.get({ plain: true }) as HandoverItemAttributes)
        .id;

      if (item.photoMediaId !== null) {
        await attachMedia({
          mediaId: item.photoMediaId,
          actorId,
          purpose: 'handover',
          transaction,
          attach: async (media) => {
            await HandoverItem.update(
              { photoMediaId: media.id },
              { where: { id: itemId }, transaction },
            );
          },
        });
      }
    }

    const isTenant = actorId === contract.tenantId;

    if (isTenant) {
      await notifyHouseMembers(
        {
          houseId: room.houseId,
          type: 'contract',
          title: 'Biên bản bàn giao mới',
          message: `Biên bản bàn giao hợp đồng ${contract.contractCode} đã được lập.`,
          relatedType: 'contract',
          relatedId: contract.id,
        },
        { transaction },
      );
    } else {
      await notify(
        contract.tenantId,
        'contract',
        'Biên bản bàn giao mới',
        `Biên bản bàn giao hợp đồng ${contract.contractCode} đã được lập.`,
        'contract',
        contract.id,
        ['in_app', 'push'],
        { transaction },
      );
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.handover_create',
        entityType: 'contract',
        entityId: contractId,
        description: `Lập biên bản bàn giao ${input.type} cho hợp đồng ${contract.contractCode}.`,
        newData: { handoverId: recordPlain.id, type: input.type, itemCount: items.length },
        context,
      },
      { transaction },
    );

    return recordPlain.id;
  });

  return getHandoverDetail(handoverId);
};

export const signHandover = async (
  actorId: number,
  handoverId: number,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const handover = (await HandoverRecord.findByPk(handoverId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as HandoverRecordAttributes | null;

    if (handover === null) {
      throw appError('HANDOVER_NOT_FOUND');
    }

    const contract = (await Contract.findByPk(handover.contractId, {
      attributes: ['id', 'landlordId', 'tenantId', 'roomId'],
      transaction,
    })) as unknown as {
      id: number;
      landlordId: number;
      tenantId: number;
      roomId: number;
    } | null;

    if (contract === null) {
      throw appError('CONTRACT_NOT_FOUND');
    }

    let side: 'landlord' | 'tenant' | null = null;

    if (actorId === contract.landlordId) {
      side = 'landlord';
    } else if (actorId === contract.tenantId) {
      side = 'tenant';
    } else {
      const occupant = await ContractOccupant.count({
        where: { contractId: contract.id, userId: actorId, moveOutDate: null },
        transaction,
      });

      if (occupant > 0) {
        side = 'tenant';
      }
    }

    if (side === null) {
      throw appError('FORBIDDEN');
    }

    const signedAt = new Date();
    const patch =
      side === 'landlord'
        ? { landlordSignedAt: signedAt }
        : { tenantSignedAt: signedAt };
    const condition =
      side === 'landlord'
        ? { id: handover.id, landlordSignedAt: null }
        : { id: handover.id, tenantSignedAt: null };

    const [signed] = await HandoverRecord.update(patch, {
      where: condition,
      transaction,
    });

    if (signed !== 1) {
      throw appError('HANDOVER_ALREADY_SIGNED');
    }

    if (side === 'landlord') {
      await notify(
        contract.tenantId,
        'contract',
        'Chủ nhà đã ký biên bản bàn giao',
        'Chủ nhà đã xác nhận biên bản bàn giao.',
        'contract',
        contract.id,
        ['in_app', 'push'],
        { transaction },
      );
    } else {
      await notify(
        contract.landlordId,
        'contract',
        'Người thuê đã ký biên bản bàn giao',
        'Người thuê đã xác nhận biên bản bàn giao.',
        'contract',
        contract.id,
        ['in_app', 'push'],
        { transaction },
      );
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'contract.handover_sign',
        entityType: 'contract',
        entityId: contract.id,
        description: `Ký biên bản bàn giao ${handover.type}.`,
        newData: { handoverId: handover.id, side },
        context,
      },
      { transaction },
    );
  });

  return getHandoverDetail(handoverId);
};
