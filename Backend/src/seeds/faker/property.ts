import { QueryTypes } from 'sequelize';
import {
  Favorite,
  House,
  HouseImage,
  MediaAsset,
  Room,
  RoomAmenity,
  RoomAsset,
  RoomImage,
  RoomService,
  Service,
  ServicePriceHistory,
  UserRole,
  sequelize,
} from '../../models';
import { getRegionCatalog, type RegionProvince, type RegionWard } from '../../services/region.service';
import type { AuthSeedResult } from './auth';
import {
  type HouseRef,
  type RoomRef,
  type ServiceRef,
  chance,
  dateAgo,
  dateOnly,
  faker,
  insertRows,
  money,
  pick,
  queryIds,
  slugify,
} from './context';

const HOUSE_COUNT = 80;

export interface RoomAssetRef {
  id: number;
  roomId: number;
  name: string;
}

export interface PropertySeedResult {
  houses: HouseRef[];
  rooms: RoomRef[];
  services: ServiceRef[];
  roomAssets: RoomAssetRef[];
}

const statusForHouse = (index: number): string => {
  if (index < 34) {
    return 'published';
  }

  const statuses = ['published', 'draft', 'pending_review', 'hidden', 'rejected'] as const;
  return statuses[index % statuses.length] ?? 'published';
};

const buildHouseRows = (auth: AuthSeedResult) => {
  const provinces = getRegionCatalog().provinces;
  const rows: Array<Record<string, unknown>> = [];

  for (let index = 0; index < HOUSE_COUNT; index += 1) {
    const province = provinces[index % provinces.length] as RegionProvince;
    const ward = pick(province.wards) as RegionWard;
    const landlord = auth.landlords[index % auth.landlords.length];
    if (landlord === undefined) {
      throw new Error('No landlord available for house seeding');
    }

    const listingStatus = statusForHouse(index);
    const name = `Nhà trọ ${ward.name} ${index + 1}`;
    const bankAccountId = auth.bankAccountByUser.get(landlord.id) ?? null;
    const createdAt = dateAgo(faker.number.int({ min: 30, max: 900 }));

    rows.push({
      landlordId: landlord.id,
      name,
      slug: `${slugify(name)}-${index + 1}`,
      address: `${faker.location.buildingNumber()} ${faker.location.street()}`,
      wardName: ward.name,
      districtName: null,
      provinceName: province.name,
      latitude: Number(ward.latitude).toFixed(7),
      longitude: Number(ward.longitude).toFixed(7),
      description: faker.lorem.paragraph(),
      rules: pick([
        'Không hút thuốc trong phòng. Giữ vệ sinh chung.',
        'Giờ giấc tự do, không gây ồn sau 23 giờ.',
        'Không mang vật nuôi vào phòng.',
      ]),
      parkingInfo: pick(['Có chỗ để xe miễn phí', 'Bãi xe ngoài trời', 'Hầm để xe']),
      curfewInfo: pick(['Không giới hạn giờ giấc', 'Đóng cổng lúc 23:30']),
      listingStatus,
      rejectReason: listingStatus === 'rejected' ? 'Hình ảnh chưa đạt yêu cầu' : null,
      hiddenByAdmin: listingStatus === 'hidden',
      hiddenReason: listingStatus === 'hidden' ? 'Tạm ẩn để kiểm tra thông tin' : null,
      reviewedBy:
        listingStatus === 'draft' || listingStatus === 'pending_review'
          ? null
          : auth.admins[0]?.id ?? null,
      reviewedAt:
        listingStatus === 'draft' || listingStatus === 'pending_review'
          ? null
          : dateAgo(faker.number.int({ min: 1, max: 100 })),
      viewCount: listingStatus === 'published' ? faker.number.int({ min: 20, max: 8_000 }) : 0,
      allowDirectPayment: true,
      allowPlatformPayment: chance(0.85),
      defaultBankAccountId: bankAccountId,
      deletedAt: null,
      createdAt,
      updatedAt: dateAgo(faker.number.int({ min: 0, max: 20 })),
    });
  }

  return rows;
};

const seedHouses = async (auth: AuthSeedResult): Promise<HouseRef[]> => {
  await insertRows(House, buildHouseRows(auth));
  const rows = await sequelize.query<{
    id: number;
    landlordId: number;
    name: string;
    provinceName: string;
    wardName: string | null;
    defaultBankAccountId: number | null;
  }>(
    `SELECT id, landlordId, name, provinceName, wardName, defaultBankAccountId
       FROM houses ORDER BY id ASC`,
    { type: QueryTypes.SELECT },
  );

  return rows.map((row) => ({
    id: Number(row.id),
    landlordId: Number(row.landlordId),
    name: row.name,
    provinceName: row.provinceName,
    wardName: row.wardName,
    defaultBankAccountId:
      row.defaultBankAccountId === null ? null : Number(row.defaultBankAccountId),
  }));
};

const seedHouseImages = async (
  houses: HouseRef[],
  media: AuthSeedResult['media'],
): Promise<void> => {
  const rows: Array<Record<string, unknown>> = [];
  houses.forEach((house, index) => {
    const mediaId = media.house[index % MediaMath(media.house.length)];
    if (mediaId !== undefined) {
      rows.push({
        houseId: house.id,
        mediaId,
        isPrimary: true,
        sortOrder: 0,
      });
    }
  });

  await insertRows(HouseImage, rows);
};

const MediaMath = (length: number): number => (length === 0 ? 1 : length);

const buildRoomRows = (houses: HouseRef[]) => {
  const rows: Array<Record<string, unknown>> = [];
  const roomStatuses = ['available', 'reserved', 'partially_rented', 'full', 'maintenance'];

  houses.forEach((house, houseIndex) => {
    const roomCount = faker.number.int({ min: 8, max: 12 });
    for (let roomIndex = 0; roomIndex < roomCount; roomIndex += 1) {
      const price = money(1_500_000, 5_000_000, 100_000);
      const status =
        roomIndex === 0 && houseIndex % 19 === 0
          ? 'maintenance'
          : roomIndex === 1 && houseIndex % 23 === 0
            ? 'reserved'
            : (roomStatuses[(houseIndex + roomIndex) % 4] ?? 'available');
      rows.push({
        houseId: house.id,
        roomNumber: `P${Math.floor(roomIndex / 4) + 1}${String(roomIndex + 1).padStart(2, '0')}`,
        floor: Math.floor(roomIndex / 4) + 1,
        priceRoom: price,
        depositAmount: price,
        area: faker.number.int({ min: 15, max: 40 }),
        maxPeople: faker.number.int({ min: 1, max: 4 }),
        currentPeople: 0,
        status,
        isListed: chance(0.9),
        description: faker.lorem.sentence(),
        version: 0,
        deletedAt: null,
        createdAt: dateAgo(faker.number.int({ min: 20, max: 600 })),
        updatedAt: dateAgo(1),
      });
    }
  });

  return rows;
};

const seedRooms = async (houses: HouseRef[]): Promise<RoomRef[]> => {
  await insertRows(Room, buildRoomRows(houses));
  const rows = await sequelize.query<{
    id: number;
    houseId: number;
    roomNumber: string;
    priceRoom: string;
    depositAmount: string;
    maxPeople: number;
  }>(
    `SELECT id, houseId, roomNumber, priceRoom, depositAmount, maxPeople
       FROM rooms ORDER BY id ASC`,
    { type: QueryTypes.SELECT },
  );

  return rows.map((row) => ({
    id: Number(row.id),
    houseId: Number(row.houseId),
    roomNumber: row.roomNumber,
    priceRoom: row.priceRoom,
    depositAmount: row.depositAmount,
    maxPeople: Number(row.maxPeople),
  }));
};

const seedRoomImages = async (
  rooms: RoomRef[],
  houses: HouseRef[],
): Promise<void> => {
  const houseById = new Map(houses.map((house) => [house.id, house]));
  const mediaRows: Array<Record<string, unknown>> = rooms.map((room, index) => ({
    publicId: `seed-room-unit-${index + 1}`,
    assetId: null,
    resourceType: 'image',
    deliveryType: 'upload',
    format: 'jpg',
    mimeType: 'image/jpeg',
    bytes: faker.number.int({ min: 30_000, max: 1_500_000 }),
    width: faker.number.int({ min: 640, max: 2000 }),
    height: faker.number.int({ min: 480, max: 1600 }),
    sha256: null,
    purpose: 'room',
    status: 'pending',
    uploadedBy: houseById.get(room.houseId)?.landlordId ?? null,
    errorMessage: null,
    attachedAt: null,
    deletedAt: null,
    createdAt: dateAgo(faker.number.int({ min: 2, max: 120 })),
    updatedAt: dateAgo(1),
  }));

  await insertRows(MediaAsset, mediaRows);
  const dbRows = await sequelize.query<{ id: number; publicId: string }>(
    "SELECT id, publicId FROM media_assets WHERE publicId LIKE 'seed-room-unit-%'",
    { type: QueryTypes.SELECT },
  );
  const mediaByPublicId = new Map(dbRows.map((row) => [row.publicId, Number(row.id)]));
  const imageRows: Array<Record<string, unknown>> = [];

  rooms.forEach((room, index) => {
    const mediaId = mediaByPublicId.get(`seed-room-unit-${index + 1}`);
    if (mediaId !== undefined) {
      imageRows.push({
        roomId: room.id,
        mediaId,
        isPrimary: true,
        sortOrder: 0,
      });
    }
  });

  await insertRows(RoomImage, imageRows);
};

const seedRoomAmenities = async (rooms: RoomRef[]): Promise<void> => {
  const amenityIds = await queryIds('amenities');
  const rows: Array<Record<string, unknown>> = [];

  for (const room of rooms) {
    const count = faker.number.int({ min: 2, max: 5 });
    const chosen = new Set<number>();
    while (chosen.size < count && chosen.size < amenityIds.length) {
      const amenityId = pick(amenityIds);
      if (amenityId !== undefined) {
        chosen.add(amenityId);
      }
    }
    for (const amenityId of chosen) {
      rows.push({ roomId: room.id, amenityId });
    }
  }

  await insertRows(RoomAmenity, rows);
};

const seedRoomAssets = async (rooms: RoomRef[]): Promise<RoomAssetRef[]> => {
  const itemNames = ['Giường', 'Nệm', 'Tủ quần áo', 'Máy lạnh', 'Bình nóng lạnh', 'Bàn làm việc'];
  const conditions = ['good', 'damaged', 'needs_repair', 'missing'] as const;
  const rows: Array<Record<string, unknown>> = [];

  rooms.forEach((room, roomIndex) => {
    for (let itemIndex = 0; itemIndex < 3; itemIndex += 1) {
      rows.push({
        roomId: room.id,
        name: itemNames[(roomIndex + itemIndex) % itemNames.length],
        quantity: faker.number.int({ min: 1, max: 2 }),
        conditionStatus: conditions[(roomIndex + itemIndex) % conditions.length],
        note: chance(0.2) ? 'Cần kiểm tra khi bàn giao' : null,
        createdAt: dateAgo(faker.number.int({ min: 20, max: 500 })),
        updatedAt: dateAgo(1),
      });
    }
  });

  await insertRows(RoomAsset, rows);
  const dbRows = await sequelize.query<{ id: number; roomId: number; name: string }>(
    'SELECT id, roomId, name FROM room_assets ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );

  return dbRows.map((row) => ({
    id: Number(row.id),
    roomId: Number(row.roomId),
    name: row.name,
  }));
};

const serviceTemplates = [
  { name: 'Điện', unit: 'kWh', price: '3500.00', calcType: 'meter' },
  { name: 'Nước', unit: 'm3', price: '12000.00', calcType: 'meter' },
  { name: 'Internet', unit: 'tháng', price: '100000.00', calcType: 'per_room' },
  { name: 'Vệ sinh', unit: 'người', price: '30000.00', calcType: 'per_person' },
  { name: 'Máy giặt', unit: 'lần', price: '20000.00', calcType: 'per_quantity' },
] as const;

const seedServices = async (houses: HouseRef[]): Promise<ServiceRef[]> => {
  const serviceRows: Array<Record<string, unknown>> = [];

  houses.forEach((house) => {
    serviceTemplates.forEach((template, index) => {
      serviceRows.push({
        houseId: house.id,
        name: template.name,
        unit: template.unit,
        price: template.price,
        calcType: template.calcType,
        isActive: index !== 4 || chance(0.8),
        createdAt: dateAgo(faker.number.int({ min: 20, max: 500 })),
        updatedAt: dateAgo(1),
      });
    });
  });

  await insertRows(Service, serviceRows);
  const rows = await sequelize.query<{
    id: number;
    houseId: number;
    name: string;
    unit: string;
    price: string;
    calcType: string;
  }>('SELECT id, houseId, name, unit, price, calcType FROM services ORDER BY id ASC', {
    type: QueryTypes.SELECT,
  });

  const services = rows.map((row) => ({
    id: Number(row.id),
    houseId: Number(row.houseId),
    name: row.name,
    unit: row.unit,
    price: row.price,
    calcType: row.calcType,
  }));

  await insertRows(
    ServicePriceHistory,
    services.map((service) => ({
      serviceId: service.id,
      price: service.price,
      effectiveFrom: dateOnly(dateAgo(faker.number.int({ min: 90, max: 360 }))),
      changedBy: null,
      createdAt: dateAgo(faker.number.int({ min: 90, max: 360 })),
    })),
  );

  return services;
};

const seedRoomServices = async (
  rooms: RoomRef[],
  services: ServiceRef[],
): Promise<void> => {
  const servicesByHouse = new Map<number, ServiceRef[]>();
  for (const service of services) {
    const list = servicesByHouse.get(service.houseId) ?? [];
    list.push(service);
    servicesByHouse.set(service.houseId, list);
  }

  const rows: Array<Record<string, unknown>> = [];
  for (const room of rooms) {
    for (const service of servicesByHouse.get(room.houseId) ?? []) {
      rows.push({
        roomId: room.id,
        serviceId: service.id,
        houseId: room.houseId,
        quantity: '1.00',
        customPrice: null,
        createdAt: dateAgo(faker.number.int({ min: 20, max: 300 })),
      });
    }
  }

  await insertRows(RoomService, rows);
};

const seedFavorites = async (auth: AuthSeedResult, rooms: RoomRef[]): Promise<void> => {
  const rows: Array<Record<string, unknown>> = [];
  const seen = new Set<string>();

  for (const tenant of auth.tenants) {
    const count = faker.number.int({ min: 0, max: 3 });
    for (let index = 0; index < count; index += 1) {
      const room = pick(rooms);
      const key = `${tenant.id}:${room.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        rows.push({
          userId: tenant.id,
          roomId: room.id,
          createdAt: dateAgo(faker.number.int({ min: 1, max: 200 })),
        });
      }
    }
  }

  await insertRows(Favorite, rows);
};

const seedStaffRoles = async (auth: AuthSeedResult, houses: HouseRef[]): Promise<void> => {
  const roleIds = auth.roleIds;
  const staffRoleIds = [
    roleIds.house_manager,
    roleIds.house_caretaker,
    roleIds.house_accountant,
  ].filter((id): id is number => id !== undefined);

  if (staffRoleIds.length === 0) {
    throw new Error('House staff roles were not found in the reference seed');
  }

  const rows: Array<Record<string, unknown>> = [];
  auth.staff.forEach((staff, index) => {
    const house = houses[index % houses.length];
    if (house !== undefined) {
      rows.push({
        userId: staff.id,
        roleId: staffRoleIds[index % staffRoleIds.length],
        scopeType: 'house',
        houseId: house.id,
        grantedBy: auth.admins[0]?.id ?? null,
        grantedAt: dateAgo(faker.number.int({ min: 10, max: 300 })),
        expiresAt: null,
        revokedAt: null,
      });
    }
  });

  await insertRows(UserRole, rows);
};

export const seedProperty = async (auth: AuthSeedResult): Promise<PropertySeedResult> => {
  const houses = await seedHouses(auth);
  await seedHouseImages(houses, auth.media);
  const rooms = await seedRooms(houses);
  await seedRoomImages(rooms, houses);
  await seedRoomAmenities(rooms);
  const roomAssets = await seedRoomAssets(rooms);
  const services = await seedServices(houses);
  await seedRoomServices(rooms, services);
  await seedFavorites(auth, rooms);
  await seedStaffRoles(auth, houses);

  return { houses, rooms, services, roomAssets };
};
