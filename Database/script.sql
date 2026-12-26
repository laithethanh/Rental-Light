-- Active: 1792554190256@@127.0.0.1@3306@rental_light
SELECT * FROM users WHERE email="landlord@demo.rental";

SELECT * FROM landlord_profiles;

SELECT * FROM listings;

SELECT * FROM landlord_subscriptions WHERE `landlordId` = 2;

SELECT * FROM subscription_payments WHERE `landlordId` = 2 ORDER BY id;

SELECT * FROM notifications WHERE `userId`=33;

SELECT * FROM media_assets WHERE id = 2721;

SELECT COUNT(*) FROM houses;

SELECT * FROM user_roles;

SELECT * from sessions;

select * from refresh_tokens;

select * from otp_codes;

select * from media_assets;

select * from activity_logs;

select * from security_events;

SELECT COUNT(*) FROM rooms;

-- Thay 123 bằng data.user.id của tài khoản Admin A.
SET @admin_user_id = 4;

-- Kiểm tra user và role trước khi cấp quyền.
SELECT id, phone, status
FROM users
WHERE id = @admin_user_id;

SELECT id, name, scopeType
FROM roles
WHERE name = 'admin' AND scopeType = 'platform';

-- Gán platform admin nếu user chưa có assignment active.
INSERT INTO user_roles
  (userId, roleId, scopeType, grantedBy, expiresAt, revokedAt)
SELECT
  @admin_user_id, r.id, 'platform', NULL, NULL, NULL
FROM roles r
WHERE r.name = 'admin'
  AND r.scopeType = 'platform'
  AND NOT EXISTS (
    SELECT 1
    FROM user_roles ur
    WHERE ur.userId = @admin_user_id
      AND ur.roleId = r.id
      AND ur.revokedAt IS NULL
      AND (ur.expiresAt IS NULL OR ur.expiresAt > NOW())
  );

-- Xác nhận assignment đã được tạo.
SELECT ur.id, ur.userId, r.name AS roleName, ur.scopeType, ur.revokedAt
FROM user_roles ur
JOIN roles r ON r.id = ur.roleId
WHERE ur.userId = @admin_user_id;