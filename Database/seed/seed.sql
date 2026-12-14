-- DỮ LIỆU KHỞI TẠO TỐI THIỂU
-- =====================================================================

INSERT INTO app_settings (id, appName, currency, timeZone, defaultCommissionPercent, depositHoldHours,
                          lateFeePercent, lateFeeGraceDays, vatPercent, subscriptionPricePerRoom,
                          subscriptionGraceDays, subscriptionWarnDaysBefore)
VALUES (1, 'Rental Management System', 'VND', 'Asia/Ho_Chi_Minh', 0, 24, 0, 0, 8, 10000, 3, 3);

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
-- SEED RBAC: 6 ROLES + 55 PERMISSIONS + ROLE-PERMISSION MAPPINGS
-- =====================================================================
INSERT INTO roles (id, name, displayName, description, isSystem, scopeType) VALUES
(1, 'admin',             'Quản trị hệ thống', 'Toàn quyền hệ thống, duyệt KYC, quản lý tài khoản, xem mọi dữ liệu tài chính', TRUE, 'platform'),
(2, 'landlord_manager',  'Chủ trọ quản lý',  'Chủ trọ có thể thêm nhà, thêm phòng, thêm nhân viên, xem/duyệt hợp đồng, xem hóa đơn', TRUE, 'self'),
(3, 'tenant',            'Người thuê',       'Có thể xem phòng, gửi yêu cầu xem, ký hợp đồng, xem hóa đơn, gửi bảo trì', TRUE, 'self'),
(4, 'house_manager',     'Quản lý nhà',      'Quản lý 1 nhà cụ thể: phòng, dịch vụ, cọc, hợp đồng, hóa đơn', TRUE, 'house'),
(5, 'house_caretaker',   'Nhân viên nhà',   'Quản lý một nhà duy nhất: phòng, dịch vụ, cọc, bàn giao, bảo trì', TRUE, 'house'),
(6, 'house_accountant',  'Kế toán nhà',     'Xem và quản lý hóa đơn, thanh toán, cọc cho 1 nhà', TRUE, 'house');

-- Permission codes cấp cao chia theo module:action 2 tầng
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
(44, 'system:settings',             'system', 'settings', 'Cài đặt hệ thống'),
(45, 'role:view',                    'role', 'view',    'Xem vai trò và quyền'),
(46, 'move_out:create',              'move_out', 'create', 'Gửi/hủy yêu cầu trả phòng'),
(47, 'move_out:handle',              'move_out', 'handle', 'Duyệt/từ chối yêu cầu trả phòng'),
(48, 'settlement:manage',            'settlement', 'manage', 'Lập và hoàn tất quyết toán trả phòng'),
(49, 'listing:create',               'listing', 'create', 'Đăng tin cho thuê'),
(50, 'listing:update',               'listing', 'update', 'Sửa tin cho thuê của mình'),
(51, 'listing:view',                 'listing', 'view',   'Xem tin cho thuê'),
(52, 'listing:moderate',             'listing', 'moderate', 'Kiểm duyệt tin cho thuê'),
(53, 'listing:price_manage',         'listing', 'price_manage', 'Quản lý bảng giá tin đăng'),
(54, 'subscription:manage',          'subscription', 'manage', 'Quản lý phí quản lý và khóa tài khoản chủ trọ'),
(55, 'subscription:view',            'subscription', 'view', 'Xem tình trạng phí quản lý');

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
    SELECT 'admin' AS rn, 'role:view' AS pc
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
    UNION ALL
    SELECT 'tenant' AS rn, 'move_out:create' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'move_out:handle' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'settlement:manage' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'move_out:handle' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'settlement:manage' AS pc
    UNION ALL
    SELECT 'house_caretaker' AS rn, 'move_out:handle' AS pc
    UNION ALL
    SELECT 'house_accountant' AS rn, 'settlement:manage' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'listing:view' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'listing:moderate' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'listing:price_manage' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'subscription:manage' AS pc
    UNION ALL
    SELECT 'admin' AS rn, 'subscription:view' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'listing:create' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'listing:update' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'listing:view' AS pc
    UNION ALL
    SELECT 'landlord_manager' AS rn, 'subscription:view' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'listing:create' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'listing:update' AS pc
    UNION ALL
    SELECT 'tenant' AS rn, 'listing:view' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'listing:create' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'listing:update' AS pc
    UNION ALL
    SELECT 'house_manager' AS rn, 'listing:view' AS pc
    UNION ALL
    SELECT 'house_caretaker' AS rn, 'listing:view' AS pc
    UNION ALL
    SELECT 'house_accountant' AS rn, 'listing:view' AS pc
) m
JOIN roles r ON r.name = m.rn
JOIN permissions p ON p.code = m.pc;

-- Gói đăng tin mặc định (giá chưa VAT; admin có thể sửa qua API)
INSERT INTO listing_packages (code, name, tier, category, durationDays, price, isActive, sortOrder) VALUES
('normal_7',  'Tin thường 7 ngày',  'normal', NULL, 7,  20000,  TRUE, 10),
('normal_10', 'Tin thường 10 ngày', 'normal', NULL, 10, 30000,  TRUE, 15),
('normal_15', 'Tin thường 15 ngày', 'normal', NULL, 15, 40000,  TRUE, 17),
('normal_30', 'Tin thường 30 ngày', 'normal', NULL, 30, 50000,  TRUE, 20),
('vip_7',     'Tin VIP 7 ngày',     'vip',    NULL, 7,  100000, TRUE, 30),
('vip_10',    'Tin VIP 10 ngày',    'vip',    NULL, 10, 150000, TRUE, 33),
('vip_15',    'Tin VIP 15 ngày',    'vip',    NULL, 15, 200000, TRUE, 35),
('vip_30',    'Tin VIP 30 ngày',    'vip',    NULL, 30, 300000, TRUE, 40);

-- Giá đẩy tin mặc định cho gói VIP (giá chưa VAT)
INSERT INTO listing_boost_prices (packageId, price, durationDays, isActive)
SELECT id, 30000, 7, TRUE FROM listing_packages WHERE code = 'vip_7'
UNION ALL
SELECT id, 50000, 7, TRUE FROM listing_packages WHERE code = 'vip_30';