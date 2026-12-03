# Manual API Testing bằng Postman

Tài liệu này hướng dẫn kiểm thử thủ công tất cả API đang được mount trong backend hiện tại. Cập nhật theo source code tại ngày **27/11/2026**.

> Phạm vi hiện tại gồm **26 endpoint** thuộc Auth, Me, Admin và Health. Các API nghiệp vụ như nhà, phòng, hợp đồng, hóa đơn, thanh toán... chưa được mount trong `src/routes/index.ts`, nên không thuộc phạm vi kiểm thử của tài liệu này.

## 0. Kiểm tra môi trường trước khi test

### 0.1. Kết quả kiểm tra tại máy hiện tại

| Hạng mục                                     | Kết quả         | Ghi chú                                                                                                                                                                |
| ---------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| File `Backend-Rental-Management-System/.env` | Có               | Đã kiểm tra sự hiện diện của biến; không đưa giá trị bí mật vào tài liệu.                                                                             |
| `NODE_ENV`                                   | `development`   | Phù hợp kiểm thử local.                                                                                                                                             |
| Database config                                | Đã nạp được | `DB_HOST`, `DB_USER`, `DB_NAME` đã có giá trị; kết nối MySQL thực tế thành công.                                                                       |
| MySQL schema                                   | Sẵn sàng        | Database có 56 bảng; đã tìm thấy các role hệ thống: `admin`, `landlord_manager`, `tenant`, `house_manager`, `house_caretaker`, `house_accountant`. |
| Tài khoản người dùng                      | Chưa có         | Truy vấn hiện tại trả về 0 user.                                                                                                                                   |
| Tài khoản admin                              | Chưa có         | Chưa có platform-admin assignment.                                                                                                                                    |
| `npm run typecheck`                          | Pass              | Đã chạy thành công.                                                                                                                                                |
| `GET /api/health` trong app test             | HTTP 200          | Database health trả về `up`.                                                                                                                                        |
| Server tại `localhost:8000`                 | Chưa chạy       | Cổng 8000 chưa lắng nghe tại thời điểm kiểm tra.                                                                                                                |

**Kết luận:** cấu hình hiện tại đủ để backend nạp config và kết nối MySQL ở môi trường development. Chưa thể gửi request Postman cho tới khi mày khởi động server. Có hai secret đang dùng giá trị fallback không an toàn và một tính năng phụ thuộc dịch vụ ngoài chưa thể test thành công; chi tiết ở dưới.

### 0.2. Những biến cần bổ sung/chỉnh sửa

| Biến                                                                                   | Hiện trạng                                                                                         | Việc cần làm                                                                                                                                              |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `OTP_HASH_PEPPER`                                                                     | Chưa khai báo; backend cảnh báo và dùng fallback development                                   | **Nên bổ sung ngay** một chuỗi ngẫu nhiên riêng, tối thiểu 32 ký tự. Nên làm trước khi tạo OTP.                                        |
| `JWT_ACCESS_SECRET`                                                                   | Chưa khai báo; backend cảnh báo và dùng fallback development                                   | **Nên bổ sung ngay** một secret ngẫu nhiên riêng, tối thiểu 32 ký tự. Nên làm trước khi đăng nhập/lấy token.                         |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`            | Chưa cấu hình                                                                                     | Chỉ cần bổ sung nếu muốn test luồng upload avatar thành công. Thiếu chúng thì upload sẽ trả lỗi phụ thuộc dịch vụ (`DEPENDENCY_FAILED`). |
| `TURNSTILE_ENABLED`                                                                   | Chưa khai báo; mặc định `false` ở development                                                | Không cần bổ sung khi test local. Vì vậy request OTP/forgot-password không cần `turnstileToken`.                                                    |
| `SMS_PROVIDER`, `EMAIL_PROVIDER`                                                    | Chưa khai báo; mặc định lần lượt là `console`, `console` ở development                 | Không cần bổ sung. OTP sẽ được in ra terminal đang chạy backend, không gửi SMS/email thật.                                                       |
| `CORS_CREDENTIALS`, `APP_NAME`, `TRUST_PROXY` và các biến TTL/rate limit khác | Chưa khai báo                                                                                      | Có default trong `src/config/env.ts`; không bắt buộc cho lần test Postman local này.                                                                 |
| Các biến `REDIS_*`                                                                  | Có trong `.env`, nhưng không được backend hiện tại tham chiếu trong source config/runtime | Không cần điền `REDIS_URL`, username hoặc password để chạy các API hiện tại.                                                                    |

Tạo hai chuỗi bí mật khác nhau bằng cách chạy lệnh sau hai lần trong PowerShell tại thư mục backend:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Thêm vào `.env` (không commit file `.env` và không gửi các giá trị này lên chat):

```dotenv
OTP_HASH_PEPPER=<chuỗi_ngẫu_nhiên_thứ_nhất>
JWT_ACCESS_SECRET=<chuỗi_ngẫu_nhiên_thứ_hai>
```

Nếu muốn kiểm thử upload avatar thật, cấu hình thêm Cloudinary:

```dotenv
CLOUDINARY_CLOUD_NAME=<cloud_name>
CLOUDINARY_API_KEY=<api_key>
CLOUDINARY_API_SECRET=<api_secret>
CLOUDINARY_FOLDER_PREFIX=rms/development
```

Sau khi sửa `.env`, phải khởi động lại backend. Thay `JWT_ACCESS_SECRET` sẽ làm token cũ không còn xác thực được; thay `OTP_HASH_PEPPER` sẽ khiến OTP đã tạo bằng pepper cũ không xác thực được. Database hiện chưa có user nên đây là thời điểm thích hợp để cấu hình hai secret này.

`CORS_ORIGIN=*` hiện tại dùng được cho Postman. Khi kiểm tra frontend chạy bằng browser và cần cookie cross-origin, hãy đặt `CORS_ORIGIN` thành đúng origin frontend (ví dụ `http://localhost:3000`) và `CORS_CREDENTIALS=true`; không dùng wildcard cho luồng credentials.

### 0.3. Khởi động backend

Mở terminal tại `Backend-Rental-Management-System`:

```powershell
npm run dev
```

Khi khởi động thành công, terminal phải có thông báo kết nối MySQL và server chạy tại `http://localhost:8000` (hoặc port đã cấu hình). Giữ terminal này mở để xem OTP console và log request.

Kiểm tra nhanh trong Postman:

```http
GET http://localhost:8000/api/health
```

Kỳ vọng `200 OK`, body có `status: "ok"` và `checks.database.status: "up"`. Nếu nhận `503`/`degraded`, kiểm tra kết nối MySQL trước khi test endpoint khác.

> **Cảnh báo dữ liệu:** API đăng ký, đổi thông tin, đổi mật khẩu, khóa tài khoản và xóa tài khoản đều ghi dữ liệu thật vào database đang kết nối. Chỉ test trên database development có thể reset được và bằng tài khoản thử nghiệm. Không dùng tài khoản cá nhân, không chạy `DELETE /api/me` trên tài khoản admin duy nhất.

## 1. Phạm vi endpoint

| Nhóm  | Method | Endpoint                                         | Auth                                        |
| ------ | ------ | ------------------------------------------------ | ------------------------------------------- |
| Health | GET    | `/api/health`                                  | Không                                      |
| Auth   | POST   | `/api/auth/otp/request`                        | Không                                      |
| Auth   | POST   | `/api/auth/register`                           | Không                                      |
| Auth   | POST   | `/api/auth/login`                              | Không                                      |
| Auth   | POST   | `/api/auth/refresh`                            | Refresh cookie + attempt header             |
| Auth   | POST   | `/api/auth/logout`                             | Bearer access token                         |
| Auth   | POST   | `/api/auth/logout-all`                         | Bearer access token                         |
| Auth   | POST   | `/api/auth/password/forgot`                    | Không                                      |
| Auth   | POST   | `/api/auth/password/reset`                     | Không                                      |
| Auth   | POST   | `/api/auth/password/change`                    | Bearer access token                         |
| Me     | GET    | `/api/me`                                      | Bearer access token                         |
| Me     | PATCH  | `/api/me`                                      | Bearer access token                         |
| Me     | PUT    | `/api/me/avatar`                               | Bearer access token                         |
| Me     | DELETE | `/api/me/avatar`                               | Bearer access token                         |
| Me     | GET    | `/api/me/permissions`                          | Bearer access token                         |
| Me     | GET    | `/api/me/sessions`                             | Bearer access token                         |
| Me     | DELETE | `/api/me/sessions/:sessionId`                  | Bearer access token                         |
| Me     | POST   | `/api/me/contact/change/request-otp`           | Bearer access token                         |
| Me     | POST   | `/api/me/contact/change/confirm`               | Bearer access token                         |
| Me     | DELETE | `/api/me`                                      | Bearer access token                         |
| Admin  | GET    | `/api/admin/users`                             | Admin permission `accounts:view`          |
| Admin  | GET    | `/api/admin/users/:userId`                     | Admin permission `accounts:view`          |
| Admin  | PATCH  | `/api/admin/users/:userId/status`              | Admin permission `accounts:manage_others` |
| Admin  | GET    | `/api/admin/roles`                             | Admin permission `roles:view`             |
| Admin  | POST   | `/api/admin/users/:userId/roles`               | Admin permission `role:assign`            |
| Admin  | DELETE | `/api/admin/users/:userId/roles/:assignmentId` | Admin permission `role:assign`            |

## 2. Thiết lập Postman

### 2.1. Tạo Environment

Trong Postman, tạo environment `RMS Local` với các biến:

| Variable         | Initial value             | Ý nghĩa                                 |
| ---------------- | ------------------------- | ----------------------------------------- |
| `baseUrl`      | `http://localhost:8000` | Base URL backend                          |
| `accessToken`  | để trống               | Access token sau login/refresh            |
| `userId`       | để trống               | ID user đăng ký                        |
| `adminUserId`  | để trống               | ID user được bootstrap admin           |
| `targetUserId` | để trống               | ID user dùng để admin thao tác        |
| `roleId`       | để trống               | ID role lấy từ API list roles           |
| `assignmentId` | để trống               | ID role assignment trả về khi gán role |
| `sessionId`    | để trống               | ID session lấy từ API list sessions     |

Chọn `RMS Local` làm environment đang hoạt động. URL của các request dùng `{{baseUrl}}`.

### 2.2. Header và Authorization

Với request JSON, dùng:

```http
Content-Type: application/json
Accept: application/json
```

Với endpoint cần đăng nhập, thêm:

```http
Authorization: Bearer {{accessToken}}
```

Không tự đặt `Content-Type: application/json` cho request upload multipart; để Postman tự tạo `multipart/form-data` boundary.

### 2.3. Cookie refresh token

- Login trả access token trong JSON và refresh token trong cookie `HttpOnly` (mặc định tên cookie là `rms_refresh_token`).
- Postman thường tự lưu cookie từ response. Mở **Cookies** trong Postman để kiểm tra cookie của `localhost`.
- Luôn dùng nhất quán `localhost`; không đăng nhập bằng `localhost` rồi refresh bằng `127.0.0.1`, vì cookie được phân theo host.
- Không cần và không nên chép refresh token vào `Authorization`. Refresh endpoint đọc refresh token từ cookie.
- Mỗi lần refresh cần header `X-Refresh-Attempt-Id`, giá trị dài 16–128 ký tự và chỉ gồm chữ, số, `_`, `-`. Có thể dùng `{{$guid}}` của Postman.

### 2.4. Tự lưu access token sau login/refresh

Trong tab **Scripts → Post-response** của request Login, thêm:

```javascript
const body = pm.response.json();
if (pm.response.code === 200 && body?.data?.tokens?.accessToken) {
  pm.environment.set("accessToken", body.data.tokens.accessToken);
}
if (pm.response.code === 200 && body?.data?.user?.id) {
  pm.environment.set("userId", String(body.data.user.id));
}
```

Trong tab Post-response của request Refresh, dùng:

```javascript
const body = pm.response.json();
if (pm.response.code === 200 && body?.data?.tokens?.accessToken) {
  pm.environment.set("accessToken", body.data.tokens.accessToken);
}
```

## 3. Quy ước response và kiểm tra lỗi

Response thành công thông thường:

```json
{
  "success": true,
  "message": "...",
  "data": {}
}
```

Response danh sách phân trang có thêm `pagination`:

```json
{
  "success": true,
  "message": "...",
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 0,
    "totalPages": 0
  }
}
```

Response lỗi chuẩn:

```json
{
  "success": false,
  "code": "VALIDATION_ERROR",
  "message": "...",
  "details": [],
  "requestId": "..."
}
```

Các status thường gặp:

| HTTP      | Ý nghĩa / tình huống nên kiểm tra                                                    |
| --------- | ------------------------------------------------------------------------------------------ |
| 200 / 201 | Thành công; tạo user hoặc gán role thường trả 201.                                 |
| 400       | JSON sai hoặc dữ liệu không qua validation (`VALIDATION_ERROR`, `MALFORMED_JSON`). |
| 401       | Chưa đăng nhập, access token không hợp lệ/hết hạn, thông tin đăng nhập sai.   |
| 403       | Không đủ permission hoặc tài khoản bị khóa/không hoạt động.                    |
| 404       | Endpoint hoặc resource không tồn tại.                                                  |
| 409       | Xung đột trạng thái, dữ liệu trùng, OTP resend quá sớm hoặc refresh replay.      |
| 413 / 415 | Payload quá lớn / content type không hỗ trợ.                                          |
| 422       | Vi phạm quy tắc nghiệp vụ, ví dụ sai mật khẩu hiện tại.                          |
| 429       | Vượt rate limit; kiểm tra thêm header `Retry-After`.                                 |
| 503       | Health check không kết nối được database.                                            |

Với lỗi validation, kiểm tra `details[].path` và `details[].message`. Các endpoint đi qua request logger cũng trả header `X-Request-Id`; dùng ID này để đối chiếu terminal log.

## 4. Chuẩn bị tài khoản kiểm thử

Database hiện chưa có user. Hãy tạo ít nhất hai tài khoản bằng luồng API đăng ký ở mục 5:

- `User A`: tài khoản thường để test Auth và Me.
- `User B`: tài khoản thường thứ hai để admin có thể khóa/mở khóa, xem chi tiết và gán/gỡ role.

Mỗi lần đăng ký cần số điện thoại và email chưa từng được dùng. Dùng thông tin thử nghiệm mà mày kiểm soát được. Vì SMS/Email provider đang là `console`, OTP không được gửi ra ngoài mà xuất hiện trong terminal backend.

### 4.1. Bootstrap tài khoản admin cho database development

Hiện database có role `admin` nhưng chưa có bất kỳ tài khoản nào được gán role admin. Không có endpoint public để tự cấp quyền admin. Sau khi đăng ký một tài khoản riêng dùng làm `Admin A`, lấy `userId` trong response đăng ký rồi chạy SQL **chỉ trên database development của dự án**:

```sql
-- Thay 123 bằng data.user.id của tài khoản Admin A.
SET @admin_user_id = 123;

-- Kiểm tra user và role trước khi cấp quyền.
SELECT id, phone, status
FROM users
WHERE id = @admin_user_id;

SELECT id, name, scopeType
FROM roles
WHERE name = 'admin' AND scopeType = 'platform';

-- Gán platform admin nếu user chưa có assignment active.
INSERT INTO user_roles
  (userId, roleId, scopeType, houseId, grantedBy, expiresAt, revokedAt)
SELECT
  @admin_user_id, r.id, 'platform', NULL, NULL, NULL, NULL
FROM roles r
WHERE r.name = 'admin'
  AND r.scopeType = 'platform'
  AND NOT EXISTS (
    SELECT 1
    FROM user_roles ur
    WHERE ur.userId = @admin_user_id
      AND ur.roleId = r.id
      AND ur.houseId IS NULL
      AND ur.revokedAt IS NULL
      AND (ur.expiresAt IS NULL OR ur.expiresAt > NOW())
  );

-- Xác nhận assignment đã được tạo.
SELECT ur.id, ur.userId, r.name AS roleName, ur.scopeType, ur.revokedAt
FROM user_roles ur
JOIN roles r ON r.id = ur.roleId
WHERE ur.userId = @admin_user_id;
```

Sau khi cấp quyền:

1. Restart backend hoặc chờ hết `RBAC_CACHE_TTL_SECONDS` (mặc định 30 giây).
2. Login lại bằng `Admin A` để nhận access token mới.
3. Dùng access token của admin cho các request trong mục 7.

Không thực hiện bootstrap kiểu này trên production. Không dùng chính tài khoản admin để test khóa user hoặc xóa tài khoản.

## 5. Kiểm thử Auth API

### 5.1. Yêu cầu OTP đăng ký

**POST** `{{baseUrl}}/api/auth/otp/request`

SMS:

```json
{
  "purpose": "register",
  "channel": "sms",
  "target": "0912345678"
}
```

Hoặc email:

```json
{
  "purpose": "register",
  "channel": "email",
  "target": "rms.test@example.com"
}
```

Kỳ vọng `200 OK`; `data` có `channel`, `targetMasked`, `expiresIn`, `resendAfter`. Mở terminal backend, tìm dòng `[sms:console]` hoặc `[email:console]` và lấy mã OTP 6 chữ số.

Kiểm tra âm:

- Số điện thoại sai định dạng → `400 VALIDATION_ERROR`.
- Gửi lại cùng target trước cooldown → `429` với code `OTP_RESEND_TOO_SOON`.
- Target đã đăng ký → lỗi xung đột phù hợp, ví dụ `PHONE_ALREADY_REGISTERED`.

Mặc định OTP hết hạn sau 300 giây và cooldown gửi lại là 60 giây. Đừng gửi request lặp liên tục vì endpoint có rate limit.

### 5.2. Đăng ký

**POST** `{{baseUrl}}/api/auth/register`

```json
{
  "fullName": "RMS Test User A",
  "phone": "0912345678",
  "email": "rms.test@example.com",
  "password": "TestPassword123!",
  "confirmPassword": "TestPassword123!",
  "otpCode": "123456",
  "otpChannel": "sms"
}
```

Thay `otpCode` bằng OTP vừa nhận trong terminal. `otpChannel` phải trùng với channel đã yêu cầu OTP; nếu dùng email thì `otpChannel` là `email` và OTP target phải là email. Kỳ vọng `201 Created`, `data.user` chứa thông tin public của user và `data.roles` có role mặc định `tenant`. Lưu `data.user.id` vào `userId`.

Kiểm tra âm: password/confirmPassword khác nhau, OTP sai/hết hạn, OTP channel-target không khớp, email hoặc phone đã tồn tại. Mong đợi validation/business error tương ứng, không tạo user mới.

### 5.3. Đăng nhập bằng phone hoặc email

**POST** `{{baseUrl}}/api/auth/login`

```json
{
  "identifier": "0912345678",
  "password": "TestPassword123!"
}
```

Có thể thay `identifier` bằng email. Kỳ vọng `200 OK`; response có `data.user`, `data.roles`, `data.tokens.accessToken`, `tokenType: "Bearer"`, `expiresIn`. Cookie refresh token được set trong response. Script ở mục 2.4 sẽ lưu access token và user ID tự động.

Kiểm tra âm:

- Sai password hoặc user không tồn tại → `401 AUTH_INVALID_CREDENTIALS` (không tiết lộ user có tồn tại hay không).
- Gửi body không phải JSON → `415 UNSUPPORTED_MEDIA_TYPE`.
- Thiếu/sai field → validation error.

### 5.4. Refresh access token

**POST** `{{baseUrl}}/api/auth/refresh`

Không cần body. Bật cookie jar và thêm header:

```http
X-Refresh-Attempt-Id: {{$guid}}
```

Gửi request sau khi login thành công. Kỳ vọng `200 OK`, `data.tokens.accessToken` mới và cookie refresh được rotate. Access token mới cần được cập nhật vào environment bằng script mục 2.4.

Kiểm tra âm:

- Không có cookie refresh → `401 REFRESH_TOKEN_INVALID`.
- Không gửi `X-Refresh-Attempt-Id` trong khi `REFRESH_REQUIRE_ATTEMPT_ID=true` → `REFRESH_ATTEMPT_ID_REQUIRED`.
- Gửi cookie refresh đã bị revoke/reuse → lỗi session/refresh phù hợp và server xóa cookie trong các trường hợp fatal.

Mỗi thao tác refresh mới dùng một attempt ID mới. Nếu retry do timeout mạng của cùng một thao tác, giữ nguyên attempt ID đó; không tự tạo ID mới cho cùng một lần retry.

### 5.5. Đăng xuất thiết bị hiện tại

**POST** `{{baseUrl}}/api/auth/logout`

Header `Authorization: Bearer {{accessToken}}`. Không cần body. Kỳ vọng `200 OK`, `data: null`, cookie refresh được xóa. Thử refresh lại bằng cookie cũ (nếu đã lưu bản test) để xác nhận session không còn hợp lệ.

### 5.6. Đăng xuất tất cả thiết bị

**POST** `{{baseUrl}}/api/auth/logout-all`

Header Bearer access token. Kỳ vọng `200 OK`, `data.revokedSessions` là số session đã thu hồi và cookie hiện tại bị xóa. Muốn test nhiều session, login cùng user từ cookie jar/Postman client thứ hai trước khi gọi endpoint này; sau đó kiểm tra các refresh cookie cũ đều không refresh được.

### 5.7. Yêu cầu OTP quên mật khẩu

**POST** `{{baseUrl}}/api/auth/password/forgot`

```json
{
  "identifier": "0912345678"
}
```

Có thể dùng email. Vì `TURNSTILE_ENABLED=false` trong development nên không cần gửi `turnstileToken`. Kỳ vọng luôn trả `200 OK` với thông điệp chung để không tiết lộ tài khoản có tồn tại hay không. Với user hợp lệ, OTP sẽ được in trong terminal bằng console provider.

### 5.8. Đặt lại mật khẩu

**POST** `{{baseUrl}}/api/auth/password/reset`

```json
{
  "identifier": "0912345678",
  "otpCode": "123456",
  "newPassword": "NewTestPassword123!",
  "confirmNewPassword": "NewTestPassword123!"
}
```

Kỳ vọng `200 OK`, `data: null`, refresh cookie bị xóa và các session cũ bị vô hiệu. Đăng nhập lại bằng mật khẩu mới; mật khẩu cũ phải thất bại.

Kiểm tra OTP sai, OTP hết hạn và hai password không khớp.

### 5.9. Đổi mật khẩu khi đã đăng nhập

**POST** `{{baseUrl}}/api/auth/password/change`

Header Bearer access token.

```json
{
  "currentPassword": "TestPassword123!",
  "newPassword": "ChangedPassword123!",
  "confirmNewPassword": "ChangedPassword123!"
}
```

Kỳ vọng `200 OK`. Kiểm tra đăng nhập bằng mật khẩu mới thành công, mật khẩu cũ thất bại; refresh token của session trước đó không còn sử dụng được. Kiểm tra sai `currentPassword` phải trả `422 PASSWORD_INCORRECT`.

## 6. Kiểm thử Me API

Các endpoint trong mục này (trừ khi ghi chú khác) cần header `Authorization: Bearer {{accessToken}}`.

### 6.1. Lấy hồ sơ hiện tại

**GET** `{{baseUrl}}/api/me`

Kỳ vọng `200 OK`; `data.user` chứa user hiện tại và `data.roles` chứa danh sách role assignment. Không được trả password hash hoặc refresh token. Không có Bearer token phải trả `401 UNAUTHENTICATED`.

### 6.2. Cập nhật hồ sơ

**PATCH** `{{baseUrl}}/api/me`

```json
{
  "fullName": "RMS Test User A Updated"
}
```

Kỳ vọng `200 OK`, `data.user.fullName` được cập nhật. Schema hiện yêu cầu `fullName`; body rỗng hoặc tên quá ngắn phải trả `400 VALIDATION_ERROR`. User bị khóa phải không cập nhật được và trả `403 ACCOUNT_NOT_ACTIVE`.

### 6.3. Upload avatar

**PUT** `{{baseUrl}}/api/me/avatar`

Trong Postman chọn **Body → form-data**:

| Key      | Type | Value                                                    |
| -------- | ---- | -------------------------------------------------------- |
| `file` | File | Chọn file `.jpg`, `.jpeg`, `.png` hoặc `.webp` |

Chỉ gửi một file và không gửi text field khác. Giới hạn input mặc định 5 MB; backend xử lý ảnh và giới hạn output tối đa 1.000.000 bytes.

Kỳ vọng `200 OK`, `data.user.avatar` có URL avatar. **Với `.env` hiện tại, Cloudinary chưa được cấu hình nên test upload thành công sẽ chưa qua**; cần bổ sung đủ ba biến Cloudinary ở mục 0.2. Khi chưa cấu hình, có thể test nhánh lỗi phụ thuộc dịch vụ.

Các ca âm:

- Không có file → `400 VALIDATION_ERROR`.
- File không phải JPEG/PNG/WebP → `UPLOAD_TYPE_NOT_ALLOWED`.
- File vượt giới hạn → lỗi upload quá lớn.
- Gửi thêm text field hoặc nhiều file → validation/upload limit error.

### 6.4. Xóa avatar

**DELETE** `{{baseUrl}}/api/me/avatar`

Kỳ vọng `200 OK`, `data.user.avatar` là `null`. Có thể gọi lại khi user đã không có avatar để kiểm tra tính idempotent. Nếu user đang có file Cloudinary thật, cần cấu hình Cloudinary để backend có thể xóa asset từ storage.

### 6.5. Lấy quyền hiện tại

**GET** `{{baseUrl}}/api/me/permissions`

Kỳ vọng `200 OK`, `data.permissions` là array effective permissions tính theo các role/scope đang active của user. Với tài khoản đăng ký mới, role mặc định là `tenant`.

### 6.6. Liệt kê session

**GET** `{{baseUrl}}/api/me/sessions`

Kỳ vọng `200 OK`, `data.sessions` là danh sách session còn hiệu lực; một phần tử tương ứng session hiện tại có `isCurrent: true`. Ghi lại `id` của session cần thu hồi vào biến `sessionId`.

### 6.7. Thu hồi một session

**DELETE** `{{baseUrl}}/api/me/sessions/{{sessionId}}`

Kỳ vọng `200 OK`, response có `data.revoked` và `data.wasCurrent`. Nếu thu hồi session khác, thử refresh cookie của session đó và xác nhận bị từ chối. Nếu thu hồi chính session hiện tại, refresh cookie hiện tại sẽ bị xóa.

Kiểm tra âm: ID không phải số nguyên dương → `400 VALIDATION_ERROR`; session không thuộc user hiện tại/không tồn tại → `404 SESSION_NOT_FOUND`.

### 6.8. Yêu cầu OTP đổi số điện thoại/email

**POST** `{{baseUrl}}/api/me/contact/change/request-otp`

Đổi số điện thoại:

```json
{
  "channel": "sms",
  "target": "0912999888",
  "currentPassword": "TestPassword123!"
}
```

Đổi email:

```json
{
  "channel": "email",
  "target": "rms.new.contact@example.com",
  "currentPassword": "TestPassword123!"
}
```

Kỳ vọng `200 OK`, có `targetMasked`, `expiresIn`, `resendAfter`. OTP xuất hiện trong terminal backend. Target mới phải khác contact hiện tại và chưa thuộc user khác. Sai current password → `422 PASSWORD_INCORRECT`; target trùng thông tin hiện tại → `422 CONTACT_UNCHANGED`.

### 6.9. Xác nhận đổi số điện thoại/email

**POST** `{{baseUrl}}/api/me/contact/change/confirm`

Đổi phone:

```json
{
  "channel": "sms",
  "target": "0912999888",
  "otpCode": "123456"
}
```

Đổi email:

```json
{
  "channel": "email",
  "target": "rms.new.contact@example.com",
  "otpCode": "123456"
}
```

Thay OTP mẫu bằng mã lấy từ terminal. Kỳ vọng `200 OK`, `data.user.phone` hoặc `data.user.email` phản ánh giá trị đã chuẩn hóa. OTP sai/hết hạn hoặc target/channel không khớp phải bị từ chối. Sau đó thử login với contact mới.

### 6.10. Xóa tài khoản

**DELETE** `{{baseUrl}}/api/me`

Header Bearer access token, Body → raw → JSON:

```json
{
  "currentPassword": "TestPassword123!"
}
```

Kỳ vọng `200 OK`, `data: null`, cookie refresh bị xóa. Backend thực hiện ẩn danh hóa và khóa tài khoản, không đơn thuần xóa một record thông thường.

**Chỉ chạy trên tài khoản thử nghiệm riêng và để cuối cùng. Không xóa user admin đang dùng để kiểm thử.** Sai mật khẩu phải trả `422 PASSWORD_INCORRECT`.

## 7. Kiểm thử Admin API

Các endpoint dưới đây cần Bearer token của tài khoản đã bootstrap platform admin ở mục 4.1. User đăng ký thông thường chỉ có role `tenant`, gọi các endpoint admin sẽ nhận `403 FORBIDDEN`.

### 7.1. Danh sách user và phân trang

**GET** `{{baseUrl}}/api/admin/users?page=1&limit=20`

Có thể thêm filter:

```http
GET {{baseUrl}}/api/admin/users?page=1&limit=10&search=RMS&status=active
```

Kỳ vọng `200 OK`, `data` là array user kèm role summaries; `pagination` có `page`, `limit`, `total`, `totalPages`. Kiểm tra `page=0`, `limit=101` phải trả `400 VALIDATION_ERROR`.

### 7.2. Chi tiết một user

**GET** `{{baseUrl}}/api/admin/users/{{targetUserId}}`

Kỳ vọng `200 OK`, `data.user` có thông tin user/roles và `data.sessions` là array session. User ID không tồn tại → `404 USER_NOT_FOUND`.

### 7.3. Khóa/mở khóa user

**PATCH** `{{baseUrl}}/api/admin/users/{{targetUserId}}/status`

Khóa:

```json
{
  "status": "locked"
}
```

Mở khóa:

```json
{
  "status": "active"
}
```

Kỳ vọng `200 OK`, `data.user.status` đổi đúng trạng thái. Khi user bị khóa, đăng nhập hoặc thao tác cần active account phải bị chặn. Admin không được khóa chính mình: trường hợp đó trả `422 CANNOT_MODIFY_SELF`. Chỉ dùng `User B` làm target; sau khi test nhớ mở khóa lại.

### 7.4. Danh sách role và permission

**GET** `{{baseUrl}}/api/admin/roles`

Kỳ vọng `200 OK`, `data.roles` là array role; mỗi role có `id`, `name`, `displayName`, `scopeType`, `isSystem`, `permissions`. Lấy `id` của role cần thử và lưu vào `roleId`. Các role seed hiện có gồm `admin`, `landlord_manager`, `tenant`, `house_manager`, `house_caretaker`, `house_accountant`.

### 7.5. Gán role cho user

**POST** `{{baseUrl}}/api/admin/users/{{targetUserId}}/roles`

Ví dụ gán role `landlord_manager` (lấy `roleId` từ response mục 7.4):

```json
{
  "roleId": {{roleId}}
}
```

Có thể truyền thêm `expiresAt` dạng ngày giờ ISO 8601 trong tương lai. Với role có `scopeType: "house"`, bắt buộc truyền `houseId`:

```json
{
  "roleId": {{roleId}},
  "houseId": 1,
  "expiresAt": "2027-12-31T23:59:59.000Z"
}
```

Kỳ vọng `201 Created`, `data.assignment` chứa assignment ID, roleName, scopeType và houseId. Lưu `data.assignment.id` vào `assignmentId` để test mục kế tiếp.

Kiểm tra âm:

- Role ID không tồn tại → `404 ROLE_NOT_FOUND`.
- User đã có assignment active cùng role/scope → `409 ROLE_ALREADY_ASSIGNED`.
- Role house-scoped nhưng không truyền houseId → `422 ROLE_HOUSE_REQUIRED`.
- Truyền houseId cho role không thuộc scope house → `422 ROLE_HOUSE_NOT_ALLOWED`.
- `expiresAt` nằm trong quá khứ → `400 VALIDATION_ERROR`.

Lưu ý: tài khoản đăng ký mới đã có role `tenant`, vì vậy không dùng `tenant` để test nhánh gán role thành công lần đầu cho cùng user. Dùng `landlord_manager` hoặc một role phù hợp khác. Muốn test gán role house-scoped thành công cần có house record hợp lệ trong database.

### 7.6. Gỡ role assignment

**DELETE** `{{baseUrl}}/api/admin/users/{{targetUserId}}/roles/{{assignmentId}}`

Kỳ vọng `200 OK`, `data.assignment.revokedAt` được thiết lập. Kiểm tra lại `GET /api/admin/users/{{targetUserId}}` hoặc `GET /api/me/permissions` bằng user target để xác nhận quyền tương ứng đã mất.

Kiểm tra âm: assignment không tồn tại/đã revoke → `404 ROLE_ASSIGNMENT_NOT_FOUND`; không được tự gỡ role của chính mình (`422 CANNOT_MODIFY_SELF`). Backend cũng bảo vệ admin cuối cùng bằng `LAST_ADMIN_PROTECTED`.

## 8. Kiểm thử middleware và tình huống chung

Các ca này không phải endpoint nghiệp vụ riêng nhưng nên chạy để kiểm tra middleware toàn cục:

| Ca kiểm thử          | Cách thực hiện                                                                          | Kỳ vọng                                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Request ID             | Gửi `X-Request-Id: postman-test-1234` tới `/api/health`                              | Response echo lại ID hợp lệ trong response header.                                                                   |
| Request ID sai         | Gửi `X-Request-Id: bad id`                                                              | Backend thay bằng ID hợp lệ khác.                                                                                   |
| Route không tồn tại | `GET {{baseUrl}}/api/not-a-real-route`                                                   | `404 ROUTE_NOT_FOUND`, response có `requestId`.                                                                    |
| Không có token       | Gọi `GET /api/me` không Authorization                                                  | `401 UNAUTHENTICATED`.                                                                                                |
| Token sai              | `Authorization: Bearer invalid-token`                                                    | `401` với lỗi xác thực token.                                                                                     |
| Không đủ quyền     | User thường gọi `GET /api/admin/users`                                                | `403 FORBIDDEN`.                                                                                                      |
| JSON sai cú pháp     | Raw body `{ invalid` với Content-Type JSON                                              | `400 MALFORMED_JSON`.                                                                                                 |
| Rate limit             | Gửi request lặp đến endpoint có rate limiter                                          | Khi vượt ngưỡng, `429 RATE_LIMITED` và có `Retry-After`. Không spam trên dữ liệu/tài khoản quan trọng. |
| CORS preflight         | `OPTIONS /api/auth/login`, header `Origin` và `Access-Control-Request-Method: POST` | Kiểm tra response CORS headers; đây là middleware, không phải endpoint nghiệp vụ.                               |

Login và refresh có origin guard: request có `Sec-Fetch-Site: cross-site` sẽ bị chặn. Postman thông thường không gửi header này. Với login, body phải là JSON.

## 9. Trình tự chạy đề xuất và checklist

Chạy theo thứ tự để giảm phụ thuộc giữa các bước:

- [ ] Bổ sung `OTP_HASH_PEPPER` và `JWT_ACCESS_SECRET` vào `.env`.
- [ ] Khởi động `npm run dev`, xác nhận MySQL connected.
- [ ] `GET /api/health` → 200 / database up.
- [ ] Tạo User A bằng OTP → register → login; lưu `accessToken`.
- [ ] Test refresh, logout; login lại để tiếp tục test.
- [ ] Test GET/PATCH profile, permissions, sessions.
- [ ] Test request/confirm contact-change OTP.
- [ ] Test forgot/reset password và change password.
- [ ] Nếu đã cấu hình Cloudinary: test PUT avatar, DELETE avatar; nếu chưa, đánh dấu upload success là **blocked by missing Cloudinary config**.
- [ ] Tạo User B để làm target cho Admin.
- [ ] Bootstrap Admin A bằng SQL trên database development; login lại bằng Admin A.
- [ ] Test list users, user detail, update status, list roles, assign role, revoke role.
- [ ] Mở khóa User B sau khi test status.
- [ ] Test logout-all trên tài khoản thử nghiệm.
- [ ] Cuối cùng mới test DELETE `/api/me` trên một disposable user riêng.
- [ ] Chạy lại `GET /api/health` và xác nhận server vẫn hoạt động.

## 10. Những gì chưa thể test bằng API hiện tại

Việc có model/bảng/service hoặc tài liệu thiết kế không đồng nghĩa endpoint đã được mount. `src/routes/index.ts` hiện chỉ mount Auth, Me, Admin và Health. Do đó tài liệu này không tạo request giả cho các nhóm API chưa tồn tại như:

- Quản lý nhà, phòng, dịch vụ và ảnh nhà.
- Rental request, hợp đồng, đặt cọc, bàn giao và trả phòng.
- Chỉ số điện/nước, hóa đơn và nhắc phí.
- Payments, refunds, payouts và webhook thanh toán.
- Maintenance, chat, reviews, reports và KYC.

Khi các route nhóm này được implement và mount vào router, cần bổ sung collection/manual test cases tương ứng dựa trên request schema và permission policy thực tế.

---

**Lưu ý bảo mật:** không đưa access token, refresh cookie, OTP, mật khẩu, API key hoặc nội dung `.env` vào ảnh chụp/log chia sẻ công khai. Các OTP trong console provider chỉ phù hợp kiểm thử development.
