# Giai đoạn 02 — Hồ sơ chủ trọ, xác minh KYC, ngân hàng & bảo mật tài khoản

## 1. Mục tiêu

- Cho chủ trọ hoàn tất hồ sơ và xác minh danh tính ngay trong app, với trạng thái KYC rõ ràng (pending/approved/rejected/suspended) và lý do từ chối khi có.
- Quản lý tài khoản ngân hàng nhận tiền: danh sách thẻ, ảnh QR, tài khoản mặc định, thêm/sửa/ngưng dùng có xác thực OTP.
- Quản lý bảo mật: thông tin liên hệ, xác minh/đổi SĐT-email qua OTP, danh sách phiên đăng nhập và thu hồi phiên, xóa tài khoản.
- Tận dụng triệt để API hiện có: `GET /landlord/profile`, `POST /landlord/applications`, `PATCH /landlord/profile`, `GET/PUT /me/identity`, `/me/bank-accounts*`, `/me`, `/me/sessions*`, `/me/contact/*`, `/me/permissions`.

## 2. Phạm vi & route

- `/profile` — Hồ sơ chủ trọ & KYC.
- `/bank-accounts` — Tài khoản ngân hàng nhận tiền.
- `/settings` — Cài đặt tài khoản & bảo mật.
- Không đưa chat/đánh giá vào phạm vi vì backend chưa có route tương ứng dù seed có mã quyền `chat:use`, `review:reply`.

## 3. API, quyền, ràng buộc

### 3.1 Hồ sơ & KYC
- `GET /landlord/profile` → `{ profile }` gồm `userId`, `displayName`, `taxCode`, `kycStatus`, `rejectReason`, `reviewedBy`, `reviewedAt`, `commissionPercent`, timestamps.
- `POST /landlord/applications` — gửi hồ sơ chủ trọ (dùng khi chưa nộp/nộp lại sau rejected); cần kiểm tra validator cụ thể ở `Backend/src/validators/landlord.validator.ts` khi triển khai.
- `PATCH /landlord/profile` — cập nhật `displayName` (2–255), `taxCode` (10 hoặc 13 chữ số, nullable).
- `GET /me/identity`, `PUT /me/identity` — CCCD: `idCardNumber` 9 hoặc 12 chữ số, `issuedDate`, `issuedPlace`, `dateOfBirth`, `gender`, `hometown`, `permanentAddress`, ảnh mặt trước/sau (`idCardFrontMediaId`, `idCardBackMediaId`). Upload ảnh với purpose `kyc`.
- Quyền: `accounts:view` cho đọc, `accounts:update` cho ghi; phạm vi `self`.
- Trạng thái KYC: `pending` → `approved` / `rejected`; `approved` ↔ `suspended`; `rejected` → `pending` khi nộp lại.
- Tài khoản bị `suspended`: vẫn xem được hồ sơ, hiển thị banner đỏ nêu lý do và hướng liên hệ hỗ trợ; ẩn/khóa nút nộp lại nếu backend không cho.

### 3.2 Ngân hàng
- `GET /me/bank-accounts` — danh sách tài khoản: `id`, `bankName`, `bankBin`, `accountNumber` (đã che một phần nếu backend trả vậy), `accountHolder`, `qrCodeMediaId`, `isDefault`, `isActive`.
- `POST /me/bank-accounts/change-otp` — yêu cầu OTP cho thay đổi tài khoản ngân hàng.
- `POST /me/bank-accounts` — tạo mới: bắt buộc `otpCode`, `bankName`, `accountNumber` (6–19 chữ số), `accountHolder`; tùy chọn `bankBin`, `qrCodeMediaId`, `isDefault`.
- `PATCH /me/bank-accounts/:accountId` — cập nhật, có OTP khi validator yêu cầu.
- `PUT /me/bank-accounts/:accountId/default` — đặt mặc định, cần body reauth (`bankAccountReauthSchema`: OTP hoặc mật khẩu — đọc validator khi triển khai).
- `DELETE /me/bank-accounts/:accountId` — ngưng dùng, body reauth.
- Upload QR với purpose `bank_qr`; ảnh face CCCD purpose `kyc`; các ảnh nhạy cảm chỉ hiển thị qua signed URL/endpoint bảo mật, không lộ trong log.

### 3.3 Tài khoản & bảo mật
- `GET /me` (đã có trong session), `PATCH /me` — cập nhật thông tin cơ bản (`fullName`, ... theo `me.validator.ts`), ảnh đại diện qua `PUT /me/avatar` purpose `avatar`.
- `GET /me/sessions` — danh sách phiên (thiết bị, IP, thời gian, hiện tại hay không); `DELETE /me/sessions/:sessionId` — thu hồi phiên khác.
- Đổi/xác minh liên hệ: `POST /me/contact/change/request-otp` → `POST /me/contact/change/confirm`; `POST /me/contact/verify/request-otp` → `POST /me/contact/verify/confirm`. Tận dụng `useCountdown` có sẵn cho OTP.
- Xóa tài khoản: `DELETE /me` với xác nhận mạnh (`deleteMeSchema`), modal nhập lại mật khẩu/OTP theo validator, giải thích hệ quả; sau thành công gọi logout và điều hướng về `/login`.
- Đổi mật khẩu: dùng các endpoint auth hiện có (`/auth/*`) theo cách trang auth đang gọi; đặt trong tab Bảo mật.

## 4. Bổ sung types & api-client

- `@repo/types`: `LandlordProfile`, `LandlordKycStatus`, `IdentityInfo`, `BankAccount`, `BankAccountList`, `SessionInfo`, `ContactChangePayload`, `ContactOtpPayload`.
- `@repo/api-client`: module mới `landlord.ts` (profile/KYC/bank/identity) và mở rộng `account.ts` cho sessions/contact/delete; hàm `uploadWithPurpose` dùng chung trong `upload.ts` nếu chưa có.
- Lưu ý: không tin dữ liệu client cho số tiền; ở giai đoạn này chỉ form hồ sơ/ngân hàng.

## 5. Thiết kế màn hình

### 5.1 `/profile` — Hồ sơ & KYC
- Phía trên: **KYC status card** (stepper 2 bước: Hồ sơ chủ trọ → Xác minh danh tính; badge trạng thái; văn bản giải thích; nếu `rejected` hiển thị callout lý do + CTA “Nộp lại hồ sơ”; nếu `suspended` callout đỏ + thông tin hỗ trợ).
- Cột chính:
  - Card “Thông tin chủ trọ”: `displayName`, `taxCode`, nút Lưu (chỉ bật khi dirty); hiển thị `commissionPercent` dạng thông tin tham khảo nếu có.
  - Card “Xác minh danh tính (CCCD)”: thông tin cá nhân + 2 ô ảnh mặt trước/sau kiểu thẻ CCCD, upload/xem/đổi ảnh; form theo nhóm (số CCCD, ngày cấp, nơi cấp, ngày sinh, giới tính, quê quán, địa chỉ thường trú); validation rõ ràng từng trường.
- Cột phụ (desktop): checklist hoàn thiện hồ sơ (đủ thông tin chủ trọ, CCCD, ảnh 2 mặt), giải thích vì sao cần KYC (mở khóa tạo nhà/đăng tin/gói quản lý), ghi chú bảo mật ảnh CCCD.
- Mobile: một cột; form chia section có tiêu đề; nút lưu sticky cuối trang khi cần.
- Chỉ hiển thị nút lưu khi người dùng có quyền `accounts:update`; nếu KYC `approved` hoặc `suspended` thì hồ sơ CCCD chỉ xem (read-only) trừ khi backend cho phép gửi lại.

### 5.2 `/bank-accounts` — Tài khoản ngân hàng
- Header + CTA “Thêm tài khoản”.
- Danh sách thẻ ngân hàng (grid 1 cột mobile, 2 cột desktop): tên ngân hàng, chủ tài khoản, số tài khoản, badge “Mặc định”, trạng thái hoạt động/ngưng dùng, preview ảnh QR nếu có; action menu: Đặt mặc định, Sửa, Ngưng dùng (ẩn theo trạng thái/quyền).
- Modal thêm/sửa: chọn ngân hàng (combobox cho phép nhập tên + BIN nếu có catalog chưa có từ backend), số tài khoản, chủ tài khoản, QR upload (`bank_qr`), toggle mặc định.
- Luồng OTP: trước khi mở form ghi (hoặc trước khi lưu nếu thiết kế gọn), hiển thị bước “Yêu cầu mã OTP” → gửi `change-otp` → nhập OTP (6 số) có đếm ngược + gửi lại → kèm `otpCode` trong payload tạo/sửa/đặt mặc định/ngưng dùng. Nếu API trả rõ thời hạn OTP thì hiển thị.
- Modal xác nhận ngưng dùng: giải thích tác động (không dùng nhận tiền/QR nữa), yêu cầu reauth; nếu là tài khoản mặc định thì cảnh báo cần chọn tài khoản khác.
- Trạng thái rỗng: minh họa nhẹ + CTA thêm tài khoản + giải thích dùng để tạo QR nhận tiền cho khách.

### 5.3 `/settings` — Tài khoản & bảo mật
- Layout tabs dọc/ngang: **Thông tin cá nhân & liên hệ** · **Bảo mật** · **Phiên đăng nhập** · **Xóa tài khoản** (trên mobile dùng select/tab cuộn).
- Tab liên hệ: ảnh đại diện + tên; hiển thị email/SĐT kèm badge đã xác minh/chưa; hành động “Xác minh” hoặc “Thay đổi” mở modal nhập giá trị mới → gửi OTP → nhập OTP; validate số điện thoại/email theo `me.validator.ts`.
- Tab bảo mật: đổi mật khẩu (mật khẩu hiện tại, mới, xác nhận; hiển thị yêu cầu độ mạnh), đăng xuất khỏi tất cả thiết bị (`/auth/logout-all` nếu có).
- Tab phiên: danh sách thẻ phiên (thiết bị/trình duyệt suy từ user agent, IP, thời điểm tạo/cuối, badge “Phiên hiện tại”); nút “Thu hồi” cho phiên khác, có confirm; sau thu hồi refetch.
- Tab xóa tài khoản: vùng cảnh báo viền đỏ, liệt kê hệ quả, yêu cầu xác nhận chuỗi/“XÓA” + mật khẩu/OTP; thành công thì logout.

## 6. Thành phần & token

- Dùng lại `PageHeader`, `Tabs`, `Modal`, `ConfirmDialog`, `FileUploadField`, `ImageViewer`, `ActivityTimeline` (trạng thái KYC), `EmptyState`, `Skeleton`.
- Thêm `KycStatusCard`, `OtpDialog` (dùng chung cho bank/contact/delete), `BankAccountCard`, `SessionCard`.
- Ảnh CCCD/QR dùng khung có viền nét đứt, tỷ lệ cố định, overlay khi kéo thả; chữ giải thích rõ bảo mật. Không phóng to ảnh CCCD mặc định nếu không cần.

## 7. Tiêu chí nghiệm thu

- Mọi trạng thái KYC đều có giao diện tương ứng, không “kẹt” ở rejected; nộp lại thành công cập nhật badge và reset form hợp lý.
- Thêm/đặt mặc định/ngưng dùng ngân hàng đều đi qua bước OTP và gửi đúng payload; lỗi OTP hiển thị cạnh ô nhập, có đếm ngược gửi lại.
- Đổi/thêm hồ sơ chỉ gửi khi dirty; lỗi validation backend map đúng trường; 409/403 hiển thị thông báo phù hợp.
- Ảnh chỉ tải qua URL an toàn; không hiển thị ảnh CCCD ở nơi khác ngoài trang hồ sơ.
- Trên mobile 360px không tràn ngang; keyboard focus rõ; modal đóng bằng Esc.
- Typecheck/build sạch.
