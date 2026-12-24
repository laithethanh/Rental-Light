SET NAMES utf8mb4;
CREATE DATABASE IF NOT EXISTS rental_light
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE rental_light;
-- =====================================================================
-- PHẦN 1: NGƯỜI DÙNG & XÁC THỰC
-- =====================================================================

CREATE TABLE users (
    id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    fullName          VARCHAR(255) NOT NULL,
    phone             VARCHAR(20)  NOT NULL,
    email             VARCHAR(100) NULL,
    password          VARCHAR(255) NOT NULL COMMENT 'Hash bcrypt/argon2, KHÔNG lưu plaintext',
    avatarMediaId     BIGINT UNSIGNED NULL,
    status            ENUM('active','locked') NOT NULL DEFAULT 'active',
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
    KEY idx_users_status (status),
    KEY idx_users_avatar_media (avatarMediaId)
) ENGINE=InnoDB;

-- Metadata file Cloudinary. Bảng không giữ URL công khai; URL được ký khi trả cho client.
CREATE TABLE media_assets (
    id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    publicId       VARCHAR(255) NOT NULL,
    assetId        VARCHAR(255) NULL,
    resourceType   ENUM('image','raw') NOT NULL DEFAULT 'image',
    deliveryType   ENUM('upload','authenticated') NOT NULL DEFAULT 'upload',
    format         VARCHAR(20) NOT NULL,
    mimeType       VARCHAR(100) NOT NULL,
    bytes          INT UNSIGNED NOT NULL,
    width          INT UNSIGNED NULL,
    height         INT UNSIGNED NULL,
    sha256         CHAR(64) NULL,
    purpose        ENUM('avatar','house','room','maintenance','payment_proof','meter_reading','kyc','contract_pdf','handover','chat_attachment','app_logo','bank_qr','listing') NOT NULL,
    status         ENUM('pending','verifying','uploaded','attached','delete_pending','deleted','failed') NOT NULL DEFAULT 'pending',
    uploadedBy     BIGINT UNSIGNED NULL,
    errorMessage   VARCHAR(500) NULL,
    attachedAt     DATETIME NULL,
    deletedAt      DATETIME NULL,
    createdAt      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_media_public_id (publicId),
    UNIQUE KEY uq_media_asset_id (assetId),
    KEY idx_media_status_created (status, createdAt),
    KEY idx_media_uploaded_by (uploadedBy),
    KEY idx_media_purpose_status (purpose, status),
    KEY idx_media_sha256 (sha256),
    CONSTRAINT chk_media_bytes CHECK (bytes > 0 AND bytes <= 26214400),
    CONSTRAINT chk_media_dimensions CHECK ((width IS NULL OR width > 0) AND (height IS NULL OR height > 0)),
    FOREIGN KEY (uploadedBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

ALTER TABLE users
    ADD CONSTRAINT fk_users_avatar_media FOREIGN KEY (avatarMediaId) REFERENCES media_assets(id) ON DELETE SET NULL;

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
    idCardFrontMediaId BIGINT UNSIGNED NULL,
    idCardBackMediaId  BIGINT UNSIGNED NULL,
    updatedAt         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_identity_idcard (idCardNumber),
    UNIQUE KEY uq_identity_idcard_hash (idCardHash),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (idCardFrontMediaId) REFERENCES media_assets(id) ON DELETE SET NULL,
    FOREIGN KEY (idCardBackMediaId) REFERENCES media_assets(id) ON DELETE SET NULL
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
    UNIQUE KEY uq_landlord_tax_code (taxCode),
    KEY idx_landlord_kyc (kycStatus),
    CONSTRAINT chk_landlord_commission CHECK (commissionPercent IS NULL OR commissionPercent BETWEEN 0 AND 100),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (reviewedBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE otp_codes (
    id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    userId      BIGINT UNSIGNED NULL COMMENT 'NULL = OTP đăng ký (tài khoản chưa tồn tại); có giá trị = OTP thuộc tài khoản',
    target      VARCHAR(100) NOT NULL COMMENT 'Số điện thoại hoặc email',
    channel     ENUM('sms','email') NOT NULL,
    purpose     ENUM('register','login','reset_password','change_phone','change_email','verify_phone','verify_email','bank_account_change') NOT NULL,
    codeHash    CHAR(64) NOT NULL,
    attempts    TINYINT UNSIGNED NOT NULL DEFAULT 0,
    expiresAt   DATETIME NOT NULL,
    consumedAt  DATETIME NULL,
    createdAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_otp_lookup (target, purpose, createdAt),
    KEY idx_otp_user_lookup (userId, target, purpose, createdAt),
    KEY idx_otp_expires (expiresAt),
    CONSTRAINT fk_otp_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE SET NULL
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
    graceAttemptHash  CHAR(64) NULL COMMENT 'SHA-256 của X-Refresh-Attempt-Id để phục hồi trong grace window',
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

-- Bộ đếm rate limit dùng chung giữa các instance backend (thay cho MemoryStore).
CREATE TABLE rate_limit_counters (
    rateKey    VARCHAR(255) NOT NULL PRIMARY KEY COMMENT 'Tiền tố endpoint + IP hoặc userId',
    hits       INT UNSIGNED NOT NULL DEFAULT 0,
    resetAt    DATETIME NOT NULL,
    updatedAt  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_rate_limit_reset (resetAt)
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
    name          VARCHAR(50) NOT NULL UNIQUE COMMENT 'Stable identifier — không bao giờ thay (admin, landlord, tenant). Ứng dụng dùng code này để tra quyền',
    displayName   VARCHAR(100) NOT NULL COMMENT 'Tên hiển thị người dùng',
    description   VARCHAR(255) NULL,
    isSystem      BOOLEAN NOT NULL DEFAULT FALSE COMMENT 'Vai trò hệ thống: không cho xóa bằng giao diện người dùng',
    scopeType     ENUM('platform','self') NOT NULL COMMENT 'platform=toàn hệ thống; self=dữ liệu của chính mình (chủ trọ/người thuê)',
    createdAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_role_scope (id, scopeType),
    CONSTRAINT chk_role_name CHECK (LENGTH(TRIM(name)) > 0)
) ENGINE=InnoDB COMMENT '3 vai trò hệ thống: admin (platform), landlord (self), tenant (self)';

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
    logoMediaId                BIGINT UNSIGNED NULL,
    supportPhone               VARCHAR(20) NULL,
    supportEmail               VARCHAR(100) NULL,
    currency                   CHAR(3) NOT NULL DEFAULT 'VND' COMMENT 'ISO 4217',
    timeZone                   VARCHAR(50) NOT NULL DEFAULT 'Asia/Ho_Chi_Minh' COMMENT 'Chỉ để hiển thị; dữ liệu vẫn lưu UTC',
    defaultCommissionPercent   DECIMAL(5,2) NOT NULL DEFAULT 0,
    depositHoldHours           INT UNSIGNED NOT NULL DEFAULT 24 COMMENT 'Thời gian giữ cọc cho thanh toán',
    lateFeePercent             DECIMAL(5,2) NOT NULL DEFAULT 0 COMMENT 'Phí phạt quá hạn (% trên tổng hóa đơn)',
    lateFeeGraceDays           TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Số ngày được miễn phạt',
    vatPercent                 DECIMAL(5,2) NOT NULL DEFAULT 8 COMMENT 'VAT áp dụng cho tin đăng/dịch vụ nền tảng',
    subscriptionPricePerRoom   DECIMAL(15,2) NOT NULL DEFAULT 10000 COMMENT 'Phí quản lý mỗi phòng mỗi tháng',
    subscriptionGraceDays      TINYINT UNSIGNED NOT NULL DEFAULT 7 COMMENT 'Số ngày ân hạn sau khi đến hạn trước khi khóa',
    subscriptionWarnDaysBefore TINYINT UNSIGNED NOT NULL DEFAULT 3 COMMENT 'Số ngày cảnh báo trước khi đến hạn',
    paymentProvider            ENUM('vnpay') NOT NULL DEFAULT 'vnpay' COMMENT 'Cổng thanh toán nền tảng đang dùng',
    updatedAt                  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_settings_single_row CHECK (id = 1),
    CONSTRAINT chk_settings_commission CHECK (defaultCommissionPercent BETWEEN 0 AND 100),
    CONSTRAINT chk_settings_latefee CHECK (lateFeePercent BETWEEN 0 AND 100),
    CONSTRAINT chk_settings_grace CHECK (lateFeeGraceDays BETWEEN 0 AND 30),
    FOREIGN KEY (logoMediaId) REFERENCES media_assets(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- TK ngân hàng của nền tảng (ownerType='platform') và của từng chủ trọ
CREATE TABLE bank_accounts (
    id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    ownerType      ENUM('platform','landlord') NOT NULL,
    userId         BIGINT UNSIGNED NULL COMMENT 'Chủ trọ sở hữu; NULL nếu là TK nền tảng',
    bankName       VARCHAR(100) NOT NULL,
    bankBin        VARCHAR(10) NULL COMMENT 'Mã BIN để sinh VietQR',
    accountNumber  VARCHAR(255) NOT NULL COMMENT 'Số tài khoản đã mã hóa AES-256-GCM',
    accountNumberHash CHAR(64) NULL COMMENT 'Blind index HMAC-SHA256 để chống trùng',
    accountHolder  VARCHAR(100) NOT NULL,
    qrCodeMediaId  BIGINT UNSIGNED NULL,
    isDefault      BOOLEAN NOT NULL DEFAULT FALSE,
    isActive       BOOLEAN NOT NULL DEFAULT TRUE,
    ownerKey       BIGINT UNSIGNED AS (COALESCE(userId, 0)) STORED,
    defaultKey     TINYINT AS (IF(isDefault AND isActive, 1, NULL)) STORED,
    createdAt      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_bank_one_default (ownerKey, defaultKey),
    UNIQUE KEY uq_bank_account (ownerType, userId, bankName, accountNumberHash),
    KEY idx_bank_user (userId),
    KEY idx_bank_number_hash (accountNumberHash),
    CONSTRAINT chk_bank_owner CHECK (
        (ownerType = 'platform' AND userId IS NULL) OR (ownerType = 'landlord' AND userId IS NOT NULL)
    ),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (qrCodeMediaId) REFERENCES media_assets(id) ON DELETE SET NULL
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
    wardName              VARCHAR(100) NULL,
    districtName          VARCHAR(100) NULL COMMENT 'Địa danh 2 cấp: luôn NULL, giữ cột để tương thích hiển thị',
    provinceName          VARCHAR(100) NOT NULL,
    latitude              DECIMAL(10,7) NULL,
    longitude             DECIMAL(10,7) NULL,
    description           TEXT NULL,
    rules                 TEXT NULL COMMENT 'Nội quy',
    parkingInfo           VARCHAR(255) NULL,
    curfewInfo            VARCHAR(255) NULL COMMENT 'Giờ giấc ra vào',
    propertyType          ENUM('phong_tro','nha_nguyen_can','can_ho_chung_cu','can_ho_mini','can_ho_dich_vu') NOT NULL DEFAULT 'phong_tro' COMMENT 'Loại nhà; phòng thuộc nhà kế thừa loại này',
    listingStatus         ENUM('draft','pending_review','published','hidden','rejected') NOT NULL DEFAULT 'draft',
    rejectReason          VARCHAR(500) NULL,
    hiddenByAdmin         BOOLEAN NOT NULL DEFAULT FALSE COMMENT 'Quản trị viên ẩn nhà; chủ trọ không được tự hiển thị lại',
    hiddenReason          VARCHAR(500) NULL COMMENT 'Lý do quản trị viên ẩn nhà',
    reviewedBy            BIGINT UNSIGNED NULL,
    reviewedAt            DATETIME NULL,
    viewCount             INT UNSIGNED NOT NULL DEFAULT 0,
    allowDirectPayment    BOOLEAN NOT NULL DEFAULT TRUE  COMMENT 'Cho phép trả trực tiếp cho chủ trọ',
    defaultBankAccountId  BIGINT UNSIGNED NULL COMMENT 'TK chủ trọ nhận tiền khi trả trực tiếp',
    deletedAt             DATETIME NULL,
    createdAt             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    activeKey             TINYINT AS (IF(deletedAt IS NULL, 1, NULL)) STORED COMMENT '1 khi chưa xoá mềm; NULL khi đã xoá để giải phóng unique slug',
    UNIQUE KEY uq_house_slug (slug, activeKey),
    KEY idx_house_landlord (landlordId),
    KEY idx_house_listing (listingStatus, provinceName, districtName),
    KEY idx_house_public_location (listingStatus, provinceName, districtName, wardName),
    KEY idx_house_public_cursor (listingStatus, reviewedAt, createdAt, id),
    KEY idx_house_geo (latitude, longitude),
    -- A8: Fulltext tiếng Việt. Chuẩn MySQL không khớp "phong" với "phòng".
    -- Ứng dụng PHẢI chuẩn hoá bỏ dấu (và cả khoảng trắng thừa) vào cột riêng
    -- hoặc bỏ dấu trước khi gọi MATCH(name, address) AGAINST(...).
    FULLTEXT KEY ft_house_search (name, address),
    CONSTRAINT chk_house_lat CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
    CONSTRAINT chk_house_lng CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
    FOREIGN KEY (landlordId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (reviewedBy) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (defaultBankAccountId) REFERENCES bank_accounts(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE house_images (
    id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    houseId    BIGINT UNSIGNED NOT NULL,
    mediaId    BIGINT UNSIGNED NOT NULL,
    isPrimary  BOOLEAN NOT NULL DEFAULT FALSE,
    sortOrder  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    KEY idx_house_images (houseId, sortOrder),
    FOREIGN KEY (houseId) REFERENCES houses(id) ON DELETE CASCADE,
    FOREIGN KEY (mediaId) REFERENCES media_assets(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE user_roles (
    id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    userId      BIGINT UNSIGNED NOT NULL,
    roleId      BIGINT UNSIGNED NOT NULL,
    scopeType   ENUM('platform','self') NOT NULL COMMENT 'Bản sao roles.scopeType; FK kép đảm bảo luôn khớp',
    grantedBy   BIGINT UNSIGNED NULL,
    grantedAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expiresAt   DATETIME NULL,
    revokedAt   DATETIME NULL,
    activeKey   TINYINT AS (IF(revokedAt IS NULL, 1, NULL)) STORED,
    UNIQUE KEY uq_user_one_active_role (userId, activeKey),
    KEY idx_ur_role (roleId),
    CONSTRAINT fk_ur_role FOREIGN KEY (roleId, scopeType) REFERENCES roles(id, scopeType) ON DELETE RESTRICT,
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE RESTRICT,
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
    propertyType   ENUM('phong_tro','nha_nguyen_can','can_ho_chung_cu','can_ho_mini','can_ho_dich_vu') NOT NULL DEFAULT 'phong_tro' COMMENT 'Loại phòng kế thừa từ houses.propertyType',
    isListed       BOOLEAN NOT NULL DEFAULT FALSE COMMENT 'Bật TRUE tự động khi tin đăng trả phí của phòng được publish',
    description    TEXT NULL,
    version        INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Optimistic locking',
    deletedAt      DATETIME NULL,
    createdAt      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    activeKey      TINYINT AS (IF(deletedAt IS NULL, 1, NULL)) STORED COMMENT '1 khi chưa xoá mềm; NULL khi đã xoá để giải phóng unique số phòng',
    UNIQUE KEY uq_room_number (houseId, roomNumber, activeKey),
    UNIQUE KEY uq_room_house (id, houseId),
    KEY idx_room_search (houseId, status, priceRoom),
    KEY idx_room_listing (isListed, status, priceRoom),
    KEY idx_room_type (propertyType, isListed, status, priceRoom),
    KEY idx_room_public (houseId, isListed, status, priceRoom, currentPeople, maxPeople),
    CONSTRAINT chk_room_price CHECK (priceRoom >= 0),
    CONSTRAINT chk_room_deposit CHECK (depositAmount >= 0),
    CONSTRAINT chk_room_area CHECK (area IS NULL OR area > 0),
    CONSTRAINT chk_room_people CHECK (maxPeople >= 1 AND currentPeople <= maxPeople),
    FOREIGN KEY (houseId) REFERENCES houses(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE room_images (
    id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    roomId     BIGINT UNSIGNED NOT NULL,
    mediaId    BIGINT UNSIGNED NOT NULL,
    isPrimary  BOOLEAN NOT NULL DEFAULT FALSE,
    sortOrder  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    KEY idx_room_images (roomId, sortOrder),
    FOREIGN KEY (roomId) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (mediaId) REFERENCES media_assets(id) ON DELETE RESTRICT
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
    activeKey           TINYINT AS (IF(status IN ('pending','confirmed'), 1, NULL)) STORED,
    KEY idx_rr_room (roomId, status, appointmentDate),
    KEY idx_rr_user (userId, status),
    UNIQUE KEY uq_rr_active (userId, roomId, activeKey),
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
    contractPdfMediaId    BIGINT UNSIGNED NULL,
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
    FOREIGN KEY (createdBy) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (contractPdfMediaId) REFERENCES media_assets(id) ON DELETE SET NULL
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
    idCardFrontMediaId BIGINT UNSIGNED NULL,
    idCardBackMediaId  BIGINT UNSIGNED NULL,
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
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (idCardFrontMediaId) REFERENCES media_assets(id) ON DELETE SET NULL,
    FOREIGN KEY (idCardBackMediaId) REFERENCES media_assets(id) ON DELETE SET NULL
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
    photoMediaId    BIGINT UNSIGNED NULL,
    KEY idx_hi_handover (handoverId),
    FOREIGN KEY (handoverId) REFERENCES handover_records(id) ON DELETE CASCADE,
    FOREIGN KEY (roomAssetId) REFERENCES room_assets(id) ON DELETE SET NULL,
    FOREIGN KEY (photoMediaId) REFERENCES media_assets(id) ON DELETE SET NULL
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
    activeKey           TINYINT AS (IF(status IN ('pending','approved'), 1, NULL)) STORED,
    KEY idx_mo_contract (contractId, status),
    UNIQUE KEY uq_move_out_active (contractId, activeKey),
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
    transferMethod  ENUM('cash','bank_transfer') NOT NULL DEFAULT 'bank_transfer',
    transferCode    VARCHAR(100) NULL COMMENT 'Mã giao dịch ngân hàng / nội dung chuyển khoản',
    receiverAccount VARCHAR(100) NULL COMMENT 'TK nhận hoàn cọc (của người thuê)',
    status          ENUM('pending','success','failed','canceled') NOT NULL DEFAULT 'pending',
    idempotencyKey  VARCHAR(64) NULL,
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
    UNIQUE KEY uq_refund_transfer_idempotency (idempotencyKey),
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
    sequenceNumber  SMALLINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'Cho phép nhiều hóa đơn adhoc cùng ngày (vd tiền sửa chữa + tiền phạt)',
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
    imageProofMediaId BIGINT UNSIGNED NULL,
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
    FOREIGN KEY (billId) REFERENCES bills(id) ON DELETE RESTRICT,
    FOREIGN KEY (imageProofMediaId) REFERENCES media_assets(id) ON DELETE SET NULL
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
    method                ENUM('cash','bank_transfer','deposit_offset') NOT NULL DEFAULT 'bank_transfer',
    receiverBankAccountId BIGINT UNSIGNED NULL COMMENT 'TK chủ trọ nhận tiền',
    transferContent       VARCHAR(255) NULL,
    proofImageMediaId     BIGINT UNSIGNED NULL,
    status                ENUM('pending','awaiting_confirmation','success','failed','canceled','refunded')
                          NOT NULL DEFAULT 'pending'
                          COMMENT 'awaiting_confirmation = người thuê đã báo đã trả, chờ chủ trọ xác nhận',
    idempotencyKey        VARCHAR(64) NULL,
    confirmedBy           BIGINT UNSIGNED NULL,
    confirmedAt           DATETIME NULL,
    rejectReason          VARCHAR(500) NULL,
    paidAt                DATETIME NULL,
    createdAt             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_payment_code (paymentCode),
    UNIQUE KEY uq_payment_idempotency (idempotencyKey),
    KEY idx_payment_bill (billId, status),
    KEY idx_payment_deposit (depositId, status),
    KEY idx_payment_landlord (landlordId, status, createdAt),
    KEY idx_payment_payer (payerId, createdAt),
    CONSTRAINT chk_payment_amount CHECK (amount > 0),
    -- Tối đa 1 trong 2 (billId, depositId). Case cả 2 đều NULL = trả nhiều bill
    -- qua payment_allocations — tầng ứng dụng phải đảm bảo đúng 1 trong 3 cách.
    CONSTRAINT chk_payment_target CHECK ((billId IS NOT NULL) + (depositId IS NOT NULL) <= 1),
    FOREIGN KEY (billId) REFERENCES bills(id) ON DELETE RESTRICT,
    FOREIGN KEY (depositId) REFERENCES deposits(id) ON DELETE RESTRICT,
    FOREIGN KEY (payerId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (landlordId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (receiverBankAccountId) REFERENCES bank_accounts(id) ON DELETE SET NULL,
    FOREIGN KEY (confirmedBy) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (proofImageMediaId) REFERENCES media_assets(id) ON DELETE SET NULL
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
    debtDueDate      DATE NULL,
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
    chargeBillId  BIGINT UNSIGNED NULL COMMENT 'Hóa đơn adhoc đã lập cho chi phí người thuê chịu; NULL nếu chưa lập',
    resolvedAt    DATETIME NULL,
    createdAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_mr_room (roomId, status),
    KEY idx_mr_tenant (tenantId, status),
    KEY idx_mr_assigned (assignedTo, status),
    UNIQUE KEY uq_mr_charge_bill (chargeBillId),
    CONSTRAINT chk_mr_cost CHECK ((estimatedCost IS NULL OR estimatedCost >= 0) AND (actualCost IS NULL OR actualCost >= 0)),
    FOREIGN KEY (roomId) REFERENCES rooms(id) ON DELETE RESTRICT,
    FOREIGN KEY (contractId) REFERENCES contracts(id) ON DELETE SET NULL,
    FOREIGN KEY (tenantId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (assignedTo) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (chargeBillId) REFERENCES bills(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE maintenance_images (
    id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    requestId  BIGINT UNSIGNED NOT NULL,
    mediaId    BIGINT UNSIGNED NOT NULL,
    createdAt  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_mi_request (requestId),
    FOREIGN KEY (requestId) REFERENCES maintenance_requests(id) ON DELETE CASCADE,
    FOREIGN KEY (mediaId) REFERENCES media_assets(id) ON DELETE RESTRICT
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
-- PHẦN 10: TƯƠNG TÁC (ĐÁNH GIÁ, BÁO CÁO, CHAT)
-- =====================================================================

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
    targetType  ENUM('house','room','review','user','listing') NOT NULL,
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
    attachmentMediaId BIGINT UNSIGNED NULL,
    readAt          DATETIME NULL,
    createdAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_msg_conversation (conversationId, id),
    CONSTRAINT chk_msg_content CHECK (body IS NOT NULL OR attachmentMediaId IS NOT NULL),
    FOREIGN KEY (conversationId) REFERENCES conversations(id) ON DELETE CASCADE,
    FOREIGN KEY (senderId) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (attachmentMediaId) REFERENCES media_assets(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- =====================================================================
-- PHẦN 11: THÔNG BÁO & NHẬT KÝ HOẠT ĐỘNG
-- =====================================================================

CREATE TABLE notifications (
    id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    userId       BIGINT UNSIGNED NOT NULL,
    title        VARCHAR(255) NOT NULL,
    message      TEXT NULL,
    type         ENUM('bill','payment','contract','deposit','request','maintenance','system') NOT NULL DEFAULT 'system',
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
-- PHẦN 12: MARKETPLACE TIN ĐĂNG & THU PHÍ NỀN TẢNG
-- Người dùng bất kỳ (đã đăng ký) có thể đăng tin thuê. Tin phải trả phí
-- mới được hiển thị. Tin VIP duyệt tự động, tin thường chờ kiểm duyệt.
-- =====================================================================

CREATE TABLE listing_packages (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code          VARCHAR(50) NOT NULL,
    name          VARCHAR(100) NOT NULL,
    tier          ENUM('normal','vip') NOT NULL DEFAULT 'normal' COMMENT 'VIP tự động duyệt và ưu tiên hiển thị',
    category      ENUM('phong_tro','o_ghep','nha_nguyen_can','can_ho_chung_cu','can_ho_mini','can_ho_dich_vu') NULL COMMENT 'NULL = áp dụng mọi loại tin',
    durationDays  SMALLINT UNSIGNED NOT NULL,
    price         DECIMAL(15,2) NOT NULL COMMENT 'Giá chưa VAT',
    isActive      BOOLEAN NOT NULL DEFAULT TRUE,
    sortOrder     SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    createdAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_listing_package_code (code),
    KEY idx_listing_package_active (isActive, category, sortOrder),
    CONSTRAINT chk_listing_package_duration CHECK (durationDays BETWEEN 1 AND 365),
    CONSTRAINT chk_listing_package_price CHECK (price >= 0)
) ENGINE=InnoDB;

-- Phí đẩy tin theo hạng gói (VIP). Mỗi gói có một mức giá đẩy tin.
CREATE TABLE listing_boost_prices (
    packageId     BIGINT UNSIGNED PRIMARY KEY,
    price         DECIMAL(15,2) NOT NULL COMMENT 'Phí đẩy tin chưa VAT',
    durationDays  SMALLINT UNSIGNED NOT NULL DEFAULT 7 COMMENT 'Số ngày được đẩy',
    isActive      BOOLEAN NOT NULL DEFAULT TRUE,
    updatedAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_listing_boost_price CHECK (price >= 0),
    CONSTRAINT chk_listing_boost_duration CHECK (durationDays BETWEEN 1 AND 365),
    FOREIGN KEY (packageId) REFERENCES listing_packages(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE listings (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    userId          BIGINT UNSIGNED NOT NULL COMMENT 'Người đăng tin',
    houseId         BIGINT UNSIGNED NULL COMMENT 'Nhà nguồn nếu tin gắn với nhà đã duyệt',
    roomId          BIGINT UNSIGNED NULL COMMENT 'Phòng nguồn nếu tin gắn với phòng cụ thể',
    category        ENUM('phong_tro','o_ghep','nha_nguyen_can','can_ho_chung_cu','can_ho_mini','can_ho_dich_vu') NOT NULL,
    title           VARCHAR(255) NOT NULL,
    slug            VARCHAR(280) NOT NULL,
    description     TEXT NOT NULL,
    price           DECIMAL(15,2) NOT NULL,
    depositAmount   DECIMAL(15,2) NULL,
    area            DECIMAL(7,2) NULL,
    address         VARCHAR(255) NOT NULL,
    provinceName    VARCHAR(100) NOT NULL,
    districtName    VARCHAR(100) NULL,
    wardName        VARCHAR(100) NULL,
    latitude        DECIMAL(10,7) NULL,
    longitude       DECIMAL(10,7) NULL,
    contactName     VARCHAR(100) NOT NULL,
    contactPhone    VARCHAR(20) NOT NULL,
    status          ENUM('draft','pending_payment','pending_review','published','rejected','expired','hidden','canceled')
                    NOT NULL DEFAULT 'draft',
    tier            ENUM('normal','vip') NOT NULL DEFAULT 'normal',
    packageId       BIGINT UNSIGNED NULL COMMENT 'Gói đã mua gần nhất',
    publishedAt     DATETIME NULL,
    expiresAt       DATETIME NULL,
    boostUntil      DATETIME NULL COMMENT 'Hạn đẩy tin (nếu có)',
    rejectReason    VARCHAR(500) NULL,
    hiddenByAdmin   BOOLEAN NOT NULL DEFAULT FALSE,
    hiddenReason    VARCHAR(500) NULL,
    reviewedBy      BIGINT UNSIGNED NULL,
    reviewedAt      DATETIME NULL,
    viewCount       INT UNSIGNED NOT NULL DEFAULT 0,
    deletedAt       DATETIME NULL,
    createdAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    activeKey       TINYINT AS (IF(deletedAt IS NULL, 1, NULL)) STORED,
    UNIQUE KEY uq_listing_slug (slug, activeKey),
    KEY idx_listing_owner (userId, status, createdAt),
    KEY idx_listing_public (status, tier, publishedAt, id),
    KEY idx_listing_category (category, provinceName, status, price),
    KEY idx_listing_house (houseId),
    KEY idx_listing_room (roomId),
    KEY idx_listing_room_active (roomId, status, expiresAt),
    KEY idx_listing_expiry (status, expiresAt),
    CONSTRAINT chk_listing_price CHECK (price >= 0),
    CONSTRAINT chk_listing_deposit CHECK (depositAmount IS NULL OR depositAmount >= 0),
    CONSTRAINT chk_listing_area CHECK (area IS NULL OR area > 0),
    CONSTRAINT chk_listing_lat CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
    CONSTRAINT chk_listing_lng CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (houseId) REFERENCES houses(id) ON DELETE SET NULL,
    FOREIGN KEY (roomId) REFERENCES rooms(id) ON DELETE SET NULL,
    FOREIGN KEY (packageId) REFERENCES listing_packages(id) ON DELETE SET NULL,
    FOREIGN KEY (reviewedBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE listing_images (
    id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    listingId  BIGINT UNSIGNED NOT NULL,
    mediaId    BIGINT UNSIGNED NOT NULL,
    isPrimary  BOOLEAN NOT NULL DEFAULT FALSE,
    sortOrder  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    KEY idx_listing_images (listingId, isPrimary, sortOrder),
    FOREIGN KEY (listingId) REFERENCES listings(id) ON DELETE CASCADE,
    FOREIGN KEY (mediaId) REFERENCES media_assets(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE listing_amenities (
    listingId  BIGINT UNSIGNED NOT NULL,
    amenityId  BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (listingId, amenityId),
    FOREIGN KEY (listingId) REFERENCES listings(id) ON DELETE CASCADE,
    FOREIGN KEY (amenityId) REFERENCES amenities(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE listing_favorites (
    userId     BIGINT UNSIGNED NOT NULL,
    listingId  BIGINT UNSIGNED NOT NULL,
    createdAt  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (userId, listingId),
    KEY idx_listing_favorite_listing (listingId),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (listingId) REFERENCES listings(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE listing_orders (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    orderCode       VARCHAR(40) NOT NULL COMMENT 'Mã đơn hàng, cũng là vnp_TxnRef',
    listingId       BIGINT UNSIGNED NOT NULL,
    userId          BIGINT UNSIGNED NOT NULL,
    packageId       BIGINT UNSIGNED NOT NULL,
    tier            ENUM('normal','vip') NOT NULL,
    durationDays    SMALLINT UNSIGNED NOT NULL,
    orderType       ENUM('new','renew','boost') NOT NULL DEFAULT 'new' COMMENT 'new=đăng mới, renew=gia hạn, boost=đẩy tin',
    boostDays       SMALLINT UNSIGNED NULL COMMENT 'Số ngày đẩy tin khi orderType=boost',
    amount          DECIMAL(15,2) NOT NULL COMMENT 'Tiền hàng chưa VAT',
    vatPercent      DECIMAL(5,2) NOT NULL DEFAULT 0,
    vatAmount       DECIMAL(15,2) NOT NULL DEFAULT 0,
    totalAmount     DECIMAL(15,2) NOT NULL COMMENT 'Số tiền thu thực tế',
    status          ENUM('pending','success','failed','canceled') NOT NULL DEFAULT 'pending',
    provider        ENUM('vnpay') NOT NULL DEFAULT 'vnpay',
    idempotencyKey  VARCHAR(64) NOT NULL,
    gatewayTxnId    VARCHAR(100) NULL,
    paidAt          DATETIME NULL,
    expiresAt       DATETIME NULL COMMENT 'Hạn thanh toán đơn',
    overpaidAt      DATETIME NULL COMMENT 'Thời điểm ghi nhận tiền về nhưng không thể áp dụng đơn',
    overpaidReason  VARCHAR(100) NULL,
    activeKey       TINYINT AS (IF(status = 'pending', 1, NULL)) STORED COMMENT 'Khóa duy nhất cho đơn đang chờ thanh toán',
    createdAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_listing_order_code (orderCode),
    UNIQUE KEY uq_listing_order_idempotency (idempotencyKey),
    UNIQUE KEY uq_listing_order_one_pending (listingId, orderType, activeKey),
    KEY idx_listing_order_listing (listingId, status),
    KEY idx_listing_order_user (userId, createdAt),
    KEY idx_listing_order_provider (provider, gatewayTxnId),
    CONSTRAINT chk_listing_order_amount CHECK (amount >= 0 AND vatAmount >= 0 AND totalAmount > 0),
    CONSTRAINT chk_listing_order_vat CHECK (vatPercent BETWEEN 0 AND 100),
    FOREIGN KEY (listingId) REFERENCES listings(id) ON DELETE RESTRICT,
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (packageId) REFERENCES listing_packages(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE payment_webhook_events (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    provider      ENUM('vnpay') NOT NULL,
    eventId       VARCHAR(150) NOT NULL COMMENT 'Khóa duy nhất từ cổng (vnp_TransactionNo / TxnRef+ResponseCode)',
    txnRef        VARCHAR(100) NULL,
    status        ENUM('received','processed','failed') NOT NULL DEFAULT 'received',
    attempts      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    lastError     VARCHAR(500) NULL,
    payload       JSON NULL,
    receivedAt    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    processedAt   DATETIME NULL,
    updatedAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_webhook_event (provider, eventId),
    KEY idx_webhook_status (status, receivedAt),
    KEY idx_webhook_txn (txnRef)
) ENGINE=InnoDB;

CREATE TABLE landlord_subscriptions (
    id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    houseId            BIGINT UNSIGNED NOT NULL,
    landlordId         BIGINT UNSIGNED NOT NULL,
    pricePerRoom       DECIMAL(15,2) NOT NULL,
    roomCount          SMALLINT UNSIGNED NOT NULL,
    monthlyAmount      DECIMAL(15,2) NOT NULL,
    status             ENUM('active','warning','locked','canceled') NOT NULL DEFAULT 'active',
    currentPeriodStart DATE NOT NULL,
    currentPeriodEnd   DATE NOT NULL,
    nextDueDate        DATE NOT NULL,
    warnDaysBefore     TINYINT UNSIGNED NOT NULL DEFAULT 3,
    graceDays          TINYINT UNSIGNED NOT NULL DEFAULT 7,
    lockedAt           DATETIME NULL,
    createdAt          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_subscription_house (houseId),
    KEY idx_subscription_due (status, nextDueDate),
    KEY idx_subscription_landlord (landlordId),
    CONSTRAINT chk_subscription_amount CHECK (pricePerRoom >= 0 AND monthlyAmount >= 0),
    FOREIGN KEY (houseId) REFERENCES houses(id) ON DELETE CASCADE,
    FOREIGN KEY (landlordId) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE subscription_invoices (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    subscriptionId  BIGINT UNSIGNED NOT NULL,
    kind            ENUM('regular','adjustment') NOT NULL DEFAULT 'regular',
    periodStart     DATE NOT NULL,
    periodEnd       DATE NOT NULL,
    roomCount       SMALLINT UNSIGNED NOT NULL,
    pricePerRoom    DECIMAL(15,2) NOT NULL,
    amount          DECIMAL(15,2) NOT NULL COMMENT 'Tiền phí quản lý chưa VAT',
    vatPercent      DECIMAL(5,2) NOT NULL DEFAULT 0,
    vatAmount       DECIMAL(15,2) NOT NULL DEFAULT 0,
    totalAmount     DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'Tổng phải trả (amount + VAT)',
    status          ENUM('pending','paid','overdue','canceled') NOT NULL DEFAULT 'pending',
    dueDate         DATE NOT NULL,
    paidAt          DATETIME NULL,
    createdAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_subscription_invoice_period (subscriptionId, periodStart, kind),
    KEY idx_subscription_invoice_due (status, dueDate),
    CONSTRAINT chk_subscription_invoice_amount CHECK (amount > 0),
    CONSTRAINT chk_subscription_invoice_total CHECK (totalAmount >= amount),
    CONSTRAINT chk_subscription_invoice_vat CHECK (vatPercent BETWEEN 0 AND 100),
    FOREIGN KEY (subscriptionId) REFERENCES landlord_subscriptions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE subscription_invoice_items (
    id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    invoiceId  BIGINT UNSIGNED NOT NULL,
    houseId    BIGINT UNSIGNED NOT NULL,
    roomCount  SMALLINT UNSIGNED NOT NULL,
    amount     DECIMAL(15,2) NOT NULL,
    UNIQUE KEY uq_subscription_invoice_item_house (invoiceId, houseId),
    FOREIGN KEY (invoiceId) REFERENCES subscription_invoices(id) ON DELETE CASCADE,
    FOREIGN KEY (houseId) REFERENCES houses(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE subscription_payments (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    paymentCode     VARCHAR(40) NOT NULL COMMENT 'Mã giao dịch, cũng là vnp_TxnRef',
    invoiceId       BIGINT UNSIGNED NOT NULL,
    subscriptionId  BIGINT UNSIGNED NOT NULL,
    landlordId      BIGINT UNSIGNED NOT NULL,
    amount          DECIMAL(15,2) NOT NULL,
    status          ENUM('pending','success','failed','canceled') NOT NULL DEFAULT 'pending',
    provider        ENUM('vnpay') NOT NULL DEFAULT 'vnpay',
    idempotencyKey  VARCHAR(64) NOT NULL,
    gatewayTxnId    VARCHAR(100) NULL,
    paidAt          DATETIME NULL,
    expiresAt       DATETIME NULL COMMENT 'Hạn thanh toán giao dịch',
    overpaidAt      DATETIME NULL COMMENT 'Thời điểm ghi nhận tiền về nhưng hóa đơn đã kết thúc',
    overpaidReason  VARCHAR(100) NULL,
    activeKey       TINYINT AS (IF(status = 'pending', 1, NULL)) STORED COMMENT 'Khóa duy nhất cho giao dịch đang chờ thanh toán',
    createdAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_subscription_payment_code (paymentCode),
    UNIQUE KEY uq_subscription_payment_idempotency (idempotencyKey),
    UNIQUE KEY uq_subscription_payment_one_pending (invoiceId, activeKey),
    KEY idx_subscription_payment_invoice (invoiceId, status),
    KEY idx_subscription_payment_landlord (landlordId, createdAt),
    KEY idx_subscription_payment_provider (provider, gatewayTxnId),
    CONSTRAINT chk_subscription_payment_amount CHECK (amount > 0),
    FOREIGN KEY (invoiceId) REFERENCES subscription_invoices(id) ON DELETE CASCADE,
    FOREIGN KEY (subscriptionId) REFERENCES landlord_subscriptions(id) ON DELETE CASCADE,
    FOREIGN KEY (landlordId) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- =====================================================================
-- PHẦN 13: HOÀN TIỀN HÓA ĐƠN, CHI TRẢ CHỦ TRỌ & THU HỒI
-- =====================================================================

-- Hoàn tiền TOÀN PHẦN cho một giao dịch thanh toán hóa đơn đã thành công.
-- payment_refunds chỉ áp dụng cho payment không gắn cọc và không phải deposit_offset.
CREATE TABLE payment_refunds (
    id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    refundCode       VARCHAR(30) NOT NULL,
    paymentId        BIGINT UNSIGNED NOT NULL,
    amount           DECIMAL(15,2) NOT NULL,
    reason           VARCHAR(500) NOT NULL,
    status           ENUM('pending','processing','success','failed','canceled') NOT NULL DEFAULT 'pending',
    idempotencyKey   VARCHAR(64) NOT NULL,
    requestedBy      BIGINT UNSIGNED NOT NULL,
    processedBy      BIGINT UNSIGNED NULL,
    processedAt      DATETIME NULL,
    completedAt      DATETIME NULL,
    note             VARCHAR(500) NULL,
    activePaymentKey BIGINT UNSIGNED AS (IF(status IN ('pending','processing','success'), paymentId, NULL)) STORED,
    createdAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_payment_refund_code (refundCode),
    UNIQUE KEY uq_payment_refund_idempotency (idempotencyKey),
    UNIQUE KEY uq_payment_refund_active_payment (activePaymentKey),
    KEY idx_payment_refund_payment (paymentId, status),
    KEY idx_payment_refund_status (status, createdAt),
    CONSTRAINT chk_payment_refund_amount CHECK (amount > 0),
    FOREIGN KEY (paymentId) REFERENCES payments(id) ON DELETE RESTRICT,
    FOREIGN KEY (requestedBy) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (processedBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Kỳ chi trả cho chủ trọ. Số tiền là snapshot tại thời điểm tạo kỳ chi trả.
CREATE TABLE landlord_payouts (
    id                     BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    payoutCode             VARCHAR(30) NOT NULL,
    landlordId             BIGINT UNSIGNED NOT NULL,
    periodStart            DATE NOT NULL,
    periodEnd              DATE NOT NULL,
    grossAmount            DECIMAL(15,2) NOT NULL DEFAULT 0,
    commissionAmount       DECIMAL(15,2) NOT NULL DEFAULT 0,
    recoveryDeduction      DECIMAL(15,2) NOT NULL DEFAULT 0,
    netAmount              DECIMAL(15,2) NOT NULL DEFAULT 0,
    status                 ENUM('pending','processing','paid','failed','canceled') NOT NULL DEFAULT 'pending',
    idempotencyKey         VARCHAR(64) NOT NULL,
    receiverBankAccountId  BIGINT UNSIGNED NULL,
    receiverBankName       VARCHAR(100) NULL,
    receiverBankBin        VARCHAR(10) NULL,
    receiverAccountNumber  VARCHAR(255) NULL COMMENT 'Bản sao đã mã hóa của số tài khoản tại thời điểm tạo kỳ',
    receiverAccountHolder  VARCHAR(100) NULL,
    requestedBy            BIGINT UNSIGNED NULL COMMENT 'NULL nếu do job tự động tạo',
    processedBy            BIGINT UNSIGNED NULL,
    paidAt                 DATETIME NULL,
    failedAt               DATETIME NULL,
    canceledAt             DATETIME NULL,
    note                   VARCHAR(500) NULL,
    createdAt              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_landlord_payout_code (payoutCode),
    UNIQUE KEY uq_landlord_payout_idempotency (idempotencyKey),
    KEY idx_payout_landlord (landlordId, status, periodEnd),
    KEY idx_payout_status_period (status, periodEnd),
    CONSTRAINT chk_landlord_payout_period CHECK (periodEnd >= periodStart),
    CONSTRAINT chk_landlord_payout_amounts CHECK (
        grossAmount > 0 AND commissionAmount >= 0 AND recoveryDeduction >= 0 AND netAmount >= 0
        AND netAmount = grossAmount - commissionAmount - recoveryDeduction
    ),
    FOREIGN KEY (landlordId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (receiverBankAccountId) REFERENCES bank_accounts(id) ON DELETE SET NULL,
    FOREIGN KEY (requestedBy) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (processedBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Chi tiết từng payment được gom vào kỳ chi trả.
CREATE TABLE payout_items (
    id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    payoutId          BIGINT UNSIGNED NOT NULL,
    paymentId         BIGINT UNSIGNED NOT NULL,
    amount            DECIMAL(15,2) NOT NULL,
    commissionPercent DECIMAL(5,2) NOT NULL DEFAULT 0,
    commissionAmount  DECIMAL(15,2) NOT NULL DEFAULT 0,
    netAmount         DECIMAL(15,2) NOT NULL,
    releasedAt        DATETIME NULL COMMENT 'Set khi kỳ chi trả bị hủy để payment có thể vào kỳ sau',
    activePaymentKey  BIGINT UNSIGNED AS (IF(releasedAt IS NULL, paymentId, NULL)) STORED,
    createdAt         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_payout_item_payment (payoutId, paymentId),
    UNIQUE KEY uq_payout_item_active_payment (activePaymentKey),
    KEY idx_payout_item_payout (payoutId),
    KEY idx_payout_item_payment (paymentId),
    CONSTRAINT chk_payout_item_amount CHECK (amount > 0 AND commissionPercent BETWEEN 0 AND 100),
    CONSTRAINT chk_payout_item_net CHECK (
        commissionAmount >= 0 AND netAmount >= 0
        AND netAmount = amount - commissionAmount
    ),
    FOREIGN KEY (payoutId) REFERENCES landlord_payouts(id) ON DELETE RESTRICT,
    FOREIGN KEY (paymentId) REFERENCES payments(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- Khoản thu hồi phát sinh khi payment trong một kỳ chi trả đã 'paid' bị hoàn tiền.
CREATE TABLE payout_refund_recoveries (
    id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    payoutItemId     BIGINT UNSIGNED NOT NULL,
    paymentId        BIGINT UNSIGNED NOT NULL,
    refundId         BIGINT UNSIGNED NOT NULL,
    landlordId       BIGINT UNSIGNED NOT NULL,
    amount           DECIMAL(15,2) NOT NULL,
    recoveredAmount  DECIMAL(15,2) NOT NULL DEFAULT 0,
    status           ENUM('pending','recovered','failed','canceled') NOT NULL DEFAULT 'pending',
    processedBy      BIGINT UNSIGNED NULL,
    processedAt      DATETIME NULL,
    note             VARCHAR(500) NULL,
    createdAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_payout_recovery_refund (refundId),
    UNIQUE KEY uq_payout_recovery_item (payoutItemId),
    KEY idx_payout_recovery_landlord (landlordId, status),
    KEY idx_payout_recovery_payment (paymentId, status),
    CONSTRAINT chk_payout_recovery_amount CHECK (
        amount > 0 AND recoveredAmount >= 0 AND recoveredAmount <= amount
    ),
    FOREIGN KEY (payoutItemId) REFERENCES payout_items(id) ON DELETE RESTRICT,
    FOREIGN KEY (paymentId) REFERENCES payments(id) ON DELETE RESTRICT,
    FOREIGN KEY (refundId) REFERENCES payment_refunds(id) ON DELETE RESTRICT,
    FOREIGN KEY (landlordId) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (processedBy) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Phân bổ số tiền đã khấu trừ thu hồi vào từng kỳ chi trả (dùng để hoàn tác khi hủy kỳ).
CREATE TABLE payout_recovery_items (
    id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    payoutId    BIGINT UNSIGNED NOT NULL,
    recoveryId  BIGINT UNSIGNED NOT NULL,
    amount      DECIMAL(15,2) NOT NULL,
    createdAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_payout_recovery_item_pair (payoutId, recoveryId),
    KEY idx_payout_recovery_item_recovery (recoveryId),
    CONSTRAINT chk_payout_recovery_item_amount CHECK (amount > 0),
    FOREIGN KEY (payoutId) REFERENCES landlord_payouts(id) ON DELETE RESTRICT,
    FOREIGN KEY (recoveryId) REFERENCES payout_refund_recoveries(id) ON DELETE RESTRICT
) ENGINE=InnoDB;
