import { QueryTypes } from 'sequelize';
import { sequelize } from '../models';

const BACKFILL_SQL = `
INSERT INTO listings (
  userId,
  houseId,
  roomId,
  category,
  title,
  slug,
  description,
  price,
  depositAmount,
  area,
  address,
  provinceName,
  districtName,
  wardName,
  latitude,
  longitude,
  contactName,
  contactPhone,
  status
)
SELECT
  h.landlordId,
  h.id,
  r.id,
  CASE
    WHEN h.name LIKE '%chung cư%' OR h.name LIKE '%căn hộ%' THEN 'can_ho_chung_cu'
    WHEN h.name LIKE '%dịch vụ%' OR h.name LIKE '%mini%' THEN 'can_ho_dich_vu'
    WHEN h.name LIKE '%nguyên căn%' OR h.name LIKE '%nhà%' THEN 'nha_nguyen_can'
    ELSE 'phong_tro'
  END,
  CONCAT('Phòng ', r.roomNumber, ' - ', h.name),
  CONCAT('phong-', r.id),
  COALESCE(
    NULLIF(r.description, ''),
    NULLIF(h.description, ''),
    CONCAT('Phòng ', r.roomNumber, ' tại ', h.name, ', ', h.address, '.')
  ),
  r.priceRoom,
  r.depositAmount,
  r.area,
  h.address,
  h.provinceName,
  h.districtName,
  h.wardName,
  h.latitude,
  h.longitude,
  u.fullName,
  u.phone,
  'draft'
FROM rooms r
JOIN houses h ON h.id = r.houseId
JOIN users u ON u.id = h.landlordId
LEFT JOIN listings l ON l.roomId = r.id AND l.deletedAt IS NULL
WHERE l.id IS NULL
  AND r.deletedAt IS NULL
  AND h.deletedAt IS NULL
  AND r.isListed = TRUE
  AND r.status IN ('available', 'partially_rented')
  AND u.phone IS NOT NULL
`;

const main = async (): Promise<void> => {
  await sequelize.authenticate();

  try {
    const [, affected] = await sequelize.query(BACKFILL_SQL, {
      type: QueryTypes.INSERT,
    });
    const inserted = Array.isArray(affected) ? affected[0] : affected;
    console.log(`[backfill-listings] Đã tạo ${String(inserted)} tin nháp từ phòng.`);
  } finally {
    await sequelize.close();
  }
};

main().catch((error: unknown) => {
  console.error('[backfill-listings] Thất bại:', error);
  process.exitCode = 1;
});
