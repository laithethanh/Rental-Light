-- =====================================================================
-- RENTAL MANAGEMENT SYSTEM - PRODUCTION SCHEMA (v2)
-- Yeu cau: MySQL 8.0.16+ (can CHECK constraint that su). Engine InnoDB.
--
-- Mo hinh nghiep vu:
--   * Nen tang NHIEU chu tro (landlord), moi chu tro co nhieu nha (houses).
--   * Dich vu (dien/nuoc/wifi...) cau hinh THEO TUNG NHA.
--   * 1 phong chi co toi da 1 hop dong dang mo (draft/pending_signature/active).
--     O ghep = 1 hop dong + nhieu nguoi o (contract_occupants), 1 nguoi dai dien.
--   * Thanh toan 2 che do (payments.collectionMode):
--       'direct'   : nguoi thue tra thang cho chu tro (tien mat hoac CK vao TK chu tro),
--                    chu tro xac nhan (confirmedBy/confirmedAt).
--       'platform' : nguoi thue chuyen qua he thong (TK nen tang / cong thanh toan),
--                    xac nhan tu dong qua webhook; nen tang doi soat va tra lai
--                    chu tro qua landlord_payouts (tru hoa hong).
--   * Khong xoa cung du lieu tai chinh: FK dung RESTRICT + soft delete (deletedAt).
--   * Moi thoi gian luu theo UTC.
-- =====================================================================

SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS rental_management_system
    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE rental_management_system;

-- =====================================================================
-- PHAN 1: NGUOI DUNG & XAC THUC
-- =====================================================================

CREATE TABLE users (
    id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    fullName          VARCHAR(255) NOT NULL,
    phone             VARCHAR(20)  NOT NULL,
    email             VARCHAR(100) NULL,
    password          VARCHAR(255) NOT NULL COMMENT 'Hash bcrypt/argon2, KHONG luu plaintext',
    avatar            VARCHAR(255) NULL,
    role              ENUM('admin','landlord','tenant') NOT NULL DEFAULT 'tenant',
    status            ENUM('active','locked','pending_verification') NOT NULL DEFAULT 'active',
    phoneVerifiedAt   DATETIME NULL,
    emailVerifiedAt   DATETIME NULL,
    lastLoginAt       DATETIME NULL,
    failedLoginCount  TINYINT UNSIGNED NOT NULL DEFAULT 0,
    lockedUntil       DATETIME NULL,
    deletedAt         DATETIME NULL COMMENT 'Soft delete. Khi xoa: anonymize phone/email de giai phong UNIQUE',
    createdAt         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_users_phone (phone),
    UNIQUE KEY uq_users_email (email),
    KEY idx_users_role_status (role, status)
) ENGINE=InnoDB;

-- Thong tin dinh danh (nhay cam: nen ma hoa o tang ung dung, han che quyen truy cap)
CREATE TABLE user_identities (
    userId            BIGINT UNSIGNED PRIMARY KEY,
    idCardNumber      VARCHAR(20) NULL,
    idCardIssuedDate  DATE NULL,
    idCardIssuedPlace VARCHAR(255) NULL,
    dateOfBirth       DATE NULL,
    gender            ENUM('male','female','other') NULL,
    hometown          VARCHAR(255) NULL,
    permanentAddress  VARCHAR(500) NULL,
    idCardFrontUrl    VARCHAR(255) NULL,
    idCardBackUrl     VARCHAR(255) NULL,
    updatedAt         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_identity_idcard (idCardNumber),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Ho so chu tro + duyet KYC boi admin
CREATE TABLE landlord_profiles (
    userId             BIGINT UNSIGNED PRIMARY KEY,
    displayName        VARCHAR(255) NULL,
    taxCode            VARCHAR(20) NULL,
    kycStatus          ENUM('pending','approved','rejected','suspended') NOT NULL DEFAULT 'pending',
    rejectReason       VARCHAR(500) NULL,
    reviewedBy         BIGINT UNSIGNED NULL,
    reviewedAt         DATETIME NULL,
    commissionPercent  DECIMAL(5,2) NULL COMMENT 'NULL = dung app_settings.defaultCommissionPercent',
    createdAt          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_landlord_kyc (kycStatus),
    CONSTRAINT chk_landlord_commission CHECK (commissionPercent IS NULL OR commissionPercent BETWEEN 0 AND 100),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (reviewedBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE otp_codes (
    id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    target      VARCHAR(100) NOT NULL COMMENT 'So dien thoai hoac email',
    channel     ENUM('sms','email') NOT NULL,
    purpose     ENUM('register','login','reset_password','change_phone','change_email') NOT NULL,
    codeHash    CHAR(64) NOT NULL,
    attempts    TINYINT UNSIGNED NOT NULL DEFAULT 0,
    expiresAt   DATETIME NOT NULL,
    consumedAt  DATETIME NULL,
    createdAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_otp_lookup (target, purpose, createdAt),
    KEY idx_otp_expires (expiresAt)
) ENGINE=InnoDB;

CREATE TABLE refresh_tokens (
    id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    userId     BIGINT UNSIGNED NOT NULL,
    tokenHash  CHAR(64) NOT NULL,
    userAgent  VARCHAR(255) NULL,
    ipAddress  VARCHAR(45) NULL,
    expiresAt  DATETIME NOT NULL,
    revokedAt  DATETIME NULL,
    createdAt  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_refresh_token (tokenHash),
    KEY idx_refresh_user (userId, revokedAt),
    KEY idx_refresh_expires (expiresAt),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE device_tokens (
    id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    userId      BIGINT UNSIGNED NOT NULL,
    token       VARCHAR(255) NOT NULL,
    platform    ENUM('ios','android','web') NOT NULL,
    lastUsedAt  DATETIME NULL,
    createdAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_device_token (token),
    KEY idx_device_user (userId),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- PHAN 2: CAU HINH HE THONG & TAI KHOAN NGAN HANG
-- =====================================================================

-- Chi dung 1 dong (id = 1)
CREATE TABLE app_settings (
    id                         TINYINT UNSIGNED PRIMARY KEY DEFAULT 1,
    appName                    VARCHAR(100) NOT NULL,
    logoUrl                    VARCHAR(255) NULL,
    supportPhone               VARCHAR(20) NULL,
    supportEmail               VARCHAR(100) NULL,
    defaultCommissionPercent   DECIMAL(5,2) NOT NULL DEFAULT 0,
    depositHoldHours           INT UNSIGNED NOT NULL DEFAULT 24 COMMENT 'Thoi gian giu coc cho thanh toan',
    updatedAt                  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_settings_single_row CHECK (id = 1),
    CONSTRAINT chk_settings_commission CHECK (defaultCommissionPercent BETWEEN 0 AND 100)
) ENGINE=InnoDB;

-- TK ngan hang cua nen tang (ownerType='platform') va cua tung chu tro
CREATE TABLE bank_accounts (
    id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    ownerType      ENUM('platform','landlord') NOT NULL,
    userId         BIGINT UNSIGNED NULL COMMENT 'Chu tro so huu; NULL neu la TK nen tang',
    bankName       VARCHAR(100) NOT NULL,
    bankBin        VARCHAR(10) NULL COMMENT 'Ma BIN de sinh VietQR',
    accountNumber  VARCHAR(50) NOT NULL,
    accountHolder  VARCHAR(100) NOT NULL,
    qrCodeUrl      VARCHAR(255) NULL,
    isDefault      BOOLEAN NOT NULL DEFAULT FALSE,
    isActive       BOOLEAN NOT NULL DEFAULT TRUE,
    ownerKey       BIGINT UNSIGNED AS (COALESCE(userId, 0)) STORED,
    defaultKey     TINYINT AS (IF(isDefault AND isActive, 1, NULL)) STORED,
    createdAt      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_bank_one_default (ownerKey, defaultKey),
    UNIQUE KEY uq_bank_account (ownerType, userId, bankName, accountNumber),
    KEY idx_bank_user (userId),
    CONSTRAINT chk_bank_owner CHECK (
        (ownerType = 'platform' AND userId IS NULL) OR (ownerType = 'landlord' AND userId IS NOT NULL)
    ),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- =====================================================================
-- PHAN 3: NHA TRO, PHONG, TIEN ICH, TAI SAN
-- =====================================================================

CREATE TABLE amenities (
    id    BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name  VARCHAR(100) NOT NULL,
    icon  VARCHAR(50) NULL,
    UNIQUE KEY uq_amenity_name (name)
) ENGINE=InnoDB;

CREATE TABLE houses (
    id                    BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    landlordId            BIGINT UNSIGNED NOT NULL,
    name                  VARCHAR(255) NOT NULL,
    slug                  VARCHAR(255) NOT NULL COMMENT 'URL than thien / SEO',
    address               VARCHAR(255) NOT NULL COMMENT 'So nha, ten duong',
    wardCode              VARCHAR(10) NULL,
    wardName              VARCHAR(100) NULL,
    districtCode          VARCHAR(10) NULL,
    districtName          VARCHAR(100) NULL,
    provinceCode          VARCHAR(10) NOT NULL,
    provinceName          VARCHAR(100) NOT NULL,
    latitude              DECIMAL(10,7) NULL,
    longitude             DECIMAL(10,7) NULL,
    description           TEXT NULL,
    rules                 TEXT NULL COMMENT 'Noi quy',
    parkingInfo           VARCHAR(255) NULL,
    curfewInfo            VARCHAR(255) NULL COMMENT 'Gio giac ra vao',
    listingStatus         ENUM('draft','pending_review','published','hidden','rejected') NOT NULL DEFAULT 'draft',
    rejectReason          VARCHAR(500) NULL,
    reviewedBy            BIGINT UNSIGNED NULL,
    reviewedAt            DATETIME NULL,
    viewCount             INT UNSIGNED NOT NULL DEFAULT 0,
    allowDirectPayment    BOOLEAN NOT NULL DEFAULT TRUE  COMMENT 'Cho phep tra truc tiep cho chu tro',
    allowPlatformPayment  BOOLEAN NOT NULL DEFAULT TRUE  COMMENT 'Cho phep chuyen khoan qua he thong',
    defaultBankAccountId  BIGINT UNSIGNED NULL COMMENT 'TK chu tro nhan tien khi tra truc tiep',
    deletedAt             DATETIME NULL,
    createdAt             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_house_slug (slug),
    KEY idx_house_landlord (landlordId),
    KEY idx_house_listing (listingStatus, provinceCode, districtCode),
    KEY idx_house_geo (latitude, longitude),
    FULLTEXT KEY ft_house_search (name, address),
    CONSTRAINT chk_house_payment_mode CHECK (allowDirectPayment OR allowPlatformPayment),
    CONSTRAINT chk_house_lat CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
    CONSTRAINT chk_house_lng CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
    FOREIGN KEY (landlordId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (reviewedBy) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (defaultBankAccountId) REFERENCES bank_accounts(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE house_images (
    id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    houseId    BIGINT UNSIGNED NOT NULL,
    imageUrl   VARCHAR(255) NOT NULL,
    isPrimary  BOOLEAN NOT NULL DEFAULT FALSE,
    sortOrder  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    KEY idx_house_images (houseId, sortOrder),
    FOREIGN KEY (houseId) REFERENCES houses(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Nhan vien quan ly nha cua chu tro
CREATE TABLE house_staff (
    id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    houseId    BIGINT UNSIGNED NOT NULL,
    userId     BIGINT UNSIGNED NOT NULL,
    staffRole  ENUM('manager','caretaker','accountant') NOT NULL DEFAULT 'caretaker',
    isActive   BOOLEAN NOT NULL DEFAULT TRUE,
    createdAt  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_house_staff (houseId, userId),
    KEY idx_staff_user (userId),
    FOREIGN KEY (houseId) REFERENCES houses(id) ON DELETE CASCADE,
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE rooms (
    id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    houseId        BIGINT UNSIGNED NOT NULL,
    roomNumber     VARCHAR(50) NOT NULL,
    floor          TINYINT NULL,
    priceRoom      DECIMAL(15,2) NOT NULL COMMENT 'Gia niem yet hien tai; gia that nam o contracts.monthlyRent',
    depositAmount  DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'Tien coc de nghi',
    area           DECIMAL(6,2) NULL,
    maxPeople      TINYINT UNSIGNED NOT NULL DEFAULT 1,
    currentPeople  TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Cap nhat trong transaction cung contract_occupants',
    status         ENUM('available','reserved','partially_rented','full','maintenance') NOT NULL DEFAULT 'available',
    isListed       BOOLEAN NOT NULL DEFAULT TRUE,
    description    TEXT NULL,
    version        INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Optimistic locking',
    deletedAt      DATETIME NULL,
    createdAt      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_room_number (houseId, roomNumber),
    UNIQUE KEY uq_room_house (id, houseId),
    KEY idx_room_search (houseId, status, priceRoom),
    KEY idx_room_listing (isListed, status, priceRoom),
    CONSTRAINT chk_room_price CHECK (priceRoom >= 0),
    CONSTRAINT chk_room_deposit CHECK (depositAmount >= 0),
    CONSTRAINT chk_room_area CHECK (area IS NULL OR area > 0),
    CONSTRAINT chk_room_people CHECK (maxPeople >= 1 AND currentPeople <= maxPeople),
    FOREIGN KEY (houseId) REFERENCES houses(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE room_images (
    id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    roomId     BIGINT UNSIGNED NOT NULL,
    imageUrl   VARCHAR(255) NOT NULL,
    isPrimary  BOOLEAN NOT NULL DEFAULT FALSE,
    sortOrder  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    KEY idx_room_images (roomId, sortOrder),
    FOREIGN KEY (roomId) REFERENCES rooms(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE room_amenities (
    roomId     BIGINT UNSIGNED NOT NULL,
    amenityId  BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (roomId, amenityId),
    KEY idx_ra_amenity (amenityId),
    FOREIGN KEY (roomId) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (amenityId) REFERENCES amenities(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Tai san trong phong (doi chieu khi ban giao / tra phong)
CREATE TABLE room_assets (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    roomId          BIGINT UNSIGNED NOT NULL,
    name            VARCHAR(100) NOT NULL,
    quantity        SMALLINT UNSIGNED NOT NULL DEFAULT 1,
    conditionStatus ENUM('good','damaged','needs_repair','missing') NOT NULL DEFAULT 'good',
    note            VARCHAR(255) NULL,
    createdAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_asset_room (roomId),
    FOREIGN KEY (roomId) REFERENCES rooms(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- PHAN 4: DICH VU (THEO TUNG NHA)
-- =====================================================================

CREATE TABLE services (
    id        BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    houseId   BIGINT UNSIGNED NOT NULL,
    name      VARCHAR(100) NOT NULL,
    unit      VARCHAR(50) NOT NULL COMMENT 'kWh, m3, nguoi, phong, xe',
    price     DECIMAL(15,2) NOT NULL COMMENT 'Don gia hien hanh',
    calcType  ENUM('meter','per_person','per_room','per_quantity') NOT NULL DEFAULT 'per_room'
              COMMENT 'meter=theo chi so; per_person=theo dau nguoi; per_room=co dinh/phong; per_quantity=theo so luong (xe...)',
    isActive  BOOLEAN NOT NULL DEFAULT TRUE,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_service_name (houseId, name),
    UNIQUE KEY uq_service_house (id, houseId),
    CONSTRAINT chk_service_price CHECK (price >= 0),
    FOREIGN KEY (houseId) REFERENCES houses(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- Lich su doi gia (ung dung ghi 1 dong moi moi khi sua services.price)
CREATE TABLE service_price_history (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    serviceId     BIGINT UNSIGNED NOT NULL,
    price         DECIMAL(15,2) NOT NULL,
    effectiveFrom DATE NOT NULL,
    changedBy     BIGINT UNSIGNED NULL,
    createdAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_price_history (serviceId, effectiveFrom),
    CONSTRAINT chk_price_history CHECK (price >= 0),
    FOREIGN KEY (serviceId) REFERENCES services(id) ON DELETE RESTRICT,
    FOREIGN KEY (changedBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Dich vu ap dung cho phong. FK kep (…, houseId) dam bao dich vu va phong CUNG 1 NHA
CREATE TABLE room_services (
    roomId      BIGINT UNSIGNED NOT NULL,
    serviceId   BIGINT UNSIGNED NOT NULL,
    houseId     BIGINT UNSIGNED NOT NULL,
    quantity    DECIMAL(10,2) NOT NULL DEFAULT 1 COMMENT 'Vd: 2 xe may',
    customPrice DECIMAL(15,2) NULL COMMENT 'Gia rieng cho phong; NULL = dung services.price',
    createdAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (roomId, serviceId),
    KEY idx_rs_service (serviceId, houseId),
    CONSTRAINT chk_rs_quantity CHECK (quantity > 0),
    CONSTRAINT chk_rs_price CHECK (customPrice IS NULL OR customPrice >= 0),
    CONSTRAINT fk_rs_room FOREIGN KEY (roomId, houseId) REFERENCES rooms(id, houseId) ON DELETE CASCADE,
    CONSTRAINT fk_rs_service FOREIGN KEY (serviceId, houseId) REFERENCES services(id, houseId) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- PHAN 5: YEU CAU XEM PHONG, HOP DONG
-- =====================================================================

CREATE TABLE rental_requests (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    userId              BIGINT UNSIGNED NOT NULL,
    roomId              BIGINT UNSIGNED NOT NULL,
    appointmentDate     DATETIME NOT NULL,
    quantityPeople      TINYINT UNSIGNED NOT NULL DEFAULT 1,
    expectedMoveInDate  DATE NULL,
    note                TEXT NULL,
    status              ENUM('pending','confirmed','rejected','canceled','viewed','no_show','completed')
                        NOT NULL DEFAULT 'pending',
    rejectReason        VARCHAR(500) NULL,
    handledBy           BIGINT UNSIGNED NULL,
    handledAt           DATETIME NULL,
    createdAt           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_rr_room (roomId, status, appointmentDate),
    KEY idx_rr_user (userId, status),
    CONSTRAINT chk_rr_people CHECK (quantityPeople BETWEEN 1 AND 20),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (roomId) REFERENCES rooms(id) ON DELETE RESTRICT,
    FOREIGN KEY (handledBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE contracts (
    id                    BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    contractCode          VARCHAR(30) NOT NULL,
    roomId                BIGINT UNSIGNED NOT NULL,
    landlordId            BIGINT UNSIGNED NOT NULL,
    tenantId              BIGINT UNSIGNED NOT NULL COMMENT 'Nguoi dai dien ky hop dong',
    renewedFromContractId BIGINT UNSIGNED NULL COMMENT 'Gia han: tro toi hop dong cu',
    startDate             DATE NOT NULL,
    endDate               DATE NULL,
    monthlyRent           DECIMAL(15,2) NOT NULL COMMENT 'SNAPSHOT gia thue luc ky',
    depositAmount         DECIMAL(15,2) NOT NULL DEFAULT 0,
    paymentCycle          TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'So thang thanh toan 1 lan',
    paymentDueDay         TINYINT UNSIGNED NOT NULL DEFAULT 5 COMMENT 'Ngay han thanh toan trong thang (1-28)',
    noticeDays            SMALLINT UNSIGNED NOT NULL DEFAULT 30 COMMENT 'So ngay bao truoc khi tra phong',
    status                ENUM('draft','pending_signature','active','finished','terminated','liquidated')
                          NOT NULL DEFAULT 'draft',
    signedAt              DATETIME NULL,
    terminatedAt          DATETIME NULL,
    terminationReason     VARCHAR(500) NULL,
    contractPdfUrl        VARCHAR(255) NULL,
    note                  TEXT NULL,
    createdBy             BIGINT UNSIGNED NULL,
    openKey               TINYINT AS (IF(status IN ('draft','pending_signature','active'), 1, NULL)) STORED,
    createdAt             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_contract_code (contractCode),
    UNIQUE KEY uq_contract_one_open_per_room (roomId, openKey),
    KEY idx_contract_tenant (tenantId, status),
    KEY idx_contract_landlord (landlordId, status),
    KEY idx_contract_end (status, endDate),
    CONSTRAINT chk_contract_dates CHECK (endDate IS NULL OR endDate > startDate),
    CONSTRAINT chk_contract_rent CHECK (monthlyRent >= 0 AND depositAmount >= 0),
    CONSTRAINT chk_contract_cycle CHECK (paymentCycle BETWEEN 1 AND 12),
    CONSTRAINT chk_contract_dueday CHECK (paymentDueDay BETWEEN 1 AND 28),
    FOREIGN KEY (roomId) REFERENCES rooms(id) ON DELETE RESTRICT,
    FOREIGN KEY (landlordId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (tenantId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (renewedFromContractId) REFERENCES contracts(id) ON DELETE RESTRICT,
    FOREIGN KEY (createdBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Nguoi o trong hop dong (o ghep + khai bao tam tru)
CREATE TABLE contract_occupants (
    id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    contractId         BIGINT UNSIGNED NOT NULL,
    userId             BIGINT UNSIGNED NULL COMMENT 'NULL neu nguoi o chua co tai khoan',
    fullName           VARCHAR(255) NOT NULL,
    phone              VARCHAR(20) NULL,
    idCardNumber       VARCHAR(20) NULL,
    dateOfBirth        DATE NULL,
    gender             ENUM('male','female','other') NULL,
    hometown           VARCHAR(255) NULL,
    permanentAddress   VARCHAR(500) NULL,
    idCardFrontUrl     VARCHAR(255) NULL,
    idCardBackUrl      VARCHAR(255) NULL,
    isRepresentative   BOOLEAN NOT NULL DEFAULT FALSE,
    moveInDate         DATE NULL,
    moveOutDate        DATE NULL,
    residenceStatus    ENUM('not_registered','registered','expired') NOT NULL DEFAULT 'not_registered',
    residenceRegisteredAt DATE NULL,
    repKey             TINYINT AS (IF(isRepresentative AND moveOutDate IS NULL, 1, NULL)) STORED,
    createdAt          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_one_representative (contractId, repKey),
    KEY idx_occupant_contract (contractId, moveOutDate),
    KEY idx_occupant_idcard (idCardNumber),
    CONSTRAINT chk_occupant_dates CHECK (moveOutDate IS NULL OR moveInDate IS NULL OR moveOutDate >= moveInDate),
    FOREIGN KEY (contractId) REFERENCES contracts(id) ON DELETE RESTRICT,
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Tang gia dinh ky / dieu chinh gia thue trong thoi gian hop dong
CREATE TABLE contract_rent_changes (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    contractId    BIGINT UNSIGNED NOT NULL,
    newRent       DECIMAL(15,2) NOT NULL,
    effectiveFrom DATE NOT NULL,
    reason        VARCHAR(255) NULL,
    createdBy     BIGINT UNSIGNED NULL,
    createdAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_rent_change (contractId, effectiveFrom),
    CONSTRAINT chk_rent_change CHECK (newRent >= 0),
    FOREIGN KEY (contractId) REFERENCES contracts(id) ON DELETE RESTRICT,
    FOREIGN KEY (createdBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Bien ban ban giao (nhan phong / tra phong)
CREATE TABLE handover_records (
    id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    contractId       BIGINT UNSIGNED NOT NULL,
    type             ENUM('move_in','move_out') NOT NULL,
    handoverAt       DATETIME NOT NULL,
    note             TEXT NULL,
    tenantSignedAt   DATETIME NULL,
    landlordSignedAt DATETIME NULL,
    recordedBy       BIGINT UNSIGNED NULL,
    createdAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_handover (contractId, type),
    FOREIGN KEY (contractId) REFERENCES contracts(id) ON DELETE RESTRICT,
    FOREIGN KEY (recordedBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE handover_items (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    handoverId      BIGINT UNSIGNED NOT NULL,
    roomAssetId     BIGINT UNSIGNED NULL,
    itemName        VARCHAR(100) NOT NULL,
    conditionStatus ENUM('good','damaged','needs_repair','missing') NOT NULL DEFAULT 'good',
    note            VARCHAR(255) NULL,
    photoUrl        VARCHAR(255) NULL,
    KEY idx_hi_handover (handoverId),
    FOREIGN KEY (handoverId) REFERENCES handover_records(id) ON DELETE CASCADE,
    FOREIGN KEY (roomAssetId) REFERENCES room_assets(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Yeu cau bao tra phong
CREATE TABLE move_out_requests (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    contractId          BIGINT UNSIGNED NOT NULL,
    requestedBy         BIGINT UNSIGNED NOT NULL,
    expectedMoveOutDate DATE NOT NULL,
    reason              VARCHAR(500) NULL,
    status              ENUM('pending','approved','rejected','canceled','completed') NOT NULL DEFAULT 'pending',
    rejectReason        VARCHAR(500) NULL,
    handledBy           BIGINT UNSIGNED NULL,
    handledAt           DATETIME NULL,
    createdAt           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_mo_contract (contractId, status),
    FOREIGN KEY (contractId) REFERENCES contracts(id) ON DELETE RESTRICT,
    FOREIGN KEY (requestedBy) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (handledBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- =====================================================================
-- PHAN 6: COC GIU PHONG
-- Chong 2 nguoi coc cung luc: trong transaction phai
--   SELECT ... FROM rooms WHERE id = ? FOR UPDATE, kiem tra status, roi moi tao coc
--   va chuyen rooms.status = 'reserved'.
-- =====================================================================

CREATE TABLE deposits (
    id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    depositCode      VARCHAR(30) NOT NULL,
    userId           BIGINT UNSIGNED NOT NULL,
    roomId           BIGINT UNSIGNED NOT NULL,
    rentalRequestId  BIGINT UNSIGNED NULL,
    contractId       BIGINT UNSIGNED NULL COMMENT 'Gan khi coc duoc chuyen thanh hop dong',
    amount           DECIMAL(15,2) NOT NULL,
    status           ENUM('pending','held','converted','refunded','forfeited','expired','canceled')
                     NOT NULL DEFAULT 'pending'
                     COMMENT 'pending=cho thanh toan; held=da nhan coc; converted=da tru vao hop dong',
    expiredAt        DATETIME NOT NULL,
    refundAmount     DECIMAL(15,2) NOT NULL DEFAULT 0,
    forfeitedAmount  DECIMAL(15,2) NOT NULL DEFAULT 0,
    refundReason     VARCHAR(500) NULL,
    refundedAt       DATETIME NULL,
    refundedBy       BIGINT UNSIGNED NULL,
    createdAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_deposit_code (depositCode),
    KEY idx_deposit_room (roomId, status),
    KEY idx_deposit_user (userId, status),
    KEY idx_deposit_expire (status, expiredAt),
    CONSTRAINT chk_deposit_amount CHECK (amount > 0),
    CONSTRAINT chk_deposit_split CHECK (refundAmount >= 0 AND forfeitedAmount >= 0
                                        AND refundAmount + forfeitedAmount <= amount),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (roomId) REFERENCES rooms(id) ON DELETE RESTRICT,
    FOREIGN KEY (rentalRequestId) REFERENCES rental_requests(id) ON DELETE SET NULL,
    FOREIGN KEY (contractId) REFERENCES contracts(id) ON DELETE RESTRICT,
    FOREIGN KEY (refundedBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- =====================================================================
-- PHAN 7: HOA DON, CHI SO DIEN NUOC
-- =====================================================================

CREATE TABLE bills (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    billCode        VARCHAR(30) NOT NULL,
    contractId      BIGINT UNSIGNED NOT NULL,
    landlordId      BIGINT UNSIGNED NOT NULL COMMENT 'Denormalize tu hop dong de truy van nhanh',
    billType        ENUM('monthly','first','final','adhoc') NOT NULL DEFAULT 'monthly'
                    COMMENT 'first=thang dau (tien le); final=quyet toan thanh ly',
    month           TINYINT UNSIGNED NOT NULL,
    year            SMALLINT UNSIGNED NOT NULL,
    periodStart     DATE NOT NULL,
    periodEnd       DATE NOT NULL,
    roomAmount      DECIMAL(15,2) NOT NULL DEFAULT 0,
    serviceAmount   DECIMAL(15,2) NOT NULL DEFAULT 0,
    otherAmount     DECIMAL(15,2) NOT NULL DEFAULT 0,
    discountAmount  DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'Gia tri duong',
    lateFee         DECIMAL(15,2) NOT NULL DEFAULT 0,
    totalAmount     DECIMAL(15,2) NOT NULL DEFAULT 0,
    paidAmount      DECIMAL(15,2) NOT NULL DEFAULT 0,
    status          ENUM('draft','unpaid','partial','paid','overdue','canceled') NOT NULL DEFAULT 'draft',
    dueDate         DATE NOT NULL,
    issuedAt        DATETIME NULL,
    paidAt          DATETIME NULL,
    note            VARCHAR(500) NULL,
    createdAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_bill_code (billCode),
    UNIQUE KEY uq_bill_period (contractId, billType, periodStart),
    KEY idx_bill_landlord (landlordId, status, dueDate),
    KEY idx_bill_status_due (status, dueDate),
    KEY idx_bill_contract (contractId, year, month),
    CONSTRAINT chk_bill_month CHECK (month BETWEEN 1 AND 12),
    CONSTRAINT chk_bill_period CHECK (periodEnd >= periodStart),
    CONSTRAINT chk_bill_amounts CHECK (roomAmount >= 0 AND serviceAmount >= 0 AND otherAmount >= 0
                                       AND discountAmount >= 0 AND lateFee >= 0),
    CONSTRAINT chk_bill_total CHECK (totalAmount = roomAmount + serviceAmount + otherAmount - discountAmount + lateFee),
    CONSTRAINT chk_bill_paid CHECK (paidAmount >= 0 AND paidAmount <= totalAmount),
    FOREIGN KEY (contractId) REFERENCES contracts(id) ON DELETE RESTRICT,
    FOREIGN KEY (landlordId) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE bill_details (
    id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    billId      BIGINT UNSIGNED NOT NULL,
    itemType    ENUM('room','service','other','discount','penalty','prorate') NOT NULL,
    serviceId   BIGINT UNSIGNED NULL,
    description VARCHAR(255) NOT NULL COMMENT 'Snapshot ten khoan muc',
    oldValue    DECIMAL(12,2) NULL,
    newValue    DECIMAL(12,2) NULL,
    quantity    DECIMAL(12,2) NOT NULL DEFAULT 1 COMMENT 'So su dung / so nguoi / so luong',
    unit        VARCHAR(50) NULL,
    unitPrice   DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'Snapshot don gia luc lap hoa don',
    subTotal    DECIMAL(15,2) NOT NULL COMMENT 'Am neu itemType = discount',
    KEY idx_bd_bill (billId),
    KEY idx_bd_service (serviceId),
    CONSTRAINT chk_bd_sign CHECK (
        (itemType = 'discount' AND subTotal <= 0) OR (itemType <> 'discount' AND subTotal >= 0)
    ),
    FOREIGN KEY (billId) REFERENCES bills(id) ON DELETE RESTRICT,
    FOREIGN KEY (serviceId) REFERENCES services(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Chi so dien nuoc. FK kep (roomId, serviceId) -> room_services: chi ghi duoc cho dich vu da gan vao phong
CREATE TABLE electric_water_usage (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    roomId        BIGINT UNSIGNED NOT NULL,
    serviceId     BIGINT UNSIGNED NOT NULL,
    readingType   ENUM('monthly','move_in','move_out') NOT NULL DEFAULT 'monthly',
    month         TINYINT UNSIGNED NOT NULL,
    year          SMALLINT UNSIGNED NOT NULL,
    oldValue      DECIMAL(12,2) NOT NULL DEFAULT 0,
    newValue      DECIMAL(12,2) NOT NULL DEFAULT 0,
    isMeterReset  BOOLEAN NOT NULL DEFAULT FALSE COMMENT 'Thay/reset dong ho: usageValue do ung dung tinh',
    usageValue    DECIMAL(12,2) NOT NULL DEFAULT 0,
    imageProof    VARCHAR(255) NULL,
    recordedBy    BIGINT UNSIGNED NULL,
    billId        BIGINT UNSIGNED NULL COMMENT 'Hoa don da tinh chi so nay (NULL = chua tinh)',
    createdAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_usage_period (roomId, serviceId, readingType, year, month),
    KEY idx_usage_unbilled (billId, roomId),
    KEY idx_usage_service (serviceId),
    CONSTRAINT chk_usage_month CHECK (month BETWEEN 1 AND 12),
    CONSTRAINT chk_usage_value CHECK (
        (isMeterReset = 0 AND newValue >= oldValue AND usageValue = newValue - oldValue)
        OR (isMeterReset = 1 AND usageValue >= 0)
    ),
    CONSTRAINT fk_usage_room_service FOREIGN KEY (roomId, serviceId)
        REFERENCES room_services(roomId, serviceId) ON DELETE RESTRICT,
    FOREIGN KEY (recordedBy) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (billId) REFERENCES bills(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- =====================================================================
-- PHAN 8: THANH TOAN (TRUC TIEP + QUA HE THONG), DOI SOAT CHU TRO
-- =====================================================================

CREATE TABLE payments (
    id                    BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    paymentCode           VARCHAR(30) NOT NULL COMMENT 'Ma/noi dung chuyen khoan de doi soat',
    billId                BIGINT UNSIGNED NULL,
    depositId             BIGINT UNSIGNED NULL,
    payerId               BIGINT UNSIGNED NOT NULL,
    landlordId            BIGINT UNSIGNED NOT NULL COMMENT 'Chu tro la ben thu huong cuoi cung',
    amount                DECIMAL(15,2) NOT NULL,
    collectionMode        ENUM('direct','platform') NOT NULL
                          COMMENT 'direct=tra thang cho chu tro; platform=chuyen qua he thong',
    method                ENUM('cash','bank_transfer','momo','zalopay','vnpay') NOT NULL DEFAULT 'bank_transfer',
    receiverBankAccountId BIGINT UNSIGNED NULL COMMENT 'TK nhan tien (chu tro hoac nen tang)',
    gatewayProvider       VARCHAR(30) NULL,
    gatewayTxnId          VARCHAR(100) NULL,
    transferContent       VARCHAR(255) NULL,
    proofImageUrl         VARCHAR(255) NULL,
    status                ENUM('pending','awaiting_confirmation','success','failed','canceled','refunded')
                          NOT NULL DEFAULT 'pending'
                          COMMENT 'awaiting_confirmation = nguoi thue da bao da tra, cho chu tro xac nhan',
    idempotencyKey        VARCHAR(64) NULL,
    confirmedBy           BIGINT UNSIGNED NULL,
    confirmedAt           DATETIME NULL,
    rejectReason          VARCHAR(500) NULL,
    paidAt                DATETIME NULL,
    gatewayPayload        JSON NULL,
    createdAt             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_payment_code (paymentCode),
    UNIQUE KEY uq_payment_gateway_txn (gatewayProvider, gatewayTxnId),
    UNIQUE KEY uq_payment_idempotency (idempotencyKey),
    KEY idx_payment_bill (billId, status),
    KEY idx_payment_deposit (depositId, status),
    KEY idx_payment_landlord (landlordId, collectionMode, status, createdAt),
    KEY idx_payment_payer (payerId, createdAt),
    CONSTRAINT chk_payment_amount CHECK (amount > 0),
    CONSTRAINT chk_payment_target CHECK ((billId IS NOT NULL) + (depositId IS NOT NULL) = 1),
    CONSTRAINT chk_payment_cash CHECK (method <> 'cash' OR collectionMode = 'direct'),
    FOREIGN KEY (billId) REFERENCES bills(id) ON DELETE RESTRICT,
    FOREIGN KEY (depositId) REFERENCES deposits(id) ON DELETE RESTRICT,
    FOREIGN KEY (payerId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (landlordId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (receiverBankAccountId) REFERENCES bank_accounts(id) ON DELETE SET NULL,
    FOREIGN KEY (confirmedBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Log webhook cong thanh toan: UNIQUE(provider, eventId) chong xu ly trung
CREATE TABLE payment_webhook_events (
    id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    provider       VARCHAR(30) NOT NULL,
    eventId        VARCHAR(100) NOT NULL,
    paymentId      BIGINT UNSIGNED NULL,
    payload        JSON NOT NULL,
    signatureValid BOOLEAN NOT NULL DEFAULT FALSE,
    status         ENUM('received','processed','failed','ignored') NOT NULL DEFAULT 'received',
    errorMessage   VARCHAR(500) NULL,
    receivedAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    processedAt    DATETIME NULL,
    UNIQUE KEY uq_webhook_event (provider, eventId),
    KEY idx_webhook_status (status, receivedAt),
    FOREIGN KEY (paymentId) REFERENCES payments(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Nen tang tra lai tien cho chu tro (chi cho cac payment collectionMode='platform')
CREATE TABLE landlord_payouts (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    payoutCode    VARCHAR(30) NOT NULL,
    landlordId    BIGINT UNSIGNED NOT NULL,
    bankAccountId BIGINT UNSIGNED NULL,
    grossAmount   DECIMAL(15,2) NOT NULL,
    platformFee   DECIMAL(15,2) NOT NULL DEFAULT 0,
    netAmount     DECIMAL(15,2) NOT NULL,
    status        ENUM('pending','processing','paid','failed','canceled') NOT NULL DEFAULT 'pending',
    transferRef   VARCHAR(100) NULL,
    paidAt        DATETIME NULL,
    paidBy        BIGINT UNSIGNED NULL,
    note          VARCHAR(500) NULL,
    createdAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_payout_code (payoutCode),
    KEY idx_payout_landlord (landlordId, status),
    CONSTRAINT chk_payout_amounts CHECK (grossAmount > 0 AND platformFee >= 0 AND netAmount = grossAmount - platformFee),
    FOREIGN KEY (landlordId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (bankAccountId) REFERENCES bank_accounts(id) ON DELETE SET NULL,
    FOREIGN KEY (paidBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- UNIQUE(paymentId): 1 khoan thanh toan chi duoc doi soat 1 lan
CREATE TABLE payout_items (
    id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    payoutId   BIGINT UNSIGNED NOT NULL,
    paymentId  BIGINT UNSIGNED NOT NULL,
    amount     DECIMAL(15,2) NOT NULL,
    fee        DECIMAL(15,2) NOT NULL DEFAULT 0,
    UNIQUE KEY uq_payout_payment (paymentId),
    KEY idx_payout_items (payoutId),
    CONSTRAINT chk_payout_item CHECK (amount > 0 AND fee >= 0 AND fee <= amount),
    FOREIGN KEY (payoutId) REFERENCES landlord_payouts(id) ON DELETE RESTRICT,
    FOREIGN KEY (paymentId) REFERENCES payments(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- Quyet toan khi thanh ly hop dong (tru coc, hu hong, dien nuoc cuoi)
CREATE TABLE contract_settlements (
    id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    contractId       BIGINT UNSIGNED NOT NULL,
    finalBillId      BIGINT UNSIGNED NULL,
    depositHeld      DECIMAL(15,2) NOT NULL DEFAULT 0,
    damageDeduction  DECIMAL(15,2) NOT NULL DEFAULT 0,
    unpaidDeduction  DECIMAL(15,2) NOT NULL DEFAULT 0,
    otherDeduction   DECIMAL(15,2) NOT NULL DEFAULT 0,
    refundAmount     DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'Hoan lai cho nguoi thue',
    amountDue        DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'Nguoi thue con phai tra them',
    status           ENUM('draft','confirmed','completed') NOT NULL DEFAULT 'draft',
    settledBy        BIGINT UNSIGNED NULL,
    settledAt        DATETIME NULL,
    note             TEXT NULL,
    createdAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_settlement_contract (contractId),
    CONSTRAINT chk_settlement CHECK (
        depositHeld >= 0 AND damageDeduction >= 0 AND unpaidDeduction >= 0 AND otherDeduction >= 0
        AND refundAmount >= 0 AND amountDue >= 0 AND refundAmount <= depositHeld
    ),
    FOREIGN KEY (contractId) REFERENCES contracts(id) ON DELETE RESTRICT,
    FOREIGN KEY (finalBillId) REFERENCES bills(id) ON DELETE SET NULL,
    FOREIGN KEY (settledBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- =====================================================================
-- PHAN 9: BAO HONG / SUA CHUA
-- =====================================================================

CREATE TABLE maintenance_requests (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    roomId        BIGINT UNSIGNED NOT NULL,
    contractId    BIGINT UNSIGNED NULL,
    tenantId      BIGINT UNSIGNED NOT NULL,
    title         VARCHAR(255) NOT NULL,
    description   TEXT NULL,
    priority      ENUM('low','medium','high','urgent') NOT NULL DEFAULT 'low',
    status        ENUM('open','assigned','processing','fixed','rejected','canceled') NOT NULL DEFAULT 'open',
    assignedTo    BIGINT UNSIGNED NULL,
    rejectReason  VARCHAR(500) NULL,
    estimatedCost DECIMAL(15,2) NULL,
    actualCost    DECIMAL(15,2) NULL,
    costBearer    ENUM('landlord','tenant','none') NOT NULL DEFAULT 'none',
    resolvedAt    DATETIME NULL,
    createdAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_mr_room (roomId, status),
    KEY idx_mr_tenant (tenantId, status),
    KEY idx_mr_assigned (assignedTo, status),
    CONSTRAINT chk_mr_cost CHECK ((estimatedCost IS NULL OR estimatedCost >= 0) AND (actualCost IS NULL OR actualCost >= 0)),
    FOREIGN KEY (roomId) REFERENCES rooms(id) ON DELETE RESTRICT,
    FOREIGN KEY (contractId) REFERENCES contracts(id) ON DELETE SET NULL,
    FOREIGN KEY (tenantId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (assignedTo) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE maintenance_images (
    id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    requestId  BIGINT UNSIGNED NOT NULL,
    imageUrl   VARCHAR(255) NOT NULL,
    createdAt  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_mi_request (requestId),
    FOREIGN KEY (requestId) REFERENCES maintenance_requests(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE maintenance_comments (
    id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    requestId  BIGINT UNSIGNED NOT NULL,
    userId     BIGINT UNSIGNED NOT NULL,
    message    TEXT NOT NULL,
    createdAt  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_mc_request (requestId, createdAt),
    FOREIGN KEY (requestId) REFERENCES maintenance_requests(id) ON DELETE CASCADE,
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- =====================================================================
-- PHAN 10: TUONG TAC (YEU THICH, DANH GIA, BAO CAO, CHAT)
-- =====================================================================

CREATE TABLE favorites (
    userId     BIGINT UNSIGNED NOT NULL,
    roomId     BIGINT UNSIGNED NOT NULL,
    createdAt  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (userId, roomId),
    KEY idx_fav_room (roomId),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (roomId) REFERENCES rooms(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Moi hop dong chi danh gia 1 lan (chi nguoi da thue that moi duoc danh gia)
CREATE TABLE reviews (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    houseId       BIGINT UNSIGNED NOT NULL,
    userId        BIGINT UNSIGNED NOT NULL,
    contractId    BIGINT UNSIGNED NOT NULL,
    rating        TINYINT UNSIGNED NOT NULL,
    comment       TEXT NULL,
    status        ENUM('visible','hidden') NOT NULL DEFAULT 'visible',
    landlordReply TEXT NULL,
    repliedAt     DATETIME NULL,
    createdAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_review_contract (contractId),
    KEY idx_review_house (houseId, status, createdAt),
    CONSTRAINT chk_review_rating CHECK (rating BETWEEN 1 AND 5),
    FOREIGN KEY (houseId) REFERENCES houses(id) ON DELETE RESTRICT,
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (contractId) REFERENCES contracts(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE reports (
    id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    reporterId  BIGINT UNSIGNED NOT NULL,
    targetType  ENUM('house','room','review','user') NOT NULL,
    targetId    BIGINT UNSIGNED NOT NULL,
    reason      ENUM('fraud','wrong_info','inappropriate','spam','other') NOT NULL,
    description TEXT NULL,
    status      ENUM('open','reviewing','resolved','dismissed') NOT NULL DEFAULT 'open',
    handledBy   BIGINT UNSIGNED NULL,
    handledAt   DATETIME NULL,
    createdAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_report_once (reporterId, targetType, targetId),
    KEY idx_report_target (targetType, targetId, status),
    KEY idx_report_status (status, createdAt),
    FOREIGN KEY (reporterId) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (handledBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE conversations (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    houseId       BIGINT UNSIGNED NOT NULL,
    roomId        BIGINT UNSIGNED NULL,
    tenantId      BIGINT UNSIGNED NOT NULL,
    landlordId    BIGINT UNSIGNED NOT NULL,
    lastMessageAt DATETIME NULL,
    createdAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_conversation (houseId, tenantId),
    KEY idx_conv_tenant (tenantId, lastMessageAt),
    KEY idx_conv_landlord (landlordId, lastMessageAt),
    FOREIGN KEY (houseId) REFERENCES houses(id) ON DELETE CASCADE,
    FOREIGN KEY (roomId) REFERENCES rooms(id) ON DELETE SET NULL,
    FOREIGN KEY (tenantId) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (landlordId) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE messages (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    conversationId  BIGINT UNSIGNED NOT NULL,
    senderId        BIGINT UNSIGNED NOT NULL,
    body            TEXT NULL,
    attachmentUrl   VARCHAR(255) NULL,
    readAt          DATETIME NULL,
    createdAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_msg_conversation (conversationId, id),
    CONSTRAINT chk_msg_content CHECK (body IS NOT NULL OR attachmentUrl IS NOT NULL),
    FOREIGN KEY (conversationId) REFERENCES conversations(id) ON DELETE CASCADE,
    FOREIGN KEY (senderId) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- PHAN 11: THONG BAO & NHAT KY HOAT DONG
-- =====================================================================

CREATE TABLE notifications (
    id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    userId       BIGINT UNSIGNED NOT NULL,
    title        VARCHAR(255) NOT NULL,
    message      TEXT NULL,
    type         ENUM('bill','payment','contract','deposit','request','maintenance','system') NOT NULL DEFAULT 'system',
    relatedType  VARCHAR(50) NULL COMMENT 'bill, contract, maintenance_request...',
    relatedId    BIGINT UNSIGNED NULL COMMENT 'Bam vao thong bao -> toi doi tuong lien quan',
    channels     SET('in_app','push','email','sms') NOT NULL DEFAULT 'in_app',
    isRead       BOOLEAN NOT NULL DEFAULT FALSE,
    readAt       DATETIME NULL,
    createdAt    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_notif_user (userId, isRead, createdAt),
    KEY idx_notif_related (relatedType, relatedId),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE activity_logs (
    id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    userId       BIGINT UNSIGNED NULL,
    actionType   VARCHAR(50) NOT NULL,
    entityType   VARCHAR(50) NULL,
    entityId     BIGINT UNSIGNED NULL,
    description  TEXT NULL,
    oldData      JSON NULL,
    newData      JSON NULL,
    ipAddress    VARCHAR(45) NULL,
    userAgent    VARCHAR(255) NULL,
    createdAt    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_log_user (userId, createdAt),
    KEY idx_log_entity (entityType, entityId, createdAt),
    KEY idx_log_created (createdAt),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- =====================================================================
-- DU LIEU KHOI TAO TOI THIEU
-- =====================================================================

INSERT INTO app_settings (id, appName, defaultCommissionPercent, depositHoldHours)
VALUES (1, 'Rental Management System', 0, 24);

INSERT INTO amenities (name, icon) VALUES
    ('Điều hòa', 'air-conditioner'),
    ('Nóng lạnh', 'water-heater'),
    ('Wifi', 'wifi'),
    ('Gác lửng', 'loft'),
    ('Ban công', 'balcony'),
    ('Tủ lạnh', 'fridge'),
    ('Máy giặt', 'washing-machine'),
    ('Giường', 'bed'),
    ('Tủ quần áo', 'wardrobe'),
    ('Bếp', 'kitchen'),
    ('Chỗ để xe', 'parking'),
    ('Thang máy', 'elevator'),
    ('Camera an ninh', 'camera');

-- =====================================================================
-- LUU Y CHO TANG UNG DUNG (khong the rang buoc bang SQL thuan)
--  1. Cong tien: bills.paidAmount va bills.status chi cap nhat TRONG CUNG transaction
--     voi viec payments.status -> 'success'.
--  2. Job dinh ky: bills 'unpaid' qua dueDate -> 'overdue' (+ lateFee);
--     deposits 'pending' qua expiredAt -> 'expired' va tra rooms.status ve 'available'.
--  3. Chi cho phep payments.collectionMode phu hop houses.allowDirectPayment /
--     allowPlatformPayment cua nha chua phong do.
--  4. rooms.status / currentPeople dong bo voi contracts + contract_occupants.
--  5. Xoa tai khoan/phong/nha: dung deletedAt, khong DELETE cung.
--  6. Khi doi services.price: ghi them 1 dong service_price_history.
-- =====================================================================
