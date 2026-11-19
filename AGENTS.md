# Project Rules & Context

## 0. Lưu ý chung

- Không được đọc và chỉnh sửa bất kỳ thứ gì có trong thư mục `API Documentation`.
- Nếu muốn thay đổi hoặc chỉnh sửa database thì chỉnh sửa trực tiếp vào file luôn, không cần
tạo file migrate/seed vì hiện tại database đang ở chế độ dev và chưa có dữ liệu người dùng thật nên việc
chỉnh sửa trực tiếp sẽ không ảnh hưởng gì.

## 1. Quy ước API

| Hạng mục | Quy ước |
|---|---|
| Tiền | DB dùng `DECIMAL(15,2)`; JSON trả **chuỗi** `"1500000.00"`. Dùng thư viện decimal, **không** dùng float/Number để cộng tiền (vi phạm sẽ trượt `chk_bill_total`). |
| Idempotency | `POST` tạo giao dịch tiền (payment, refund, payout) bắt buộc header `Idempotency-Key`, lưu vào `payments.idempotencyKey` (UNIQUE). Gửi lại cùng khóa trả lại kết quả cũ. |

## 2. Chuỗi xử lý một yêu cầu
 
```
requestId → ghi log → giới hạn tần suất → xác thực JWT → nạp quyền (cache)
→ requirePermission(mãQuyền, cách xác định phạm vi) → kiểm tra quyền sở hữu
→ validate dữ liệu → service (giao dịch DB) → ghi nhật ký/ thông báo → trả lời
→ error handler chuẩn
```
 
Lớp mã: `route → controller → service (nghiệp vụ + transaction) → repository (SQL)`. Mọi quy tắc nghiệp vụ nằm ở service, không nằm ở controller hay frontend.

## 3. Kiểm tra quyền
 
Mỗi role có `scopeType`. Một người có thể giữ nhiều role cùng lúc (ví dụ vừa là chủ trọ vừa là người thuê).
 
| scopeType | Ý nghĩa | Kiểm tra thêm |
|---|---|---|
| `platform` | Toàn hệ thống (admin) | Không |
| `self` | Dữ liệu của chính mình | Chủ trọ: tài nguyên thuộc nhà mình sở hữu (`houses.landlordId`). Người thuê: là chủ thể của tài nguyên (`contracts.tenantId`, `payments.payerId`, `deposits.userId`...) |
| `house` | Gắn với 1 nhà (`user_roles.houseId`) | Nhà của tài nguyên phải trùng `houseId` của role |
 
Câu truy vấn nền (dùng khi nạp quyền, kết quả cache theo `userId`, xóa cache khi `user_roles` đổi):
 
```sql
SELECT 1 FROM user_roles ur
JOIN role_permissions rp ON rp.roleId = ur.roleId
JOIN permissions p ON p.id = rp.permissionId AND p.isActive = TRUE
WHERE ur.userId = ? AND p.code = ?
  AND ur.revokedAt IS NULL AND (ur.expiresAt IS NULL OR ur.expiresAt > NOW())
  AND (ur.scopeType <> 'house' OR ur.houseId = ?)
LIMIT 1;
```
 
Quy tắc: **cho phép nếu có ít nhất một role đủ quyền và đúng phạm vi**; với phạm vi `self` phải qua thêm bước kiểm tra quyền sở hữu. Không tin `houseId` do client gửi: luôn suy ra từ tài nguyên.
 
### Suy ra nhà và chủ sở hữu từ tài nguyên
 
| Tài nguyên | Cách suy ra nhà |
|---|---|
| `houses` | chính nó; chủ là `landlordId` |
| `rooms`, `services`, `conversations`, `reviews` | cột `houseId` |
| `contracts`, `deposits`, `rental_requests`, `maintenance_requests`, `electric_water_usage` | qua `roomId` → `rooms.houseId` |
| `bills` | `contractId` → `contracts.roomId` → `rooms.houseId` |
| `payments` | qua cọc (`depositId`) hoặc qua hóa đơn trong `payment_allocations` |
| `contract_settlements`, `handover_records`, `move_out_requests` | `contractId` → … → `houseId` |
 
Viết một hàm `getHouseIdOf(loại, id)` dùng chung, có cache trong phạm vi một request.

## 4. Giao dịch và xử lý đồng thời
 
1. **Chuyển trạng thái an toàn:** `UPDATE ... SET status='mới' WHERE id=? AND status='cũ'` rồi kiểm tra `affectedRows = 1`; bằng 0 nghĩa là ai đó đã đổi trước → 409.
2. **Thứ tự khóa cố định** để tránh deadlock: `rooms` → `deposits` → `contracts` → `bills` (theo `id` tăng dần) → `payments`. Luôn `SELECT ... FOR UPDATE` đúng thứ tự này, giao dịch ngắn, thử lại khi deadlock (tối đa 3 lần).
3. **Không gọi dịch vụ bên ngoài trong transaction** (cổng thanh toán, SMS, email, upload).
4. **Gửi thông báo sau khi commit.** Ghi bản ghi `notifications` trong cùng transaction; kênh push/email/SMS do worker gửi sau, đọc từ hàng đợi.
5. **Dùng khóa unique làm hàng rào cuối cùng** và bắt lỗi trùng (mã 1062) thành 409: `uq_deposit_one_active`, `uq_contract_one_open_per_room`, `uq_bill_period`, `uq_payment_idempotency`, `uq_webhook_event`...
6. **Job nền phải chạy lại được** mà không tạo trùng (dựa vào các khóa unique ở trên).
## 5. Máy trạng thái
 
Đây là bảng chuyển trạng thái hợp lệ. Mọi chuyển trạng thái khác đều bị từ chối (409).
 
| Thực thể | Chuyển trạng thái | Ai thực hiện |
|---|---|---|
| `landlord_profiles.kycStatus` | `pending` → `approved` / `rejected`; `approved` ↔ `suspended`; `rejected` → `pending` (nộp lại) | admin |
| `houses.listingStatus` | `draft` → `pending_review` (chủ gửi); `pending_review` → `published` / `rejected` (admin); `rejected` → `pending_review`; `published` ↔ `hidden` | chủ/nhân viên, admin |
| `rental_requests.status` | `pending` → `confirmed` / `rejected` / `canceled`; `confirmed` → `viewed` / `no_show` / `canceled`; `viewed` → `completed` / `canceled` | người thuê, chủ/nhân viên |
| `deposits.status` | `pending` → `held` (có thanh toán thành công) / `expired` (job) / `canceled`; `held` → `converted` (hợp đồng có hiệu lực) / `refunded` / `forfeited`; `converted` → `refunded` / `forfeited` (khi quyết toán) | hệ thống, chủ/nhân viên |
| `contracts.status` | `draft` → `pending_signature` → `active` → `finished` → `liquidated`; `draft`/`pending_signature` → `terminated`; `active` → `terminated` → `liquidated` (xem D12) | chủ/nhân viên |
| `bills.status` | `draft` → `unpaid` → `partial` → `paid`; `unpaid`/`partial` → `overdue` (job); `overdue` → `partial`/`paid`; `draft`/`unpaid` → `canceled` | chủ/nhân viên, job |
| `payments.status` | `pending` → `awaiting_confirmation` (người trả báo đã chuyển) → `success` / `failed` / `canceled`; thu qua cổng: `pending` → `success` / `failed`; `success` → `refunded` | người trả, chủ/nhân viên, webhook |
| `maintenance_requests.status` | `open` → `assigned` → `processing` → `fixed`; `open`/`assigned` → `rejected` / `canceled` | người thuê, chủ/nhân viên |
| `move_out_requests.status` | `pending` → `approved` → `completed`; `pending` → `rejected` / `canceled` | người thuê, chủ/nhân viên |
| `contract_settlements.status` | `draft` → `confirmed` → `completed` | chủ/nhân viên |
| `deposit_refund_transfers.status` | `pending` → `success` / `failed` / `canceled` | chủ/nhân viên |
| `payment_refunds.status` | `pending` → `processing` → `success` / `failed`; `pending` → `canceled` | admin, hệ thống |
| `landlord_payouts.status` | `pending` → `processing` → `paid` / `failed`; `pending` → `canceled`; `failed` → `pending` | admin |
| `payout_refund_recoveries.status` | `pending` → `recovered` / `failed` / `canceled` | admin, hệ thống |
| `reports.status` | `open` → `reviewing` → `resolved` / `dismissed` | admin |
 
## 6. Job nền
 
| Job | Tần suất | Việc | Chạy lại an toàn nhờ |
|---|---|---|---|
| `expire-deposits` | 5 phút | `deposits` `pending` quá `expiredAt` → `expired`; trả `rooms.status` về `available` nếu không còn gì giữ phòng | `UPDATE ... WHERE status='pending' AND expiredAt < NOW()` |
| `mark-overdue-bills` | Hàng ngày 00:10 (giờ VN) | `unpaid`/`partial` quá `dueDate` + `lateFeeGraceDays` → `overdue`, cộng `lateFee` một lần | điều kiện `lateFee = 0` |
| `bill-reminders` | Hàng ngày 08:00 | Nhắc trước hạn 3 ngày, đúng hạn, quá hạn | khử trùng theo (loại, `relatedId`, ngày) |
| `generate-monthly-bills` | Đầu tháng hoặc bấm tay | Tạo nháp hóa đơn tháng | `uq_bill_period` |
| `contract-expiry` | Hàng ngày | Nhắc hợp đồng sắp hết (`endDate − noticeDays`); chuyển `finished` khi hết hạn | điều kiện trạng thái |
| `cleanup-auth` | Mỗi giờ | Xóa OTP hết hạn; dọn `sessions`/`refresh_tokens` hết hạn (giữ một thời gian cho điều tra) | điều kiện thời gian |
| `orphan-files` | Hàng ngày | Xóa file đã upload nhưng không gắn vào bản ghi nào quá 24 giờ | điều kiện thời gian |
| `reconcile-payments` (P15) | 10 phút | Giao dịch cổng còn `pending` quá ngưỡng → hỏi lại cổng | khóa giao dịch + `gatewayTxnId` |
| `retry-webhooks` (P15) | 5 phút | Xử lý lại `payment_webhook_events` `received`/`failed` | `uq_webhook_event`, trạng thái |
| `payout-generate` (P15) | Hàng tuần hoặc bấm tay | Gom giao dịch đủ điều kiện thành kỳ chi trả | `uq_payout_payment` |
 
Dùng một hàng đợi có thử lại (BullMQ/SQS/...) và khóa phân tán (hoặc `SELECT ... FOR UPDATE SKIP LOCKED`) để hai tiến trình không chạy trùng.
 
## 7. Nhật ký hoạt động (`activity_logs`)
 
Ghi (người thực hiện, hành động, thực thể, dữ liệu cũ/mới, IP, user agent) khi: đổi role; khóa/mở khóa tài khoản; duyệt/từ chối KYC; duyệt/từ chối tin; xác nhận/từ chối thanh toán; hoàn tiền; tạo và chốt quyết toán; sửa hoặc hủy hóa đơn đã phát hành; đổi tài khoản ngân hàng nhận tiền; đổi hoa hồng; đổi cấu hình hệ thống. **Không ghi** mật khẩu, token, số CCCD, nội dung tin nhắn.
 
## 8. Bảo mật nền
 
- Mật khẩu băm bằng argon2; OTP lưu dạng băm (`codeHash`), tối đa số lần thử (`attempts`).
- Tham số hóa mọi truy vấn; ORM không được tự đồng bộ cấu trúc bảng (`sync` bị cấm).
- Số tiền luôn tính ở server; không bao giờ tin số tiền client gửi lên.
- Cột sinh tự động (`openKey`, `activeKey`, `houseKey`, `roomKey`, `ownerKey`, `defaultKey`, `repKey`) chỉ đọc: khai báo "không ghi" trong lớp ORM.
- Ảnh CCCD, ảnh chứng từ thanh toán, PDF hợp đồng, biên bản bàn giao là **file private**, truy cập qua URL ký có hạn.
- Ghi log có cấu trúc, che dữ liệu cá nhân.