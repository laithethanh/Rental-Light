# BÁO CÁO AUDIT HỆ THỐNG — RENTAL MANAGEMENT SYSTEM

Ngày audit: 19/12/2026  
Phạm vi: `Database/`, `Backend/src/`, `Frontend/apps/{admin,landlord,tenant}`, `Frontend/packages/`  
Phương pháp: rà soát tĩnh schema, model, route, controller, service, repository, job nền, RBAC/error code, seed và UI 3 app; đối chiếu các quy tắc trong `AGENTS.md`. Chưa bao gồm chạy test/runtime.

---

## 1. Tóm tắt điều hành

| Mức độ | Phát hiện chính |
|---|---|
| **Cao** | Chat chưa có tính năng (chỉ có DB/model/upload/permission); Reviews chưa có tạo/phản hồi/hiển thị, chỉ admin kiểm duyệt; Reports chưa có tạo, chỉ admin xử lý; thiếu hoàn toàn `payment_refunds`, `landlord_payouts`, `payout_refund_recoveries` cùng API/UI/job; commission cấu hình được nhưng không tính vào tiền |
| **Trung bình** | `paymentCycle` bị bỏ qua khi sinh hóa đơn; `noticeDays` không enforce khi trả phòng; push notification chưa gửi được; duyệt move-out không dẫn dắt bước chuyển contract để hoàn tất quyết toán; admin thiếu màn hình tài chính/vận hành; subscription VNPay không có màn kết quả; `AppSetting` chỉ quản lý được 4/15 trường, nhiều trường chết/không thể chỉnh |
| **Thấp** | 9 method API client không app nào dùng; 4 permission seed không được route/middleware nào dùng; 46 error code chưa tham chiếu; 44/49 notification template không được dùng; `POST /deposits/:id/refund-transfers` thiếu idempotency; một số file placeholder/dead code |

---

## 2. Chức năng chưa triển khai (mức Cao)

### 2.1 Chat nội bộ — chỉ có hạ tầng, không có tính năng
- Có bảng `conversations`, `messages` (`Database/schema/schema.sql`) và model `Backend/src/models/support.models.ts:262,288`.
- Có scope `conversation` trong `Backend/src/services/resourceScope.service.ts:184`.
- Có purpose upload `chat_attachment` trong `Backend/src/services/media/media.constants.ts:77` và `Backend/src/services/uploads/fileAccess.service.ts:44,138`, rule upload trong `Backend/src/services/uploads/uploadPurposeAccess.ts`.
- Permission `CHAT_USE = 'chat:use'` có trong `Backend/src/constants/rbac.ts` và seed cấp cho tenant/landlord.
- Thư mục `Backend/src/sockets/` rỗng — không có socket/realtime.
- **Thiếu hoàn toàn**: service/controller/route cho conversation/message; API client method; UI ở cả 3 app.
- Error codes `CONVERSATION_NOT_FOUND`, `MESSAGE_EMPTY`, `MESSAGE_TOO_LONG` chưa được dùng.
- **Hệ quả**: người dùng không thể nhắn tin dù DB, model, upload purpose và permission đã chuẩn bị.

### 2.2 Đánh giá (reviews) — chỉ admin xem/ẩn-hiện
- `Backend/src/services/review.service.ts` chỉ có `listReviews`, `moderateReview`.
- `Backend/src/routes/support.routes.ts:50-66` chỉ mount:
  - `GET /admin/reviews`
  - `PATCH /admin/reviews/:reviewId/status`
- `Frontend/packages/api-client/src/support.ts` chỉ có `listReviews`, `moderateReview`.
- Admin có menu `/reviews` (`Frontend/apps/admin/src/lib/navigation.ts:108`) và trang `Frontend/apps/admin/src/pages/reviews-page.tsx`.
- **Thiếu hoàn toàn**:
  - API/UI tenant tạo đánh giá;
  - API/UI landlord phản hồi đánh giá (`landlordReply`, `repliedAt` chưa từng được ghi);
  - Hiển thị review công khai trên tin đăng: `listing.service.ts` / `listing.repository.ts` không query model `Review` (các hit `review` chỉ là `reviewedBy/reviewedAt` của kiểm duyệt tin);
  - UI tenant xem đánh giá (tenant chỉ có `components/data/rating.tsx` là component hiển thị sao, không thấy sử dụng).
- Seed permission `review:create`, `review:reply` (`Database/seed/seed.sql:70-71`) không được route/middleware nào require.
- Error codes `REVIEW_ALREADY_EXISTS`, `REVIEW_NOT_ELIGIBLE`, `REVIEW_RATING_INVALID`, `REVIEW_EDIT_WINDOW_CLOSED`, `REVIEW_ALREADY_REPLIED` chưa dùng.
- **Hệ quả**: màn admin chỉ có dữ liệu seed; thực tế không có đánh giá nào được tạo.

### 2.3 Báo cáo vi phạm (reports) — chỉ admin xử lý
- `Backend/src/services/report.service.ts` chỉ có `getReport`, `listReports`, `updateReportStatus`; state machine `REPORT_TRANSITIONS` đúng spec (`open → reviewing → resolved/dismissed`).
- `Backend/src/routes/support.routes.ts:24-48` chỉ mount `/admin/reports*`.
- `Frontend/packages/api-client/src/support.ts` chỉ có `listReports`, `getReport`, `updateReportStatus`.
- Admin có menu `/reports` (`Frontend/apps/admin/src/lib/navigation.ts:102`), `reports-page.tsx`, `report-detail-page.tsx`, `components/reports/report-status-dialog.tsx`.
- **Thiếu hoàn toàn** API/UI tạo báo cáo từ tenant/landlord.
- Permission `report:create` seed nhưng không dùng; error codes `REPORT_ALREADY_SUBMITTED`, `REPORT_TARGET_INVALID` chưa dùng.
- **Hệ quả**: người dùng không thể gửi báo cáo; admin chỉ xử lý được dữ liệu seed.

### 2.4 Hoàn tiền thanh toán & chi trả chủ trọ (refund/payout) chưa có
- `Database/schema/schema.sql` có 62 bảng, **không có** `payment_refunds`, `landlord_payouts`, `payout_refund_recoveries` dù state machine/job trong `AGENTS.md` mô tả các bảng này.
- `payments.status` có enum `refunded` (`Database/schema/schema.sql:881`) nhưng chỉ được dùng để cho phép in biên nhận (`Backend/src/services/payment.service.ts:1710`); không có service/route/UI nào chuyển payment sang `refunded`.
- Không có API/UI hoàn tiền payment, tạo kỳ payout, xử lý payout, thu hồi payout.
- `Backend/src/server.ts:46-60` không có job `payout-generate`.
- Hoàn cọc thì đã có: bảng `deposit_refund_transfers` (`Database/schema/schema.sql:736`), `deposit.service.ts` (`createRefundTransfer`, `updateRefundTransfer`), UI landlord đầy đủ.
- **Hệ quả**: không thể hoàn tiền một giao dịch đã thành công và không thể chi trả/đối soát tiền cho chủ trọ.

### 2.5 Commission cấu hình được nhưng không áp dụng vào tiền
- `landlord_profiles.commissionPercent` và `app_settings.defaultCommissionPercent` chỉ được lưu/validate/serialize/ghi activity log (`Backend/src/services/adminLandlord.service.ts:712-742`, `Frontend/apps/admin/src/components/landlords/landlord-commission-form.tsx`).
- `app_settings.defaultCommissionPercent` chỉ xuất hiện trong model (`Backend/src/models/account.models.ts`), không được service nào đọc.
- Không nơi nào dùng commission để tính bill, payment, settlement, refund hay payout.
- **Hệ quả**: doanh thu hoa hồng nền tảng không được thu/đối soát.

---

## 3. Luồng nghiệp vụ bị lệch/đứt đoạn (mức Trung bình)

### 3.1 `paymentCycle` bị bỏ qua khi sinh hóa đơn
- Contract lưu/validate `paymentCycle` 1..12 tháng và UI hiển thị "x tháng" (`Frontend/apps/landlord/src/components/contracts/contract-form-fields.tsx`).
- Ngoài contract/service/validator/test, **không code nào đọc `paymentCycle`**.
- `Backend/src/services/bill.service.ts` luôn sinh hóa đơn `monthly`; `dueDateForPeriod` (khoảng dòng 72-84) chỉ dùng `paymentDueDay`.
- **Hệ quả**: hợp đồng 3/6 tháng vẫn sinh hóa đơn hàng tháng → sai kỳ thanh toán so với thỏa thuận.

### 3.2 `noticeDays` không enforce khi trả phòng
- `noticeDays` chỉ dùng cho nhắc hết hạn hợp đồng (`Backend/src/services/contract.service.ts:1875`) và cảnh báo trên card.
- `createMoveOutRequest` (`Backend/src/services/moveOut.service.ts`) chỉ kiểm tra ngày trả ≥ `startDate` và ≥ hôm nay; không kiểm tra báo trước `noticeDays`.
- **Hệ quả**: tenant có thể yêu cầu trả phòng sát ngày dù hợp đồng quy định báo trước.

### 3.3 Push notification chưa gửi được
- `Backend/src/jobs/notificationDelivery.worker.ts:49-52` bỏ qua channel `push` (`notification_push_skipped`, lý do `provider_unavailable`), chỉ gửi email/SMS.
- Nhiều luồng notify `['in_app','push']` (deposit, payment, move-out, settlement, contract, maintenance…).
- Chỉ tenant đăng ký device token: `Frontend/apps/tenant/src/components/providers/session-provider.tsx:122-125` gọi `registerDevice`; landlord/admin không có đăng ký device token dù backend đã có `POST /me/device-tokens`, `DELETE /me/device-tokens/:token`.
- In-app/email/SMS vẫn hoạt động.
- **Hệ quả**: kênh push chết toàn hệ thống.

### 3.4 Duyệt trả phòng → quyết toán dễ kẹt trạng thái
- `approveMoveOutRequest` chỉ đổi request sang `approved` và gửi thông báo, không cập nhật contract.
- `completeSettlement` yêu cầu contract ở `finished`/`terminated` (`Backend/src/services/settlement.service.ts:565-578`) và biên bản bàn giao `move_out` đã ký 2 phía.
- UI landlord có nút kết thúc/chấm dứt hợp đồng và tạo/ký bàn giao, nhưng duyệt trả phòng không hướng dẫn/không tự động chuyển contract → dễ lỗi `CONTRACT_INVALID_STATE` khi hoàn tất quyết toán.
- **Hệ quả**: luồng trả phòng → quyết toán cần thao tác thủ công đúng thứ tự, dễ sai sót vận hành.

### 3.5 Subscription VNPay return UX
- `Backend/src/services/subscriptionPayment.service.ts:49` đặt `returnUrl` về trang chủ landlord (`${landlordWebBaseUrl}/`); không có màn kết quả riêng.
- Listing payment dùng mặc định `/thanh-toan/ket-qua` của tenant (`Backend/src/config/env.ts` `VNPAY_RETURN_URL`), trang này gọi `listingApi.verifyVnpayReturn`.
- IPN controller phân nhánh theo tiền tố `SUB` (`listing.controller.ts:301-312`) nên trạng thái vẫn cập nhật qua IPN.
- `Frontend/apps/landlord/src/components/subscription/invoice-card.tsx` chỉ hiển thị trạng thái `pending`, không thấy polling/interval.
- **Hệ quả**: UX sau thanh toán subscription chưa rõ ràng; dễ tưởng thanh toán chưa xong.

### 3.6 Admin thiếu màn hình tài chính/vận hành
- `Backend/src/routes/admin.routes.ts` + `adminProperty.routes.ts` + phần admin của `listing.routes.ts`, `subscription.routes.ts`, `settings.routes.ts`, `support.routes.ts` chỉ có: users/roles, KYC landlord, commission, duyệt/từ chối/ẩn/hiện nhà & tin, reviews, reports, activity logs, settings, listings/packages/orders/boost prices, subscriptions/invoices.
- Không có màn/route admin cho: payments, contracts, deposits, maintenance, settlements, refunds, payouts.
- Trái với `AGENTS.md` giao admin xử lý `payment_refunds`, `landlord_payouts`, `payout_refund_recoveries`.
- **Hệ quả**: admin không giám sát/can thiệp được luồng tiền – hợp đồng – cọc – quyết toán.

### 3.7 Cấu hình hệ thống (`app_settings`) chỉ quản lý được 4/15 trường
- Model `AppSetting` có các trường: `appName`, `logoMediaId`, `supportPhone`, `supportEmail`, `currency`, `timeZone`, `defaultCommissionPercent`, `depositHoldHours`, `lateFeePercent`, `lateFeeGraceDays`, `vatPercent`, `subscriptionPricePerRoom`, `subscriptionGraceDays`, `subscriptionWarnDaysBefore`, `paymentProvider`.
- `Backend/src/services/settings.service.ts` chỉ serialize/update 4 trường: `vatPercent`, `subscriptionPricePerRoom`, `subscriptionGraceDays`, `subscriptionWarnDaysBefore`; UI `Frontend/apps/admin/src/pages/settings-page.tsx` cũng chỉ có 4 trường này.
- Không được service nào đọc từ DB (chỉ nằm trong model/seed): `defaultCommissionPercent`, `supportPhone`, `supportEmail`, `currency`, `paymentProvider`, `logoMediaId`, `appName`.
- Được đọc nội bộ nhưng **không thể chỉnh qua API/UI**: `depositHoldHours` (`deposit.service.ts`), `lateFeePercent`/`lateFeeGraceDays` (`billingJobs.service.ts`, `payment.service.ts`) — chỉ lấy giá trị seed sẵn.
- **Hệ quả**: nhiều trường cấu hình không dùng hoặc không thể thay đổi khi vận hành.

---

## 4. Mức thấp — code/API/DB không dùng, placeholder

### 4.1 API client method không app nào gọi (9 method)
- `Frontend/packages/api-client/src/account.ts`: `createMeApi.getMe`, `createMeApi.getPermissions` (FE tự gọi `/me`/quyền trực tiếp).
- `Frontend/packages/api-client/src/bills.ts`: `createLandlordBillsApi.upsertRoomReadings` (UI dùng `bulkUpsertReadings`).
- `Frontend/packages/api-client/src/landlordProperty.ts`: `unhideHouse`, `listHouseAmenities`, `updateRoomImage`, `replaceRoomServices`, `getService`.
- `Frontend/packages/api-client/src/listing.ts`: `createListingApi.search` (tenant marketplace gọi trực tiếp `/public/listings` trong `Frontend/apps/tenant/src/lib/listing-data.ts`).

### 4.2 Permission & error code
- 4 permission seed không được route/middleware nào require: `REVIEW_CREATE (review:create)`, `REVIEW_REPLY (review:reply)`, `REPORT_CREATE (report:create)`, `CHAT_USE (chat:use)` (`CHAT_USE` chỉ xuất hiện ở upload rule/access, không ở route).
- 46 error code chưa được tham chiếu trong `Backend/src` (ngoài `errorCodes.ts`):
  - Chung/hạ tầng: `METHOD_NOT_ALLOWED`, `RESOURCE_IN_USE`, `CONSTRAINT_VIOLATION`, `UNAVAILABLE`, `DEADLOCK_RETRY_EXHAUSTED`, `DEPENDENCY_TIMEOUT`
  - Auth/OTP/role/bank: `AUTH_ACCOUNT_PENDING_VERIFICATION`, `AUTH_TEMP_LOCKED`, `OTP_PURPOSE_NOT_SUPPORTED`, `PASSWORD_TOO_WEAK`, `ROLE_NAME_INVALID`, `ROLE_NAME_TAKEN`, `PERMISSION_CODE_TAKEN`, `BANK_ACCOUNT_OWNER_INVALID`, `REAUTH_REQUIRED`, `INTERNAL_KEY_VIOLATION`
  - House/room/settings: `HOUSE_LOCATION_INVALID`, `COORDINATE_OUT_OF_RANGE`, `ROOM_AREA_INVALID`, `AMENITY_NAME_TAKEN`, `AMENITY_IN_USE`, `SETTINGS_INVALID`, `SETTINGS_SINGLETON_VIOLATION`
  - Payment/bill/meter/refund: `PAYMENT_SIGNATURE_INVALID`, `PAYMENT_ORDER_NOT_FOUND`, `PAYMENT_AMOUNT_MISMATCH`, `DEVICE_TOKEN_INVALID`, `REFUND_TRANSFER_AMOUNT_INVALID`, `METER_READING_NOT_FOUND`, `METER_MONTH_INVALID`, `METER_READING_MISSING`, `BILL_NOT_PAYABLE`, `BILL_TOTAL_MISMATCH`, `BILL_OVERPAID`, `BILL_MONTH_INVALID`, `BILL_LINE_SIGN_INVALID`
  - Chat/review/report: `CONVERSATION_NOT_FOUND`, `MESSAGE_EMPTY`, `MESSAGE_TOO_LONG`, `REVIEW_ALREADY_EXISTS`, `REVIEW_NOT_ELIGIBLE`, `REVIEW_RATING_INVALID`, `REVIEW_EDIT_WINDOW_CLOSED`, `REVIEW_ALREADY_REPLIED`, `REPORT_ALREADY_SUBMITTED`, `REPORT_TARGET_INVALID`
- Lưu ý: các mã như `ADMIN`, `LANDLORD`, `TENANT` là role code, không phải permission.

### 4.3 Notification templates chết một phần lớn
- `Backend/src/services/notification.templates.ts` định nghĩa `NotificationPayloadMap` với 49 event key (rental_request, deposit, payment, bill, contract, maintenance, move_out, settlement, subscription, listing, account).
- Chỉ 5 key `rental_request.created/confirmed/rejected/canceled/expired` được phát qua `notifyEvent`/`notifyHouseAudience`.
- 44 key còn lại **không được phát qua template**; các service (deposit, payment, bill, contract, maintenance, moveOut, settlement, subscription, listing…) gọi trực tiếp `notify(...)`/`notifyHouseMembers(...)` với title/message hardcode. Các template này là dead code, dễ lệch nội dung/thông báo và kênh gửi so với thực tế.

### 4.4 Thiếu idempotency ở tạo lệnh hoàn cọc
- Quy tắc `AGENTS.md`: `POST` tạo giao dịch tiền (payment, refund, payout) bắt buộc `Idempotency-Key` + unique key.
- Đã có kiểm tra header ở `payment.controller.ts` (`createPayment`, `createCashPayment`, `createBillCashPayment`), `listing.controller.ts` (`createListingOrder`), `subscription.controller.ts` (`payInvoice`).
- `POST /deposits/:depositId/refund-transfers` (`deposit.routes.ts`, `deposit.controller.ts`, `deposit.service.ts:840`) **không** đọc/validate `Idempotency-Key`; schema `deposit_refund_transfers` không có cột idempotencyKey, chỉ có unique `(transferMethod, transferCode)` (`Database/schema/schema.sql:753`) với `transferCode` nullable → gửi trùng có thể tạo nhiều lệnh hoàn nếu không nhập mã chuyển khoản.
- **Hệ quả**: trái quy ước chống gửi trùng cho giao dịch tiền.

### 4.5 Khác
- Chỉ bảng `rate_limit_counters` không có model Sequelize (dùng raw/rate limit); 61 bảng còn lại đều có model.
- `Frontend/apps/admin/src/components/module-placeholder.tsx` tồn tại nhưng không được dùng.
- `Frontend/apps/landlord/src/pages/console-placeholder-page.tsx` có UI "Tạo nhà (giai đoạn sau)".
- `Frontend/apps/tenant/src/components/data/rating.tsx` là component hiển thị sao nhưng không thấy được sử dụng.

---

## 5. Các luồng đã kiểm tra và hoạt động đầy đủ

- **Contract**: tạo/sửa/gửi ký/tải bản ký/kích hoạt/hủy/kết thúc/chấm dứt/thanh lý/gia hạn; thêm/sửa/cho rời occupant; thay đổi giá thuê; bàn giao; chuyển trạng thái an toàn; UI landlord đầy đủ (nút gia hạn ở `Frontend/apps/landlord/src/components/contracts/contract-actions.tsx:109-112`), tenant xem + ký bàn giao + yêu cầu trả phòng.
- **Deposit**: tạo cọc phòng/nhà, thanh toán cọc, xác nhận/từ chối/hủy, tịch thu, tạo/cập nhật lệnh hoàn cọc, job hết hạn, liên kết cọc khi tạo/kích hoạt hợp đồng, hoàn cọc trong quyết toán; UI 2 phía đầy đủ.
- **Bills & Payments**: chốt chỉ số, sinh bill tháng, bill phát sinh, phát hành/sửa/hủy, nhắc nợ, job quá hạn, thanh toán tiền mặt/chuyển khoản có minh chứng, xác nhận/từ chối/hủy, công nợ, biên nhận; UI tenant/landlord đầy đủ.
- **Settlement**: tạo/sửa/xác nhận/hoàn tất, cấn trừ cọc vào bill, tạo payment `deposit_offset`, tạo bill nợ phát sinh, yêu cầu hoàn cọc thành công đủ, chuyển contract sang `liquidated`, giải phóng phòng, hoàn tất/hủy move-out, thông báo; UI landlord workspace + tenant settlement card (tenant chỉ đọc).
- **Maintenance**: tạo, hủy, bình luận, ảnh, assign, đổi trạng thái đúng state machine (`open → assigned → processing → fixed`, `open/assigned → rejected/canceled`), charge tạo bill phát sinh cho tenant; UI 2 phía.
- **Rental requests**: tạo/xác nhận/từ chối/hủy/viewed/no_show/completed/accept-occupant/expiry job, template thông báo hoạt động.
- **Listing/Subscription**: KYC gate cho tin gắn nhà (bỏ qua có chủ đích cho tin cá nhân `houseId=null`), gói/đơn/boost, VNPay IPN/return, giá subscription/hóa đơn/thanh toán/jobs, admin duyệt tin/giá/gói/đơn/subscription, tenant marketplace/quản lý tin.
- **Activity logs**: đã phủ hành động bắt buộc: đổi role, khóa/mở tài khoản, duyệt/từ chối KYC, duyệt/từ chối tin, xác nhận/từ chối payment, hoàn cọc/refund transfer, settlement, sửa/hủy bill, đổi ngân hàng, hoa hồng, cấu hình.
- **Background jobs** (`Backend/src/server.ts:46-60`): media cleanup/orphan files, view count, rental request expiry, deposit expiry, contract expiry, payment reminder, billing (mark-overdue 00:10, bill reminders 08:00, generate monthly bills), maintenance reminder, listing jobs, platform jobs (reconcile payments, retry webhooks, listing reminders, auth cleanup), subscription jobs, notification delivery worker.
- **Notifications**: mark-read/mark-all-read hoạt động ở landlord (`notifications-menu.tsx:28-34`, `notifications-page.tsx:83-114`); in-app/email/SMS OK (chỉ push lỗi).
- **Role/account/KYC/admin users**: các màn và API tương ứng đầy đủ.

---

## 6. Đề xuất ưu tiên

1. Bổ sung chat (service/route/UI/socket nếu cần) hoặc loại khỏi phạm vi và dọn permission/upload purpose/error code.
2. Bổ sung review create/reply + hiển thị public; report create cho tenant/landlord.
3. Thiết kế & triển khai payment refund + payout/recovery theo `AGENTS.md`; áp dụng `commissionPercent` vào payout/đối soát.
4. Thống nhất `AppSetting`: bổ sung API/UI cho các trường vận hành cần chỉnh (`lateFeePercent`, `lateFeeGraceDays`, `depositHoldHours`, thông tin hỗ trợ) và loại bỏ/khai thác các trường chết; quyết định nguồn cấu hình cho `paymentProvider`.
5. Sửa billing theo `paymentCycle` (hoặc bỏ trường nếu chỉ thu hàng tháng) và enforce `noticeDays` khi tạo yêu cầu trả phòng.
6. Triển khai push provider hoặc gỡ `push` khỏi notify; bổ sung đăng ký device token cho landlord/admin nếu làm push.
7. Bổ sung bước hướng dẫn/ràng buộc sau khi duyệt trả phòng và màn kết quả thanh toán subscription.
8. Thống nhất notification templates (dùng template cho tất cả event hoặc xóa phần chết).
9. Bổ sung `Idempotency-Key` cho `POST /deposits/:depositId/refund-transfers`.
10. Dọn 9 method api-client không dùng, placeholder pages, error code/permission không dùng.
