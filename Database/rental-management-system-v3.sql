-- =====================================================================
-- RENTAL MANAGEMENT SYSTEM - PRODUCTION SCHEMA (v3)
-- Yêu cầu: MySQL 8.0.16+ (cần CHECK constraint thật sự). Engine InnoDB.
--
-- Mô hình nghiệp vụ:
--   * Nền tảng NHIỀU chủ trọ (landlord), mỗi chủ trọ có nhiều nhà (houses).
--   * Dịch vụ (điện/nước/wifi...) cấu hình THEO TỪNG NHÀ.
--   * 1 phòng chỉ có tối đa 1 hợp đồng đang mở (draft/pending_signature/active).
--     Ở ghép = 1 hợp đồng + nhiều người ở (contract_occupants), 1 người đại diện.
--   * Thanh toán 2 chế độ (payments.collectionMode):
--       'direct'   : người thuê trả thẳng cho chủ trọ (tiền mặt hoặc CK vào TK chủ trọ),
--                    chủ trọ xác nhận (confirmedBy/confirmedAt).
--       'platform' : người thuê chuyển qua hệ thống (TK nền tảng / cổng thanh toán),
--                    xác nhận tự động qua webhook; nền tảng đối soát và trả lại
--                    chủ trọ qua landlord_payouts (trừ hoa hồng).
--   * Không xóa cứng dữ liệu tài chính: FK dùng RESTRICT + soft delete (deletedAt).
--   * Mọi thời gian lưu theo UTC.
--
-- SO KHÁC v2 -> v3:
--   + A1: deposits thêm unique chống 2 người cọc cùng 1 phòng (activeKey).
--   + A2: giữ CHECK tổng hóa đơn + runbook bắt buộc tính tiền bằng DECIMAL.
--   + A3: bảng payment_allocations - 1 lần chuyển khoản trả được NHIỀU bill.
--   + A4: bảng payment_refunds - hoàn tiền chi tiết qua cổng thanh toán.
--   + A5: conversations cho phép 1 tenant chat NHIỀU phòng trong cùng nhà.
--   + A6: index idx_rr_calendar cho truy vấn lịch hẹn theo ngày.
--   + A7: app_settings thêm currency, timeZone, lateFeePercent, lateFeeGraceDays.
--   + A8: ghi chú chuẩn hoá tiếng Việt cho fulltext search.
--   + A9: sessions + refresh token rotation/reuse detection (phát hiện lộ refresh token).
--   + C1: RBAC chuẩn — xóa ENUM users.role, thay bằng roles + permissions (25+ code) + role_permissions + user_roles + JSON cache (roles, permissions) trên users. Phân quyền linh hoạt và mở rộng không cắt dây DB.
--   + B1: runbook production ở cuối file.
-- =====================================================================

SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS rental_management_system
    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE rental_management_system;

-- =====================================================================
-- PHẦN 1: NGƯỜI DÙNG & XÁC THỰC
-- =====================================================================

CREATE TABLE users (
    id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    fullName          VARCHAR(255) NOT NULL,
    phone             VARCHAR(20)  NOT NULL,
    email             VARCHAR(100) NULL,
    password          VARCHAR(255) NOT NULL COMMENT 'Hash bcrypt/argon2, KHÔNG lưu plaintext',
    avatar            VARCHAR(255) NULL,
    status            ENUM('active','locked','pending_landlord_upgrade') NOT NULL DEFAULT 'active',
    phoneVerifiedAt   DATETIME NULL,
    emailVerifiedAt   DATETIME NULL,
    lastLoginAt       DATETIME NULL,
    failedLoginCount  TINYINT UNSIGNED NOT NULL DEFAULT 0,
    lockedUntil       DATETIME NULL,
    deletedAt         DATETIME NULL COMMENT 'Soft delete. Khi xóa: ẩn danh phone/email để giải phóng UNIQUE',
    createdAt         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_users_phone (phone),
    UNIQUE KEY uq_users_email (email),
    KEY idx_users_status (status)
) ENGINE=InnoDB;

-- Thông tin định danh (nhạy cảm: nên mã hoá ở tầng ứng dụng, hạn chế quyền truy cập)
CREATE TABLE user_identities (
    userId            BIGINT UNSIGNED PRIMARY KEY,
    idCardNumber      VARCHAR(255) NULL,
    idCardHash        CHAR(64) NULL COMMENT 'HMAC-SHA256 cố định của số CCCD (blind index) để chống trùng khi idCardNumber được mã hóa ngẫu nhiên',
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
    UNIQUE KEY uq_identity_idcard_hash (idCardHash),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB COMMENT 'Khi xóa mềm tài khoản phải đặt idCardNumber và idCardHash = NULL';

-- Hồ sơ chủ trọ + duyệt KYC bởi admin
CREATE TABLE landlord_profiles (
    userId             BIGINT UNSIGNED PRIMARY KEY,
    displayName        VARCHAR(255) NULL,
    taxCode            VARCHAR(20) NULL,
    kycStatus          ENUM('pending','approved','rejected','suspended') NOT NULL DEFAULT 'pending',
    rejectReason       VARCHAR(500) NULL,
    reviewedBy         BIGINT UNSIGNED NULL,
    reviewedAt         DATETIME NULL,
    commissionPercent  DECIMAL(5,2) NULL COMMENT 'NULL = dùng app_settings.defaultCommissionPercent',
    createdAt          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_landlord_kyc (kycStatus),
    CONSTRAINT chk_landlord_commission CHECK (commissionPercent IS NULL OR commissionPercent BETWEEN 0 AND 100),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (reviewedBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE otp_codes (
    id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    target      VARCHAR(100) NOT NULL COMMENT 'Số điện thoại hoặc email',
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

-- A9: Phiên đăng nhập. Là nguồn sự thật cho thu hồi phiên và quản lý thiết bị.
-- Access token (JWT) mang claim sid = sessions.id nhưng KHÔNG tra DB khi verify
-- (access token giữ stateless). sessions chỉ dùng ở luồng refresh/logout/quản lý phiên.
CREATE TABLE sessions (
    id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    userId            BIGINT UNSIGNED NOT NULL,
    userAgent         VARCHAR(255) NULL,
    ipAddress         VARCHAR(45) NULL,
    absoluteExpiresAt DATETIME NOT NULL COMMENT 'Chặn phiên sống vô hạn (vd 30 ngày kể từ login)',
    lastUsedAt        DATETIME NULL COMMENT 'Cập nhật mỗi lần refresh thành công',
    revokedAt         DATETIME NULL,
    revokeReason      ENUM('logout','logout_all','reuse_detected','admin','password_change','expired') NULL,
    createdAt         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_session_user (userId, revokedAt),
    KEY idx_session_expire (absoluteExpiresAt),
    CONSTRAINT chk_session_revoke CHECK (
        (revokedAt IS NULL AND revokeReason IS NULL)
        OR (revokedAt IS NOT NULL AND revokeReason IS NOT NULL)
    ),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- A9: Refresh token rotation + phát hiện tái sử dụng.
-- Luồng: mỗi lần refresh, token cũ bị đánh dấu usedAt/revokedAt ('rotated') và
-- sinh token mới CÙNG sessionId; parentTokenId/replacedByTokenId nối chuỗi.
-- Nếu một token đã dùng/đã revoke lại được gửi lên lần nữa => dấu hiệu bị lộ
-- => revoke toàn bộ phiên (sessions.revokeReason = 'reuse_detected').
-- Chỉ lưu SHA-256 hash của token gốc, KHÔNG lưu token gốc.
CREATE TABLE refresh_tokens (
    id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    userId            BIGINT UNSIGNED NOT NULL COMMENT 'Denormalize từ sessions.userId để truy vấn nhanh',
    sessionId         BIGINT UNSIGNED NOT NULL,
    tokenHash         VARCHAR(255) NOT NULL COMMENT 'SHA-256 hoặc base64 hash của token gốc — đủ dài cho mọi thuật toán hash',
    parentTokenId     BIGINT UNSIGNED NULL COMMENT 'Token đã sinh ra token này',
    replacedByTokenId BIGINT UNSIGNED NULL COMMENT 'Token kế tiếp được cấp khi rotate',
    userAgent         VARCHAR(255) NULL,
    ipAddress         VARCHAR(45) NULL,
    expiresAt         DATETIME NOT NULL,
    usedAt            DATETIME NULL COMMENT 'Đã dùng để rotate (single-use)',
    revokedAt         DATETIME NULL,
    revokeReason      ENUM('logout','logout_all','rotated','reuse_detected','admin','password_change','expired') NULL,
    reuseDetectedAt   DATETIME NULL COMMENT 'Thời điểm token này bị phát hiện dùng lại sau khi đã rotate',
    createdAt         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_refresh_token (tokenHash),
    KEY idx_refresh_session (sessionId, revokedAt),
    KEY idx_refresh_user (userId, revokedAt),
    KEY idx_refresh_expires (expiresAt),
    CONSTRAINT chk_refresh_used CHECK (usedAt IS NULL OR revokedAt IS NOT NULL),
    CONSTRAINT chk_refresh_revoke CHECK (
        (revokedAt IS NULL AND revokeReason IS NULL)
        OR (revokedAt IS NOT NULL AND revokeReason IS NOT NULL)
    ),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (sessionId) REFERENCES sessions(id) ON DELETE CASCADE,
    FOREIGN KEY (parentTokenId) REFERENCES refresh_tokens(id) ON DELETE SET NULL,
    FOREIGN KEY (replacedByTokenId) REFERENCES refresh_tokens(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- A9: Nhật ký sự kiện bảo mật (đăng nhập, refresh, phát hiện tái sử dụng, thu hồi phiên).
CREATE TABLE security_events (
    id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    userId     BIGINT UNSIGNED NULL,
    sessionId  BIGINT UNSIGNED NULL,
    type       ENUM('login','login_failed','refresh','refresh_rejected','reuse_detected',
                    'logout','logout_all','session_revoked') NOT NULL,
    ipAddress  VARCHAR(45) NULL,
    userAgent  VARCHAR(255) NULL,
    detail     JSON NULL COMMENT 'Vd: tokenId, sessionId, lý do',
    createdAt  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_se_user (userId, createdAt),
    KEY idx_se_session (sessionId, createdAt),
    KEY idx_se_type (type, createdAt),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (sessionId) REFERENCES sessions(id) ON DELETE SET NULL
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
-- PHẦN 1B: MÔ HÌNH RBAC CHUẨN (THAY THẾ users.role ENUM)
-- =====================================================================
CREATE TABLE roles (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(50) NOT NULL UNIQUE COMMENT 'Stable identifier — không bao giờ thay (admin, landlord_manager...). Ứng dụng dùng code này để tra quyền',
    displayName   VARCHAR(100) NOT NULL COMMENT 'Tên hiển thị người dùng',
    description   VARCHAR(255) NULL,
    isSystem      BOOLEAN NOT NULL DEFAULT FALSE COMMENT 'Vai trò hệ thống: không cho xóa bằng giao diện người dùng',
    scopeType     ENUM('platform','self','house') NOT NULL COMMENT 'platform=toàn hệ thống; self=dữ liệu của chính mình (chủ trọ/người thuê); house=gắn với 1 nhà cụ thể',
    createdAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_role_scope (id, scopeType),
    CONSTRAINT chk_role_name CHECK (LENGTH(TRIM(name)) > 0)
) ENGINE=InnoDB COMMENT '6 vai trò hệ thống: admin, landlord_manager, tenant, house_manager, house_caretaker, house_accountant';

CREATE TABLE permissions (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code          VARCHAR(100) NOT NULL UNIQUE COMMENT 'Stable permission code — không thay đổi (bill:view_unpaid, contract:terminate...). Ứng dụng dùng code để kiểm tra quyền',
    module        VARCHAR(50) NOT NULL COMMENT 'Module phân quyền: bill, contract, house, room, payment, deposit, accounts... — giúp dễ mở rộng',
    action        VARCHAR(50) NOT NULL COMMENT 'Hành động chi tiết: view, edit, create, delete, approve, reject, confirm...',
    description   VARCHAR(255) NULL,
    isActive       BOOLEAN NOT NULL DEFAULT TRUE COMMENT 'Vô hiệu hóa permission cũ mà không xóa (giữ lịch sử)',
    createdAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_perm_module (module)
) ENGINE=InnoDB COMMENT 'Permission theo quy ước module:action 2 tầng';

CREATE TABLE role_permissions (
    roleId        BIGINT UNSIGNED NOT NULL,
    permissionId  BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (roleId, permissionId),
    FOREIGN KEY (roleId) REFERENCES roles(id) ON DELETE CASCADE,
    FOREIGN KEY (permissionId) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB COMMENT 'Junction nhiều-nhiều: mỗi role có thể có nhiều permission, mỗi permission thuộc nhiều role';

-- =====================================================================
-- PHẦN 2: CẤU HÌNH HỆ THỐNG & TÀI KHOẢN NGÂN HÀNG
-- =====================================================================

-- Chỉ dùng 1 dòng (id = 1)
CREATE TABLE app_settings (
    id                         TINYINT UNSIGNED PRIMARY KEY DEFAULT 1,
    appName                    VARCHAR(100) NOT NULL,
    logoUrl                    VARCHAR(255) NULL,
    supportPhone               VARCHAR(20) NULL,
    supportEmail               VARCHAR(100) NULL,
    currency                   CHAR(3) NOT NULL DEFAULT 'VND' COMMENT 'ISO 4217',
    timeZone                   VARCHAR(50) NOT NULL DEFAULT 'Asia/Ho_Chi_Minh' COMMENT 'Chỉ để hiển thị; dữ liệu vẫn lưu UTC',
    defaultCommissionPercent   DECIMAL(5,2) NOT NULL DEFAULT 0,
    depositHoldHours           INT UNSIGNED NOT NULL DEFAULT 24 COMMENT 'Thời gian giữ cọc cho thanh toán',
    lateFeePercent             DECIMAL(5,2) NOT NULL DEFAULT 0 COMMENT 'Phí phạt quá hạn (% trên tổng hóa đơn)',
    lateFeeGraceDays           TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Số ngày được miễn phạt',
    updatedAt                  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_settings_single_row CHECK (id = 1),
    CONSTRAINT chk_settings_commission CHECK (defaultCommissionPercent BETWEEN 0 AND 100),
    CONSTRAINT chk_settings_latefee CHECK (lateFeePercent BETWEEN 0 AND 100),
    CONSTRAINT chk_settings_grace CHECK (lateFeeGraceDays BETWEEN 0 AND 30)
) ENGINE=InnoDB;

-- TK ngân hàng của nền tảng (ownerType='platform') và của từng chủ trọ
CREATE TABLE bank_accounts (
    id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    ownerType      ENUM('platform','landlord') NOT NULL,
    userId         BIGINT UNSIGNED NULL COMMENT 'Chủ trọ sở hữu; NULL nếu là TK nền tảng',
    bankName       VARCHAR(100) NOT NULL,
    bankBin        VARCHAR(10) NULL COMMENT 'Mã BIN để sinh VietQR',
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
-- PHẦN 3: NHÀ TRỌ, PHÒNG, TIỆN ÍCH, TÀI SẢN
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
    slug                  VARCHAR(255) NOT NULL COMMENT 'URL thân thiện / SEO',
    address               VARCHAR(255) NOT NULL COMMENT 'Số nhà, tên đường',
    wardCode              VARCHAR(10) NULL,
    wardName              VARCHAR(100) NULL,
    districtCode          VARCHAR(10) NULL,
    districtName          VARCHAR(100) NULL,
    provinceCode          VARCHAR(10) NOT NULL,
    provinceName          VARCHAR(100) NOT NULL,
    latitude              DECIMAL(10,7) NULL,
    longitude             DECIMAL(10,7) NULL,
    description           TEXT NULL,
    rules                 TEXT NULL COMMENT 'Nội quy',
    parkingInfo           VARCHAR(255) NULL,
    curfewInfo            VARCHAR(255) NULL COMMENT 'Giờ giấc ra vào',
    listingStatus         ENUM('draft','pending_review','published','hidden','rejected') NOT NULL DEFAULT 'draft',
    rejectReason          VARCHAR(500) NULL,
    reviewedBy            BIGINT UNSIGNED NULL,
    reviewedAt            DATETIME NULL,
    viewCount             INT UNSIGNED NOT NULL DEFAULT 0,
    allowDirectPayment    BOOLEAN NOT NULL DEFAULT TRUE  COMMENT 'Cho phép trả trực tiếp cho chủ trọ',
    allowPlatformPayment  BOOLEAN NOT NULL DEFAULT TRUE  COMMENT 'Cho phép chuyển khoản qua hệ thống',
    defaultBankAccountId  BIGINT UNSIGNED NULL COMMENT 'TK chủ trọ nhận tiền khi trả trực tiếp',
    deletedAt             DATETIME NULL,
    createdAt             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_house_slug (slug),
    KEY idx_house_landlord (landlordId),
    KEY idx_house_listing (listingStatus, provinceCode, districtCode),
    KEY idx_house_geo (latitude, longitude),
    -- A8: Fulltext tiếng Việt. Chuẩn MySQL không khớp "phong" với "phòng".
    -- Ứng dụng PHẢI chuẩn hoá bỏ dấu (và cả khoảng trắng thừa) vào cột riêng
    -- hoặc bỏ dấu trước khi gọi MATCH(name, address) AGAINST(...).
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

CREATE TABLE user_roles (
    id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    userId      BIGINT UNSIGNED NOT NULL,
    roleId      BIGINT UNSIGNED NOT NULL,
    scopeType   ENUM('platform','self','house') NOT NULL COMMENT 'Bản sao roles.scopeType; FK kép đảm bảo luôn khớp',
    houseId     BIGINT UNSIGNED NULL COMMENT 'Bắt buộc khi scopeType=house, NULL với scope khác',
    grantedBy   BIGINT UNSIGNED NULL,
    grantedAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expiresAt   DATETIME NULL,
    revokedAt   DATETIME NULL,
    houseKey    BIGINT UNSIGNED AS (COALESCE(houseId, 0)) STORED,
    activeKey   TINYINT AS (IF(revokedAt IS NULL, 1, NULL)) STORED,
    UNIQUE KEY uq_user_role_active (userId, roleId, houseKey, activeKey),
    KEY idx_ur_user (userId, activeKey),
    KEY idx_ur_house (houseId, activeKey),
    KEY idx_ur_role (roleId),
    CONSTRAINT chk_ur_scope CHECK (
        (scopeType = 'house' AND houseId IS NOT NULL) OR (scopeType <> 'house' AND houseId IS NULL)
    ),
    CONSTRAINT fk_ur_role FOREIGN KEY (roleId, scopeType) REFERENCES roles(id, scopeType) ON DELETE RESTRICT,
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (houseId) REFERENCES houses(id) ON DELETE RESTRICT,
    FOREIGN KEY (grantedBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB COMMENT 'RBAC: gán vai trò cho người dùng, có thể gỡ bằng revokedAt';

CREATE TABLE rooms (
    id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    houseId        BIGINT UNSIGNED NOT NULL,
    roomNumber     VARCHAR(50) NOT NULL,
    floor          TINYINT NULL,
    priceRoom      DECIMAL(15,2) NOT NULL COMMENT 'Giá niêm yết hiện tại; giá thật nằm ở contracts.monthlyRent',
    depositAmount  DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'Tiền cọc đề nghị',
    area           DECIMAL(6,2) NULL,
    maxPeople      TINYINT UNSIGNED NOT NULL DEFAULT 1,
    currentPeople  TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Cập nhật trong transaction cùng contract_occupants',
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

-- Tài sản trong phòng (đối chiếu khi bàn giao / trả phòng)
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
-- PHẦN 4: DỊCH VỤ (THEO TỪNG NHÀ)
-- =====================================================================

CREATE TABLE services (
    id        BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    houseId   BIGINT UNSIGNED NOT NULL,
    name      VARCHAR(100) NOT NULL,
    unit      VARCHAR(50) NOT NULL COMMENT 'kWh, m3, người, phòng, xe',
    price     DECIMAL(15,2) NOT NULL COMMENT 'Đơn giá hiện hành',
    calcType  ENUM('meter','per_person','per_room','per_quantity') NOT NULL DEFAULT 'per_room'
              COMMENT 'meter=theo chỉ số; per_person=theo đầu người; per_room=cố định/phòng; per_quantity=theo số lượng (xe...)',
    isActive  BOOLEAN NOT NULL DEFAULT TRUE,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_service_name (houseId, name),
    UNIQUE KEY uq_service_house (id, houseId),
    CONSTRAINT chk_service_price CHECK (price >= 0),
    FOREIGN KEY (houseId) REFERENCES houses(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- Lịch sử đổi giá (ứng dụng ghi 1 dòng mỗi khi sửa services.price)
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

-- Dịch vụ áp dụng cho phòng. FK kép (…, houseId) đảm bảo dịch vụ và phòng CÙNG 1 NHÀ
CREATE TABLE room_services (
    roomId      BIGINT UNSIGNED NOT NULL,
    serviceId   BIGINT UNSIGNED NOT NULL,
    houseId     BIGINT UNSIGNED NOT NULL,
    quantity    DECIMAL(10,2) NOT NULL DEFAULT 1 COMMENT 'Vd: 2 xe máy',
    customPrice DECIMAL(15,2) NULL COMMENT 'Giá riêng cho phòng; NULL = dùng services.price',
    createdAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (roomId, serviceId),
    KEY idx_rs_service (serviceId, houseId),
    CONSTRAINT chk_rs_quantity CHECK (quantity > 0),
    CONSTRAINT chk_rs_price CHECK (customPrice IS NULL OR customPrice >= 0),
    CONSTRAINT fk_rs_room FOREIGN KEY (roomId, houseId) REFERENCES rooms(id, houseId) ON DELETE CASCADE,
    CONSTRAINT fk_rs_service FOREIGN KEY (serviceId, houseId) REFERENCES services(id, houseId) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- PHẦN 5: YÊU CẦU XEM PHÒNG, HỢP ĐỒNG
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
    -- A6: lịch hẹn theo ngày (của landlord/admin "hôm nay có ai xem phòng?")
    KEY idx_rr_calendar (status, appointmentDate),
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
    tenantId              BIGINT UNSIGNED NOT NULL COMMENT 'Người đại diện ký hợp đồng',
    renewedFromContractId BIGINT UNSIGNED NULL COMMENT 'Gia hạn: trỏ tới hợp đồng cũ',
    startDate             DATE NOT NULL,
    endDate               DATE NULL,
    monthlyRent           DECIMAL(15,2) NOT NULL COMMENT 'SNAPSHOT giá thuê lúc ký',
    depositAmount         DECIMAL(15,2) NOT NULL DEFAULT 0,
    paymentCycle          TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'Số tháng thanh toán 1 lần',
    paymentDueDay         TINYINT UNSIGNED NOT NULL DEFAULT 5 COMMENT 'Ngày hạn thanh toán trong tháng (1-28)',
    noticeDays            SMALLINT UNSIGNED NOT NULL DEFAULT 30 COMMENT 'Số ngày báo trước khi trả phòng',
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

-- Người ở trong hợp đồng (ở ghép + khai báo tạm trú)
CREATE TABLE contract_occupants (
    id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    contractId         BIGINT UNSIGNED NOT NULL,
    userId             BIGINT UNSIGNED NULL COMMENT 'NULL nếu người ở chưa có tài khoản',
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

-- Tăng giá định kỳ / điều chỉnh giá thuê trong thời gian hợp đồng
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

-- Biên bản bàn giao (nhận phòng / trả phòng)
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

-- Yêu cầu báo trả phòng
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
-- PHẦN 6: CỌC GIỮ PHÒNG
-- Chống 2 người cọc cùng lúc:
--   * Ứng dụng vẫn dùng SELECT ... FROM rooms WHERE id = ? FOR UPDATE,
--     kiểm tra status, rồi tạo cọc và chuyển rooms.status = 'reserved'.
--   * A1: DB chặn thêm 1 lớp bằng UNIQUE (roomId, activeKey) — cọc đang
--     mở (pending/held) chỉ được 1 dòng cho mỗi phòng, kể cả khi code quên khóa.
-- =====================================================================

CREATE TABLE deposits (
    id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    depositCode      VARCHAR(30) NOT NULL,
    userId           BIGINT UNSIGNED NOT NULL,
    roomId           BIGINT UNSIGNED NOT NULL,
    rentalRequestId  BIGINT UNSIGNED NULL,
    contractId       BIGINT UNSIGNED NULL COMMENT 'Gắn khi cọc được chuyển thành hợp đồng',
    amount           DECIMAL(15,2) NOT NULL,
    status           ENUM('pending','held','converted','refunded','forfeited','expired','canceled')
                     NOT NULL DEFAULT 'pending'
                     COMMENT 'pending=chờ thanh toán; held=đã nhận cọc; converted=đã trừ vào hợp đồng',
    expiredAt        DATETIME NOT NULL,
    refundAmount     DECIMAL(15,2) NOT NULL DEFAULT 0,
    forfeitedAmount  DECIMAL(15,2) NOT NULL DEFAULT 0,
    refundReason     VARCHAR(500) NULL,
    refundedAt       DATETIME NULL,
    refundedBy       BIGINT UNSIGNED NULL COMMENT 'Người xác nhận hoàn cọc — phải khớp với bản ghi thực tế ở deposit_refund_transfers',
    -- A1: chỉ 1 cọc đang mở (pending/held) cho mỗi phòng
    activeKey        TINYINT AS (IF(status IN ('pending','held'), 1, NULL)) STORED,
    createdAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_deposit_code (depositCode),
    UNIQUE KEY uq_deposit_one_active (roomId, activeKey),
    KEY idx_deposit_room (roomId, status),
    KEY idx_deposit_user (userId, status),
    KEY idx_deposit_expire (status, expiredAt),
    CONSTRAINT chk_deposit_amount CHECK (amount > 0),
    -- Lưu ý nghiệp vụ: deposits.refundAmount và contract_settlements.refundAmount phải khớp.
    -- Nguồn sự thật duy nhất cho số tiền hoàn thực tế là bảng deposit_refund_transfers.
    -- Ứng dụng phải tính SUM(deposit_refund_transfers.amount) cho từng deposit và đồng bộ về deposits.refundAmount + contract_settlements.refundAmount.
    CONSTRAINT chk_deposit_split CHECK (refundAmount >= 0 AND forfeitedAmount >= 0
                                        AND refundAmount + forfeitedAmount <= amount),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (roomId) REFERENCES rooms(id) ON DELETE RESTRICT,
    FOREIGN KEY (rentalRequestId) REFERENCES rental_requests(id) ON DELETE SET NULL,
    FOREIGN KEY (contractId) REFERENCES contracts(id) ON DELETE RESTRICT,
    FOREIGN KEY (refundedBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Bản ghi chuyển tiền thực tế hoàn cọc cho người thuê. Đây là nguồn sự thật duy nhất cho số tiền đã hoàn.
CREATE TABLE deposit_refund_transfers (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    depositId       BIGINT UNSIGNED NOT NULL,
    amount          DECIMAL(15,2) NOT NULL,
    transferMethod  ENUM('cash','bank_transfer','momo','zalopay','vnpay') NOT NULL DEFAULT 'bank_transfer',
    transferCode    VARCHAR(100) NULL COMMENT 'Mã giao dịch ngân hàng / nội dung chuyển khoản',
    receiverAccount VARCHAR(100) NULL COMMENT 'TK nhận hoàn cọc (của người thuê)',
    status          ENUM('pending','success','failed','canceled') NOT NULL DEFAULT 'pending',
    confirmedBy     BIGINT UNSIGNED NULL,
    confirmedAt     DATETIME NULL,
    note            VARCHAR(255) NULL,
    createdAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_refund_transfer_amount CHECK (amount > 0),
    CONSTRAINT chk_refund_transfer_success CHECK ((status <> 'success') OR (confirmedAt IS NOT NULL)),
    FOREIGN KEY (depositId) REFERENCES deposits(id) ON DELETE RESTRICT,
    FOREIGN KEY (confirmedBy) REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE KEY uq_refund_transfer_method_code (transferMethod, transferCode),
    KEY idx_refund_transfer_deposit (depositId, createdAt)
) ENGINE=InnoDB COMMENT 'Nguồn sự thật duy nhất cho tiền hoàn cọc thực tế. deposits.refundAmount phải được tính từ SUM(amount WHERE status=\'success\') của bảng này.';

-- =====================================================================
-- PHẦN 7: HÓA ĐƠN, CHỈ SỐ ĐIỆN NƯỚC
-- =====================================================================

CREATE TABLE bills (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    billCode        VARCHAR(30) NOT NULL,
    contractId      BIGINT UNSIGNED NOT NULL,
    landlordId      BIGINT UNSIGNED NOT NULL COMMENT 'Denormalize từ hợp đồng để truy vấn nhanh',
    billType        ENUM('monthly','first','final','adhoc') NOT NULL DEFAULT 'monthly'
                    COMMENT 'first=tháng đầu (tiền lẻ); final=quyết toán thanh lý',
    month           TINYINT UNSIGNED NOT NULL,
    year            SMALLINT UNSIGNED NOT NULL,
    periodStart     DATE NOT NULL,
    periodEnd       DATE NOT NULL,
    roomAmount      DECIMAL(15,2) NOT NULL DEFAULT 0,
    serviceAmount   DECIMAL(15,2) NOT NULL DEFAULT 0,
    otherAmount     DECIMAL(15,2) NOT NULL DEFAULT 0,
    discountAmount  DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'Giá trị dương (mặc định trừ)',
    lateFee         DECIMAL(15,2) NOT NULL DEFAULT 0,
    totalAmount     DECIMAL(15,2) NOT NULL DEFAULT 0,
    paidAmount      DECIMAL(15,2) NOT NULL DEFAULT 0,
    status          ENUM('draft','unpaid','partial','paid','overdue','canceled') NOT NULL DEFAULT 'draft',
    sequenceNumber  TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'Cho phép nhiều hóa đơn adhoc cùng ngày (vd tiền sửa chữa + tiền phạt)',
    dueDate         DATE NOT NULL,
    issuedAt        DATETIME NULL,
    paidAt          DATETIME NULL,
    note            VARCHAR(500) NULL,
    createdAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_bill_code (billCode),
    UNIQUE KEY uq_bill_period (contractId, billType, periodStart, sequenceNumber),
    KEY idx_bill_landlord (landlordId, status, dueDate),
    KEY idx_bill_status_due (status, dueDate),
    KEY idx_bill_contract (contractId, year, month),
    CONSTRAINT chk_bill_month CHECK (month BETWEEN 1 AND 12),
    CONSTRAINT chk_bill_period CHECK (periodEnd >= periodStart),
    CONSTRAINT chk_bill_amounts CHECK (roomAmount >= 0 AND serviceAmount >= 0 AND otherAmount >= 0
                                       AND discountAmount >= 0 AND lateFee >= 0),
    -- A2: tổng phải khớp chính xác tuyệt đối (DECIMAL của MySQL là số chính xác).
    -- Ứng dụng PHẢI tính bằng decimal nguyên thuỷ (backend decimal / SQL expression),
    -- TUYỆT ĐỐI không cộng bằng float/JS Number rồi mới ghi — nếu không CHECK này sẽ fail.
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
    description VARCHAR(255) NOT NULL COMMENT 'Snapshot tên khoản mục',
    oldValue    DECIMAL(12,2) NULL,
    newValue    DECIMAL(12,2) NULL,
    quantity    DECIMAL(12,2) NOT NULL DEFAULT 1 COMMENT 'Số sử dụng / số người / số lượng',
    unit        VARCHAR(50) NULL,
    unitPrice   DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'Snapshot đơn giá lúc lập hóa đơn',
    subTotal    DECIMAL(15,2) NOT NULL COMMENT 'Âm nếu itemType = discount',
    KEY idx_bd_bill (billId),
    KEY idx_bd_service (serviceId),
    CONSTRAINT chk_bd_sign CHECK (
        (itemType = 'discount' AND subTotal <= 0) OR (itemType <> 'discount' AND subTotal >= 0)
    ),
    FOREIGN KEY (billId) REFERENCES bills(id) ON DELETE RESTRICT,
    FOREIGN KEY (serviceId) REFERENCES services(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Chỉ số điện nước. FK kép (roomId, serviceId) -> room_services: chỉ ghi được cho dịch vụ đã gán vào phòng
CREATE TABLE electric_water_usage (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    roomId        BIGINT UNSIGNED NOT NULL,
    serviceId     BIGINT UNSIGNED NOT NULL,
    readingType   ENUM('monthly','move_in','move_out') NOT NULL DEFAULT 'monthly',
    month         TINYINT UNSIGNED NOT NULL,
    year          SMALLINT UNSIGNED NOT NULL,
    oldValue      DECIMAL(12,2) NOT NULL DEFAULT 0,
    newValue      DECIMAL(12,2) NOT NULL DEFAULT 0,
    isMeterReset  BOOLEAN NOT NULL DEFAULT FALSE COMMENT 'Thay/reset đồng hồ: usageValue do ứng dụng tính',
    usageValue    DECIMAL(12,2) NOT NULL DEFAULT 0,
    imageProof    VARCHAR(255) NULL,
    recordedBy    BIGINT UNSIGNED NULL,
    billId        BIGINT UNSIGNED NULL COMMENT 'Hóa đơn đã tính chỉ số này (NULL = chưa tính)',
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
-- PHẦN 8: THANH TOÁN (TRỰC TIẾP + QUA HỆ THỐNG), ĐỐI SOÁT CHỦ TRỌ
--
-- Một payment chọn MỘT trong 3 cách định danh mục tiêu:
--   (a) payments.billId      -> trả cho đúng 1 bill (trường hợp phổ biến);
--   (b) payments.depositId   -> thanh toán cọc giữ phòng;
--   (c) payment_allocations  -> 1 lần chuyển khoản trả cho NHIỀU bill
--                               (lúc đó payments.billId = NULL, depositId = NULL).
-- Kiểm tra "đúng 1 mục tiêu" nằm ở tầng ứng dụng vì CHECK không cho subquery.
-- =====================================================================

CREATE TABLE payments (
    id                    BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    paymentCode           VARCHAR(30) NOT NULL COMMENT 'Mã/nội dung chuyển khoản để đối soát',
    billId                BIGINT UNSIGNED NULL COMMENT 'NULL nếu dùng payment_allocations (trả nhiều bill)',
    depositId             BIGINT UNSIGNED NULL,
    payerId               BIGINT UNSIGNED NOT NULL,
    landlordId            BIGINT UNSIGNED NOT NULL COMMENT 'Chủ trọ là bên thu hưởng cuối cùng',
    amount                DECIMAL(15,2) NOT NULL,
    collectionMode        ENUM('direct','platform') NOT NULL
                          COMMENT 'direct=trả thẳng cho chủ trọ; platform=chuyển qua hệ thống',
    method                ENUM('cash','bank_transfer','momo','zalopay','vnpay') NOT NULL DEFAULT 'bank_transfer',
    receiverBankAccountId BIGINT UNSIGNED NULL COMMENT 'TK nhận tiền (chủ trọ hoặc nền tảng)',
    gatewayProvider       VARCHAR(30) NULL,
    gatewayTxnId          VARCHAR(100) NULL,
    transferContent       VARCHAR(255) NULL,
    proofImageUrl         VARCHAR(255) NULL,
    status                ENUM('pending','awaiting_confirmation','success','failed','canceled','refunded')
                          NOT NULL DEFAULT 'pending'
                          COMMENT 'awaiting_confirmation = người thuê đã báo đã trả, chờ chủ trọ xác nhận',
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
    -- Tối đa 1 trong 2 (billId, depositId). Case cả 2 đều NULL = trả nhiều bill
    -- qua payment_allocations — tầng ứng dụng phải đảm bảo đúng 1 trong 3 cách.
    CONSTRAINT chk_payment_target CHECK ((billId IS NOT NULL) + (depositId IS NOT NULL) <= 1),
    CONSTRAINT chk_payment_cash CHECK (method <> 'cash' OR collectionMode = 'direct'),
    FOREIGN KEY (billId) REFERENCES bills(id) ON DELETE RESTRICT,
    FOREIGN KEY (depositId) REFERENCES deposits(id) ON DELETE RESTRICT,
    FOREIGN KEY (payerId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (landlordId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (receiverBankAccountId) REFERENCES bank_accounts(id) ON DELETE SET NULL,
    FOREIGN KEY (confirmedBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- A3: Phân bổ 1 khoản thanh toán cho nhiều hóa đơn
-- (dùng khi payments.billId IS NULL — 1 lần chuyển khoản trả nhiều bill).
-- Ràng buộc tổng: SUM(amount) <= payments.amount
--             và SUM(amount) <= bills.totalAmount - bills.paidAmount
--   -> kiểm tra ở tầng ứng dụng trong CÙNG transaction cập nhật bills.paidAmount.
CREATE TABLE payment_allocations (
    id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    paymentId   BIGINT UNSIGNED NOT NULL,
    billId      BIGINT UNSIGNED NOT NULL,
    amount      DECIMAL(15,2) NOT NULL,
    createdAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_alloc_payment_bill (paymentId, billId),
    KEY idx_alloc_bill (billId, paymentId),
    CONSTRAINT chk_alloc_amount CHECK (amount > 0),
    FOREIGN KEY (paymentId) REFERENCES payments(id) ON DELETE RESTRICT,
    FOREIGN KEY (billId) REFERENCES bills(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- Log webhook cổng thanh toán: UNIQUE(provider, eventId) chống xử lý trùng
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

-- A4: Hoàn tiền chi tiết qua cổng thanh toán.
-- Tổng amount của các dòng success không được vượt payments.amount
--   -> kiểm tra ở tầng ứng dụng (CHECK không cho subquery).
-- Khi refund thành công: application cập nhật payments.status = 'refunded'
-- (hoặc giữ nguyên nếu hoàn một phần và vẫn còn phần đã thu).
CREATE TABLE payment_refunds (
    id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    refundCode         VARCHAR(30) NOT NULL,
    paymentId          BIGINT UNSIGNED NOT NULL,
    amount             DECIMAL(15,2) NOT NULL,
    reason             VARCHAR(500) NULL,
    gatewayProvider    VARCHAR(30) NULL,
    gatewayRefundTxnId VARCHAR(100) NULL,
    status             ENUM('pending','processing','success','failed','canceled') NOT NULL DEFAULT 'pending',
    requestedBy        BIGINT UNSIGNED NULL,
    approvedBy         BIGINT UNSIGNED NULL,
    refundedAt         DATETIME NULL,
    createdAt          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_refund_code (refundCode),
    UNIQUE KEY uq_refund_gateway (gatewayProvider, gatewayRefundTxnId),
    KEY idx_refund_payment (paymentId, status),
    CONSTRAINT chk_refund_amount CHECK (amount > 0),
    FOREIGN KEY (paymentId) REFERENCES payments(id) ON DELETE RESTRICT,
    FOREIGN KEY (requestedBy) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (approvedBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Nền tảng trả lại tiền cho chủ trọ (chỉ cho các payment collectionMode='platform')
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

-- UNIQUE(paymentId): 1 khoản thanh toán chỉ được đối soát 1 lần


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

-- Thu hồi tiền từ chủ trọ khi hoàn tiền cho người thuê sau khi đã payout
CREATE TABLE payout_refund_recoveries (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    payoutItemId        BIGINT UNSIGNED NOT NULL COMMENT 'Khoản payout đã đối soát cần thu hồi từ chủ trọ',
    refundId            BIGINT UNSIGNED NOT NULL COMMENT 'Khoản hoàn tiền cho người thuê qua cổng thanh toán',
    amount              DECIMAL(15,2) NOT NULL COMMENT 'Số tiền phải thu hồi từ chủ trọ',
    status              ENUM('pending','recovered','failed','canceled') NOT NULL DEFAULT 'pending',
    recoveredAt         DATETIME NULL,
    recoveredByPayoutId BIGINT UNSIGNED NULL COMMENT 'Ghi khoản thu hồi được cấn trừ vào lần payout nào',
    note                VARCHAR(255) NULL,
    createdAt           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_recovery_amount CHECK (amount > 0),
    CONSTRAINT chk_recovery_recovered CHECK ((status <> 'recovered') OR (recoveredAt IS NOT NULL)),
    FOREIGN KEY (payoutItemId) REFERENCES payout_items(id) ON DELETE RESTRICT,
    FOREIGN KEY (refundId) REFERENCES payment_refunds(id) ON DELETE RESTRICT,
    FOREIGN KEY (recoveredByPayoutId) REFERENCES landlord_payouts(id) ON DELETE RESTRICT,
    UNIQUE KEY uq_recovery_item_refund (payoutItemId, refundId),
    KEY idx_recovery_refund (refundId, status)
) ENGINE=InnoDB COMMENT 'Thu hồi tiền từ chủ trọ khi hoàn tiền cho người thuê sau khi đã payout';

-- Quyết toán khi thanh lý hợp đồng (trừ cọc, hư hỏng, điện nước cuối)
CREATE TABLE contract_settlements (
    id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    contractId       BIGINT UNSIGNED NOT NULL,
    finalBillId      BIGINT UNSIGNED NULL,
    depositHeld      DECIMAL(15,2) NOT NULL DEFAULT 0,
    damageDeduction  DECIMAL(15,2) NOT NULL DEFAULT 0,
    unpaidDeduction  DECIMAL(15,2) NOT NULL DEFAULT 0,
    otherDeduction   DECIMAL(15,2) NOT NULL DEFAULT 0,
    refundAmount     DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'Hoàn lại cho người thuê',
    amountDue        DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'Người thuê còn phải trả thêm',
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
        AND (refundAmount - amountDue = depositHeld - (damageDeduction + unpaidDeduction + otherDeduction))
    ),
    FOREIGN KEY (contractId) REFERENCES contracts(id) ON DELETE RESTRICT,
    FOREIGN KEY (finalBillId) REFERENCES bills(id) ON DELETE SET NULL,
    FOREIGN KEY (settledBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- =====================================================================
-- PHẦN 9: BẢO HỒNG / SỬA CHỮA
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
-- PHẦN 10: TƯƠNG TÁC (YÊU THÍCH, ĐÁNH GIÁ, BÁO CÁO, CHAT)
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

-- Mỗi hợp đồng chỉ đánh giá 1 lần (chỉ người đã thuê thật mới được đánh giá)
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

-- A5: 1 tenant chat được NHIỀU phòng trong cùng nhà (roomKey = COALESCE(roomId, 0)
-- để UNIQUE hoạt động cả khi roomId NULL — MySQL cho phép nhiều NULL trong UNIQUE).
CREATE TABLE conversations (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    houseId       BIGINT UNSIGNED NOT NULL,
    roomId        BIGINT UNSIGNED NULL,
    tenantId      BIGINT UNSIGNED NOT NULL,
    landlordId    BIGINT UNSIGNED NOT NULL,
    lastMessageAt DATETIME NULL,
    roomKey       BIGINT AS (COALESCE(roomId, 0)) STORED,
    createdAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_conversation (houseId, tenantId, roomKey),
    KEY idx_conv_tenant (tenantId, lastMessageAt),
    KEY idx_conv_landlord (landlordId, lastMessageAt),
    FOREIGN KEY (houseId) REFERENCES houses(id) ON DELETE CASCADE,
    FOREIGN KEY (roomId) REFERENCES rooms(id) ON DELETE RESTRICT,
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
-- PHẦN 11: THÔNG BÁO & NHẬT KÝ HOẠT ĐỘNG
-- =====================================================================

CREATE TABLE notifications (
    id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    userId       BIGINT UNSIGNED NOT NULL,
    title        VARCHAR(255) NOT NULL,
    message      TEXT NULL,
    type         ENUM('bill','payment','contract','deposit','request','maintenance','payout','system') NOT NULL DEFAULT 'system',
    relatedType  VARCHAR(50) NULL COMMENT 'bill, contract, maintenance_request...',
    relatedId    BIGINT UNSIGNED NULL COMMENT 'Bấm vào thông báo -> tới đối tượng liên quan',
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
-- DỮ LIỆU KHỞI TẠO TỐI THIỂU
-- =====================================================================

INSERT INTO app_settings (id, appName, currency, timeZone, defaultCommissionPercent, depositHoldHours,
                          lateFeePercent, lateFeeGraceDays)
VALUES (1, 'Rental Management System', 'VND', 'Asia/Ho_Chi_Minh', 0, 24, 0, 0);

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
-- SEED RBAC: 6 ROLES + 30 PERMISSIONS + ROLE-PERMISSION MAPPINGS
-- =====================================================================
INSERT INTO roles (id, name, displayName, description, isSystem, scopeType) VALUES
(1, 'admin',             'Quản trị hệ thống', 'Toàn quyền hệ thống, duyệt KYC, quản lý tài khoản, xem mọi dữ liệu tài chính', TRUE, 'platform'),
(2, 'landlord_manager',  'Chủ trọ quản lý',  'Chủ trọ có thể thêm nhà, thêm phòng, thêm nhân viên, xem/duyệt hợp đồng, xem hóa đơn', TRUE, 'self'),
(3, 'tenant',            'Người thuê',       'Có thể xem phòng, gửi yêu cầu xem, ký hợp đồng, xem hóa đơn, gửi bảo trì', TRUE, 'self'),
(4, 'house_manager',     'Quản lý nhà',      'Quản lý 1 nhà cụ thể: phòng, dịch vụ, cọc, hợp đồng, hóa đơn', TRUE, 'house'),
(5, 'house_caretaker',   'Nhân viên nhà',   'Quản lý một nhà duy nhất: phòng, dịch vụ, cọc, bàn giao, bảo trì', TRUE, 'house'),
(6, 'house_accountant',  'Kế toán nhà',     'Xem và quản lý hóa đơn, thanh toán, cọc cho 1 nhà', TRUE, 'house');

-- 30 permission codes cấp cao chia theo module:action 2 tầng
INSERT INTO permissions (id, code, module, action, description) VALUES
(1,  'accounts:view',             'accounts', 'view',    'Xem hồ sơ tài khoản'),
(2,  'accounts:update',           'accounts', 'update',  'Cập nhật hồ sơ tài khoản'),
(3,  'accounts:manage_others',    'accounts', 'manage_others', 'Quản lý tài khoản người khác'),
(4,  'accounts:kyc_approve',      'accounts', 'kyc_approve', 'Duyệt KYC chủ trọ'),
(5,  'accounts:kyc_reject',       'accounts', 'kyc_reject', 'Từ chối KYC chủ trọ'),
(6,  'role:assign',                'role', 'assign',  'Gán vai trò cho người dùng'),
(7,  'staff:manage',               'staff', 'manage',  'Quản lý nhân viên'),
(8,  'house:view',                  'house', 'view',    'Xem thông tin nhà'),
(9,  'house:create',                'house', 'create',  'Tạo nhà mới'),
(10, 'house:update',                'house', 'update',  'Sửa thông tin nhà'),
(11, 'house:review',                'house', 'review',  'Duyệt/đánh giá nhà'),
(12, 'room:view',                   'room', 'view',    'Xem thông tin phòng'),
(13, 'room:manage',                 'room', 'manage',  'Quản lý phòng'),
(14, 'service:view',                'service', 'view',    'Xem cấu hình dịch vụ'),
(15, 'service:manage',              'service', 'manage',  'Quản lý dịch vụ'),
(16, 'meter:record',                'meter', 'record',  'Ghi chỉ số đồng hồ'),
(17, 'request:create',              'request', 'create',  'Tạo yêu cầu xem phòng'),
(18, 'request:view',                'request', 'view',    'Xem yêu cầu xem phòng'),
(19, 'request:handle',              'request', 'handle',  'Xử lý yêu cầu'),
(20, 'deposit:create',              'deposit', 'create',  'Tạo cọc'),
(21, 'deposit:view',                'deposit', 'view',    'Xem cọc'),
(22, 'deposit:manage',              'deposit', 'manage',  'Quản lý cọc'),
(23, 'contract:view',               'contract', 'view',    'Xem hợp đồng'),
(24, 'contract:manage',             'contract', 'manage',  'Quản lý hợp đồng'),
(25, 'bill:view',                   'bill', 'view',    'Xem hóa đơn'),
(26, 'bill:manage',                 'bill', 'manage',  'Quản lý hóa đơn'),
(27, 'payment:create',              'payment', 'create',  'Tạo thanh toán'),
(28, 'payment:view',                'payment', 'view',    'Xem thanh toán'),
(29, 'payment:confirm',             'payment', 'confirm', 'Xác nhận thanh toán'),
(30, 'payment:refund',              'payment', 'refund',  'Hoàn tiền thanh toán'),
(31, 'payout:view',                 'payout', 'view',    'Xem payout'),
(32, 'payout:manage',               'payout', 'manage',  'Quản lý payout'),
(33, 'maintenance:create',          'maintenance', 'create', 'Tạo yêu cầu bảo trì'),
(34, 'maintenance:view',            'maintenance', 'view', 'Xem bảo trì'),
(35, 'maintenance:manage',          'maintenance', 'manage', 'Quản lý bảo trì'),
(36, 'review:create',               'review', 'create', 'Tạo đánh giá'),
(37, 'review:reply',                'review', 'reply',  'Phản hồi đánh giá'),
(38, 'review:moderate',             'review', 'moderate', 'Kiểm duyệt đánh giá'),
(39, 'report:create',               'report', 'create', 'Tạo báo cáo'),
(40, 'report:moderate',             'report', 'moderate', 'Kiểm duyệt báo cáo'),
(41, 'chat:use',                    'chat', 'use',    'Sử dụng chat'),
(42, 'system:report_view',          'system', 'report_view', 'Xem báo cáo hệ thống'),
(43, 'system:log_view',             'system', 'log_view', 'Xem nhật ký hệ thống'),
(44, 'system:settings',             'system', 'settings', 'Cài đặt hệ thống');

-- Gán quyền theo TÊN role và MÃ permission (không hard-code id)
INSERT INTO role_permissions (roleId, permissionId)
SELECT r.id, p.id FROM (
    SELECT 'admin' AS rn, 'accounts:view' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'accounts:update' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'accounts:manage_others' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'accounts:kyc_approve' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'accounts:kyc_reject' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'role:assign' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'staff:manage' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'house:view' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'house:review' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'room:view' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'service:view' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'request:view' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'deposit:view' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'contract:view' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'bill:view' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'payment:view' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'payment:refund' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'payout:view' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'payout:manage' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'maintenance:view' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'review:moderate' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'report:moderate' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'system:report_view' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'system:log_view' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'system:settings' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'accounts:view' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'accounts:update' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'staff:manage' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'house:view' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'house:create' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'house:update' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'room:view' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'room:manage' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'service:view' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'service:manage' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'meter:record' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'request:view' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'request:handle' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'deposit:view' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'deposit:manage' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'contract:view' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'contract:manage' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'bill:view' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'bill:manage' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'payment:view' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'payment:confirm' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'payout:view' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'maintenance:view' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'maintenance:manage' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'review:reply' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'report:create' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'chat:use' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'accounts:view' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'accounts:update' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'house:view' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'room:view' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'request:create' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'request:view' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'deposit:create' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'deposit:view' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'contract:view' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'bill:view' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'payment:create' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'payment:view' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'maintenance:create' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'maintenance:view' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'review:create' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'report:create' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'chat:use' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'accounts:view' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'accounts:update' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'house:view' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'house:update' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'room:view' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'room:manage' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'service:view' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'service:manage' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'meter:record' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'request:view' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'request:handle' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'deposit:view' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'deposit:manage' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'contract:view' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'contract:manage' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'bill:view' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'bill:manage' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'payment:view' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'payment:confirm' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'maintenance:view' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'maintenance:manage' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'review:reply' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'chat:use' AS pc
    UNION ALL
    SELECT 'house_caretaker' AS rn, 'accounts:view' AS pc
    UNION ALL
    SELECT 'house_caretaker' AS rn, 'accounts:update' AS pc
    UNION ALL
    SELECT 'house_caretaker' AS rn, 'house:view' AS pc
    UNION ALL
    SELECT 'house_caretaker' AS rn, 'room:view' AS pc
    UNION ALL
    SELECT 'house_caretaker' AS rn, 'service:view' AS pc
    UNION ALL
    SELECT 'house_caretaker' AS rn, 'meter:record' AS pc
    UNION ALL
    SELECT 'house_caretaker' AS rn, 'request:view' AS pc
    UNION ALL
    SELECT 'house_caretaker' AS rn, 'request:handle' AS pc
    UNION ALL
    SELECT 'house_caretaker' AS rn, 'contract:view' AS pc
    UNION ALL
    SELECT 'house_caretaker' AS rn, 'bill:view' AS pc
    UNION ALL
    SELECT 'house_caretaker' AS rn, 'maintenance:view' AS pc
    UNION ALL
    SELECT 'house_caretaker' AS rn, 'maintenance:manage' AS pc
    UNION ALL
    SELECT 'house_caretaker' AS rn, 'chat:use' AS pc
    UNION ALL
    SELECT 'house_accountant' AS rn, 'accounts:view' AS pc
    UNION ALL
    SELECT 'house_accountant' AS rn, 'accounts:update' AS pc
    UNION ALL
    SELECT 'house_accountant' AS rn, 'house:view' AS pc
    UNION ALL
    SELECT 'house_accountant' AS rn, 'contract:view' AS pc
    UNION ALL
    SELECT 'house_accountant' AS rn, 'deposit:view' AS pc
    UNION ALL
    SELECT 'house_accountant' AS rn, 'bill:view' AS pc
    UNION ALL
    SELECT 'house_accountant' AS rn, 'bill:manage' AS pc
    UNION ALL
    SELECT 'house_accountant' AS rn, 'payment:view' AS pc
    UNION ALL
    SELECT 'house_accountant' AS rn, 'payment:confirm' AS pc
) m
JOIN roles r ON r.name = m.rn
JOIN permissions p ON p.code = m.pc;

-- =====================================================================
-- TRIGGER: deposit_refund_transfers — ràng buộc tổng hoàn cọc và đồng bộ refundAmount
-- =====================================================================
DELIMITER $$
CREATE TRIGGER trg_deposit_refund_before_insert BEFORE INSERT ON deposit_refund_transfers
FOR EACH ROW BEGIN
  DECLARE v_total DECIMAL(15,2);
  DECLARE v_forfeited DECIMAL(15,2);
  DECLARE v_deposit_amount DECIMAL(15,2);
  SELECT IFNULL(SUM(CASE WHEN status IN ('pending','success') THEN amount ELSE 0 END), 0)
    INTO v_total FROM deposit_refund_transfers WHERE depositId = NEW.depositId AND id <> NEW.id;
  SELECT amount, forfeitedAmount INTO v_deposit_amount, v_forfeited FROM deposits WHERE id = NEW.depositId;
  IF NEW.status IN ('pending','success') AND (COALESCE(v_total,0) + NEW.amount + COALESCE(v_forfeited,0) > v_deposit_amount) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tổng hoàn cọc + bị giữ vượt quá số tiền cọc';
  END IF;
END$$

CREATE TRIGGER trg_deposit_refund_before_update BEFORE UPDATE ON deposit_refund_transfers
FOR EACH ROW BEGIN
  DECLARE v_total DECIMAL(15,2);
  DECLARE v_forfeited DECIMAL(15,2);
  DECLARE v_deposit_amount DECIMAL(15,2);
  SELECT IFNULL(SUM(CASE WHEN status IN ('pending','success') THEN amount ELSE 0 END), 0)
    INTO v_total FROM deposit_refund_transfers WHERE depositId = NEW.depositId AND id <> NEW.id;
  SELECT amount, forfeitedAmount INTO v_deposit_amount, v_forfeited FROM deposits WHERE id = NEW.depositId;
  IF NEW.status IN ('pending','success') AND (COALESCE(v_total,0) + NEW.amount + COALESCE(v_forfeited,0) > v_deposit_amount) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tổng hoàn cọc + bị giữ vượt quá số tiền cọc';
  END IF;
END$$

CREATE TRIGGER trg_deposit_refund_after_insert AFTER INSERT ON deposit_refund_transfers
FOR EACH ROW BEGIN
  UPDATE deposits d
    SET d.refundAmount = (SELECT IFNULL(SUM(amount),0) FROM deposit_refund_transfers WHERE depositId = NEW.depositId AND status = 'success'),
        d.updatedAt = CURRENT_TIMESTAMP
    WHERE d.id = NEW.depositId;
END$$

CREATE TRIGGER trg_deposit_refund_after_update AFTER UPDATE ON deposit_refund_transfers
FOR EACH ROW BEGIN
  UPDATE deposits d
    SET d.refundAmount = (SELECT IFNULL(SUM(amount),0) FROM deposit_refund_transfers WHERE depositId = NEW.depositId AND status = 'success'),
        d.updatedAt = CURRENT_TIMESTAMP
    WHERE d.id = NEW.depositId;
END$$
DELIMITER ;

-- =====================================================================
-- TRIGGER: payout_refund_recoveries — ràng buộc tổng thu hồi
-- =====================================================================
DELIMITER $$
CREATE TRIGGER trg_payout_recovery_before_insert BEFORE INSERT ON payout_refund_recoveries
FOR EACH ROW BEGIN
  DECLARE v_total DECIMAL(15,2);
  DECLARE v_item_amount DECIMAL(15,2);
  DECLARE v_refund_amount DECIMAL(15,2);
  SELECT IFNULL(SUM(CASE WHEN status NOT IN ('failed','canceled') THEN amount ELSE 0 END), 0)
    INTO v_total FROM payout_refund_recoveries WHERE payoutItemId = NEW.payoutItemId AND id <> NEW.id;
  SELECT amount INTO v_item_amount FROM payout_items WHERE id = NEW.payoutItemId;
  IF NEW.status NOT IN ('failed','canceled') AND (COALESCE(v_total,0) + NEW.amount > v_item_amount) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tổng thu hồi vượt quá số tiền payout_item';
  END IF;
  SELECT IFNULL(SUM(CASE WHEN status NOT IN ('failed','canceled') THEN amount ELSE 0 END), 0)
    INTO v_total FROM payout_refund_recoveries WHERE refundId = NEW.refundId AND id <> NEW.id;
  SELECT amount INTO v_refund_amount FROM payment_refunds WHERE id = NEW.refundId;
  IF NEW.status NOT IN ('failed','canceled') AND (COALESCE(v_total,0) + NEW.amount > v_refund_amount) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tổng thu hồi vượt quá số tiền hoàn tiền';
  END IF;
END$$

CREATE TRIGGER trg_payout_recovery_before_update BEFORE UPDATE ON payout_refund_recoveries
FOR EACH ROW BEGIN
  DECLARE v_total DECIMAL(15,2);
  DECLARE v_item_amount DECIMAL(15,2);
  DECLARE v_refund_amount DECIMAL(15,2);
  SELECT IFNULL(SUM(CASE WHEN status NOT IN ('failed','canceled') THEN amount ELSE 0 END), 0)
    INTO v_total FROM payout_refund_recoveries WHERE payoutItemId = NEW.payoutItemId AND id <> NEW.id;
  SELECT amount INTO v_item_amount FROM payout_items WHERE id = NEW.payoutItemId;
  IF NEW.status NOT IN ('failed','canceled') AND (COALESCE(v_total,0) + NEW.amount > v_item_amount) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tổng thu hồi vượt quá số tiền payout_item';
  END IF;
  SELECT IFNULL(SUM(CASE WHEN status NOT IN ('failed','canceled') THEN amount ELSE 0 END), 0)
    INTO v_total FROM payout_refund_recoveries WHERE refundId = NEW.refundId AND id <> NEW.id;
  SELECT amount INTO v_refund_amount FROM payment_refunds WHERE id = NEW.refundId;
  IF NEW.status NOT IN ('failed','canceled') AND (COALESCE(v_total,0) + NEW.amount > v_refund_amount) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tổng thu hồi vượt quá số tiền hoàn tiền';
  END IF;
END$$
DELIMITER ;

-- =====================================================================
-- RUNBOOK PRODUCTION (B1) — cập nhật thêm phần RBAC
-- =====================================================================
--  1. TIỀN: tính bằng DECIMAL nguyên thuỷ (backend decimal / SQL expression).
--     TUYỆT ĐỐI không cộng bằng float/JS Number — vi phạm sẽ fail CHECK chk_bill_total.
--  2. CỘNG TIỀN HÓA ĐƠN: bills.paidAmount và bills.status chỉ cập nhật TRONG CÙNG
--     transaction với việc payments.status -> 'success'.
--       - payments.billId khác NULL: cộng thẳng amount vào bill đó.
--       - Dùng payment_allocations: cộng theo SUM(payment_allocations.amount) từng bill.
--     Kiểm tra SUM(allocation) <= payments.amount và <= (totalAmount - paidAmount).
--  3. HOÀN TIỀN: SUM(payment_refunds.amount WHERE status='success') <= payments.amount.
--     Khi hoàn thành công mới đổi payments.status = 'refunded'.
--  4. JOB ĐỊNH KỲ:
--       - bills 'unpaid' quá dueDate -> 'overdue' (+ lateFee theo app_settings.
--         lateFeePercent / lateFeeGraceDays).
--       - deposits 'pending' quá expiredAt -> 'expired' và trả rooms.status về 'available'.
--  5. CHẾ ĐỘ THANH TOÁN: payments.collectionMode phải khớp
--     houses.allowDirectPayment / allowPlatformPayment của nhà chứa phòng đó.
--  6. ĐỒNG BỘ PHÒNG: rooms.status / currentPeople đồng bộ với contracts +
--     contract_occupants (cập nhật trong transaction).
--  7. CỌC: backend phải SELECT ... FOR UPDATE dòng deposits / payout_items trước khi insert để tránh race. Mọi khoản cọc (kể cả cọc thu trực tiếp lúc ký hợp đồng không qua bước đặt cọc) đều phải có 1 dòng trong deposits (status='held', gắn contractId) để có chỗ ghi hoàn cọc. DB thêm lớp bảo vệ qua uq_deposit_one_active và trigger tổng hoàn cọc.
--  8. XÓA DỮ LIỆU: tài khoản/phòng/nhà dùng deletedAt (soft delete),
--     KHÔNG DELETE cứng. Dữ liệu tài chính để RESTRICT.
--     Khi xóa mềm tài khoản: phải đặt idCardNumber và idCardHash = NULL.
--  9. ĐỔI GIÁ DỊCH VỤ: khi sửa services.price phải ghi thêm 1 dòng service_price_history.
-- 10. TIMEZONE: set session time_zone = '+00:00' (UTC) cho mọi kết nối app;
--     app_settings.timeZone chỉ dùng để HIỂN THỊ (ngày tháng cho người dùng).
-- 11. TÌM KIẾM TIẾNG VIỆT: chuẩn hoá bỏ dấu trước khi MATCH...AGAINST (xem ghi chú A8).
-- 12. QUẢN TRỊ DB (ngoài schema):
--       - Dùng công cụ migration (Flyway/Liquibase) — file này chỉ là bootstrap lần đầu.
--       - Tạo DB user riêng cho app, grant tối thiểu, kết nối qua TLS.
--       - Backup + thử restore (PITR) định kỳ trước khi lên production thật.
-- 13. AUTH - ACCESS TOKEN (stateless):
--       - JWT ký bằng secret, claim { sub: userId, sid: sessions.id, jti, iat, exp } (KHÔNG còn claim `role`).
--       - TTL 15 phút. Verify CHỈ chữ ký + exp (+ iss/aud), KHÔNG tra DB mỗi request.
--       - Quyền lấy từ cache server (Redis/token); xóa cache khi đổi role.
-- 14. AUTH - REFRESH TOKEN (rotation + reuse detection):
--       - Refresh TTL 7 ngày (trượt), session tuyệt đối 30 ngày (sessions.absoluteExpiresAt).
--       - Gửi/nhận qua cookie httpOnly + Secure + SameSite=Strict, Path=/auth/refresh.
--       - Mỗi lần refresh dùng 1 câu UPDATE nguyên tử:
--             UPDATE refresh_tokens
--                SET usedAt = NOW(), revokedAt = NOW(), revokeReason = 'rotated'
--              WHERE tokenHash = ? AND usedAt IS NULL AND revokedAt IS NULL
--                AND expiresAt > NOW();
--         affectedRows = 1 => cấp token mới CÙNG sessionId (set parentTokenId /
--                             replacedByTokenId), cập nhật sessions.lastUsedAt.
--         affectedRows = 0 => tra row: nếu token tồn tại nhưng đã revoked/used
--                             => REUSE: revoke sessions (revokeReason='reuse_detected'),
--                                ghi security_events.type='reuse_detected', trả 401.
--       - Chống false positive khi nhiều tab/request đồng thời: chấp nhận grace window
--         10-30s cho token vừa 'rotated' và ip/userAgent khớp, KHÔNG revoke phiên.
--       - Logout: revoke session + toàn bộ refresh token của phiên (revokeReason='logout').
--       - Logout all: revoke tất cả session đang mở của userId ('logout_all').
-- 15. AUTH - JOB & VẬN HÀNH:
--       - Job định kỳ xoá refresh_tokens hết hạn/đã revoke cũ và sessions quá
--         absoluteExpiresAt; job đóng phiên 'expired'.
--       - Rate limit riêng cho /auth/login và /auth/refresh.
--       - Cảnh báo/ thông báo cho user khi có security_events.type='reuse_detected'.
-- 16. RBAC — C1 (CHUẨN HÓA):
--       - Không còn users.role ENUM và users.permissions JSON cache. Quyền được cache ở tầng ứng dụng (Redis/token) và xóa cache khi đổi role.
--       - Tất cả phân quyền qua roles + permissions + role_permissions + user_roles.
--       - Khi gán thêm vai trò cho user: thêm dòng `user_roles`. Khi thu hồi: đặt `revokedAt`. Khi thêm permission mới: chỉ INSERT permissions + role_permissions — không cần ALTER users.
--       - 6 vai trò seed: admin (platform), landlord_manager (self), tenant (self), house_manager (house), house_caretaker (house), house_accountant (house). Tất cả `isSystem = TRUE`.
--       - Kiểm tra quyền trong middleware:
--         SELECT 1 FROM user_roles ur
--         JOIN role_permissions rp ON rp.roleId = ur.roleId
--         JOIN permissions p ON p.id = rp.permissionId AND p.isActive = TRUE
--         WHERE ur.userId = ? AND p.code = ?
--           AND ur.revokedAt IS NULL AND (ur.expiresAt IS NULL OR ur.expiresAt > NOW())
--           AND (ur.scopeType <> 'house' OR ur.houseId = ?)
--         LIMIT 1;
--       - Scope 'self': backend PHẢI kiểm tra quyền sở hữu tài nguyên (houses.landlordId, contracts.tenantId...). Đăng ký mới tự gán role tenant. Duyệt KYC thì gán thêm landlord_manager. Chặn gỡ role admin cuối cùng.
-- =====================================================================
