# Giai đoạn 05 — Yêu cầu thuê & Tiền cọc (hoàn cọc / tịch thu)

## 1. Mục tiêu

- Quản lý yêu cầu thuê theo nhà như một hộp thư vận hành: xem khách, lịch hẹn, xác nhận/từ chối/đánh dấu đã xem/không đến theo đúng máy trạng thái.
- Quản lý tiền cọc: theo dõi trạng thái giữ cọc, sắp hết hạn, chuyển thành hợp đồng, hoàn/tịch thu; tạo và theo dõi lệnh hoàn cọc (`deposit_refund_transfers`).
- Tận dụng API `rentalRequest.routes.ts`, `deposit.routes.ts`; quyền `request:view`, `request:handle`, `deposit:view`, `deposit:manage`.
- Lưu ý quyền chủ trọ trong seed **không có** `deposit:create` — UI không hiển thị chức năng tạo cọc cho chủ trọ (tạo cọc do khách thực hiện qua app tenant).

## 2. API & ràng buộc

### 2.1 Yêu cầu thuê
- `GET /houses/:houseId/rental-requests` — query: `cursor`, `limit`, `status`, `from`, `to` (đọc `rentalRequest.validator.ts` để chắc chắn tên/format ngày); response `{ items, nextCursor }`.
- Trạng thái: `pending` → `confirmed` / `rejected` / `canceled`; `confirmed` → `viewed` / `no_show` / `canceled`; `viewed` → `completed` / `canceled`.
- Hành động chủ trọ (`request:handle`):
  - `POST /rental-requests/:requestId/confirm` (`pending` → `confirmed`).
  - `POST /rental-requests/:requestId/reject` — body `rejectReason` (bắt buộc), `pending` → `rejected`.
  - `POST /rental-requests/:requestId/mark-viewed` (`confirmed` → `viewed`).
  - `POST /rental-requests/:requestId/mark-no-show` (`confirmed` → `no_show`).
- Dữ liệu yêu cầu: `id`, khách (`userId` + tên/SĐT nếu backend join), `roomId`/tên phòng, `appointmentDate`, `quantityPeople` (1–20), `expectedMoveInDate`, `note`, `status`, `rejectReason`, `handledBy`, `handledAt`, `createdAt`.
- Chỉ hiển thị hành động hợp lệ với trạng thái hiện tại; 409 → toast “Yêu cầu đã được xử lý trước đó” + refetch.

### 2.2 Tiền cọc
- `GET /houses/:houseId/deposits` — query cursor/limit/status (theo validator); response `{ items, nextCursor }`; item gồm `id`, `depositCode`, khách, phòng, `amount`, `status`, `expiredAt`, `createdAt`.
- Trạng thái: `pending` → `held` (có thanh toán thành công) / `expired` (job) / `canceled`; `held` → `converted` (hợp đồng hiệu lực) / `refunded` / `forfeited`; `converted` → `refunded` / `forfeited`.
- `GET /deposits/:depositId` — chi tiết: thông tin cọc, phòng/nhà/khách, `refundAmount`, `forfeitedAmount`, `refundReason`, `refundedAt`, `payments` liên quan, `refundTransfers`, `paymentInstruction` (hướng dẫn chuyển khoản cho khách nếu có).
- `POST /deposits/:depositId/forfeit` — quyền `deposit:manage`, body gồm `forfeitedAmount` (chuỗi decimal), `refundReason` (theo `deposit.validator.ts`); chuyển sang `forfeited`; chỉ khi trạng thái cho phép (`held`/`converted`).
- Tạo lệnh hoàn cọc: `POST /deposits/:depositId/refund-transfers` — body theo validator: `amount` (chuỗi decimal), phương thức `cash`/`bank_transfer`, `transferCode`, `receiverAccount`, ghi chú...; tổng các lệnh không vượt số được hoàn (backend kiểm tra, hiển thị lỗi rõ).
- Cập nhật lệnh hoàn: `PATCH /refund-transfers/:transferId` — chuyển `pending` → `success` / `failed` / `canceled` (kèm lý do nếu validator yêu cầu).
- Không dùng `Number`/float cộng tiền; hiển thị số dư còn có thể hoàn = `refundAmount` − tổng lệnh không hủy (tính bằng phép cộng chuỗi thập phân hoặc chỉ hiển thị số backend cung cấp).

## 3. Types & api-client

- `@repo/types`: `RentalRequestView` (house-scoped có thêm thông tin khách/phòng), `RentalRequestStatus`, `DepositListItem`, `DepositDetail`, `DepositStatus`, `RefundTransfer`, `PaymentInstruction`, `ForfeitDepositInput`, `CreateRefundTransferInput`, `UpdateRefundTransferInput`.
- `@repo/api-client`: module `rental-requests.ts`, `deposits.ts`; dùng `Idempotency-Key` cho `POST /deposits/:id/refund-transfers` (POST tạo giao dịch tiền) và bất kỳ POST tiền khác phát sinh; helper cursor pagination `useInfiniteQuery`.
- Query key: `["landlord","house",houseId,"rental-requests",filters]`, `["landlord","house",houseId,"deposits",filters]`, `["landlord","deposit",depositId]`; mutation invalidate các key liên quan + `["landlord","house",houseId,"deposits"]`.

## 4. `/requests` & `/houses/:houseId/requests` — Yêu cầu thuê

### 4.1 Bố cục
- Header “Yêu cầu thuê” + mô tả ngắn; ngữ cảnh nhà hiển thị qua `HouseSwitcher` (trang toàn cục `/requests` dùng nhà đang chọn; trang lồng trong nhà cố định `houseId`).
- Thanh trạng thái `StatusTabs`: **Chờ xử lý** (pending, có badge đếm nếu lấy được), **Đã xác nhận** (confirmed), **Đã xem phòng** (viewed), **Tất cả**, **Từ chối**, **Hủy**, **Không đến**, **Hoàn tất**. Trên mobile tab cuộn ngang.
- Bộ lọc: khoảng ngày tạo (`from`/`to`) dạng date range đơn giản (2 date input), nút xóa lọc; có thể thêm ô tìm khách/phòng ở client nếu backend không hỗ trợ (ghi rõ là lọc client trên trang hiện tại).
- Danh sách dạng **hàng/card** (không dùng bảng cứng trên mobile): avatar chữ cái khách, tên khách + SĐT, tên phòng, badge trạng thái, lịch hẹn (`appointmentDate`), số người, ngày mong vào, thời điểm tạo; hành động nhanh ngay trên dòng nếu hợp lệ:
  - `pending`: **Xác nhận** (primary) · **Từ chối** (outline nguy hiểm) · **Xem chi tiết**.
  - `confirmed`: **Đã xem phòng** · **Khách không đến** · **Xem chi tiết**.
  - Còn lại: chỉ xem chi tiết.
- Sắp xếp mặc định theo mới nhất; phân trang cursor bằng nút “Tải thêm” (giữ dữ liệu cũ khi tải).
- Empty state theo tab: ví dụ tab Chờ xử lý “Không có yêu cầu nào đang chờ bạn xử lý.”; tab Tất cả “Chưa có yêu cầu thuê nào.”
- Skeleton hàng khi tải lần đầu; lỗi có nút thử lại.

### 4.2 Chi tiết yêu cầu (`DetailDrawer` trái/phải hoặc trang `/houses/:houseId/requests/:requestId` nếu cần deep-link)
- Thông tin khách (tên, SĐT, link hồ sơ nếu có), phòng liên quan (link tới phòng), lịch hẹn (kèm nhãn quá hạn nếu lịch ở quá khứ mà vẫn pending), số người, ngày dự kiến vào, ghi chú khách.
- Thanh tiến trình trạng thái (`ActivityTimeline`): Tạo → Xác nhận → Đã xem → Hoàn tất / nhánh Từ chối/Không đến/Hủy.
- Nếu `rejected`: callout lý do từ chối.
- Footer hành động sticky: nút theo trạng thái như danh sách + hướng dẫn bước tiếp: sau xác nhận, gợi ý “Khách cần đặt cọc để giữ phòng” kèm nút mở danh sách cọc của nhà (lọc client nếu API không lọc theo request).
- Modal Từ chối: textarea `rejectReason` bắt buộc, đếm ký tự theo validator, nút “Từ chối yêu cầu” nguy hiểm; lỗi hiện trong modal, không mất nội dung đã nhập.
- Modal xác nhận cho các hành động khác (Đánh dấu không đến) giải thích hệ quả trạng thái.

## 5. `/deposits` — Tiền cọc

### 5.1 Danh sách
- `StatusTabs`: **Tất cả**, **Chờ thanh toán** (pending), **Đã giữ cọc** (held), **Sắp hết hạn** (client filter hoặc API nếu có — ưu tiên API; nếu không, tính từ pending có `expiredAt` gần), **Đã chuyển hợp đồng** (converted), **Đã hoàn** (refunded), **Tịch thu** (forfeited), **Hết hạn** (expired), **Đã hủy** (canceled).
- Mỗi card cọc: mã cọc (`depositCode`), khách, phòng, số tiền (`MoneyText` tông deposit), badge trạng thái, thời hạn giữ (`expiredAt`) — với `pending` hiển thị đếm ngược bằng `useCountdown` từ `@repo/ui`, hết hạn hiển thị “Đã quá hạn giữ chỗ”; nếu `converted` hiện liên kết hợp đồng nếu có.
- Hành động nhanh: “Chi tiết”; với `held`/`converted`: “Tịch thu / hoàn cọc” (nếu `deposit:manage`).
- Phân trang cursor “Tải thêm”; empty state từng tab.

### 5.2 Chi tiết cọc
- Bố cục 2 cột desktop / 1 cột mobile (hoặc trang `/deposits/:depositId`):
  - **Tóm tắt:** mã cọc, badge, khách, phòng/nhà, số tiền cọc, `expiredAt`, `refundAmount`, `forfeitedAmount`, `refundReason`, thời điểm hoàn, ghi chú.
  - **Hướng dẫn thanh toán** (`paymentInstruction`): thẻ thông tin chuyển khoản + QR nếu có (đọc URL an toàn), nội dung chuyển khoản; chỉ hiển thị khi backend trả.
  - **Thanh toán liên quan:** danh sách giao dịch của cọc (mã, phương thức, số tiền, trạng thái, thời gian), link sang chi tiết thanh toán (route giai đoạn 08; giai đoạn này hiển thị thông tin cơ bản trong drawer).
  - **Lệnh hoàn cọc:** danh sách `refundTransfers` (số tiền, phương thức, mã chuyển khoản, người nhận, trạng thái); nút cập nhật trạng thái từng lệnh (`pending` → thành công/thất bại/hủy) bằng modal xác nhận; lý do nếu phải nhập theo validator. Tổng đã tạo và số còn có thể hoàn.
- Modal **Tịch thu / Hoàn cọc** (`held`/`converted`):
  - Giải thích rõ phân tách: tổng cọc, số hoàn khách, số tịch thu. Nếu API chỉ nhận `forfeitedAmount` + `refundReason` thì tính hiển thị số hoàn dự kiến = `amount − forfeitedAmount` (dùng phép trừ decimal helper), và cảnh báo nếu số không hợp lệ (âm, vượt tổng).
  - Input tiền định dạng VND (nhập số, format khi blur, gửi chuỗi decimal), textarea lý do.
  - Confirm nguy hiểm khi tịch thu toàn bộ/toàn bộ cọc; sau thành công invalidate chi tiết + danh sách.
- Modal **Tạo lệnh hoàn cọc** (`refunded`/`forfeited`/`converted` nếu backend cho phép tạo lệnh; ẩn/disable nếu tổng lệnh đã đủ số được hoàn):
  - Trường: số tiền, phương thức (`cash` / `bank_transfer`), mã giao dịch (`transferCode`), tài khoản nhận (`receiverAccount`), ghi chú nếu validator có; mặc định điền số còn có thể hoàn, phương thức `bank_transfer`.
  - Nút “Tạo lệnh hoàn” gửi kèm `Idempotency-Key`; hiển thị loading chống bấm đúp; lỗi 409/400 rõ ràng.
- Trạng thái cọc không cho hành động: hiển thị lý do ngắn (ví dụ “Cọc đã hoàn tất, không thể tịch thu thêm”).

## 6. Thành phần mới

- `RequestCard`, `RequestStatusStepper`, `RejectReasonDialog`, `RequestDetailDrawer`.
- `DepositCard`, `DepositStatusBadge` (mapping đủ 8 trạng thái), `CountdownBadge` (dùng `useCountdown`), `ForfeitDepositDialog`, `RefundTransferList`, `RefundTransferDialog`, `PaymentInstructionCard`, `Otp` không dùng ở đây.
- Helper tiền decimal dùng chung: `addMoney`, `subMoney`, `compareMoney` (theo chuỗi thập phân, không float).

## 7. Tiêu chí nghiệm thu

- Chỉ hiện hành động đúng trạng thái + quyền; thao tác trên tab/danh sách cập nhật badge và drawer ngay sau khi thành công.
- Reject bắt buộc lý do; confirm/no-show/forfeit/refund transfer đều có xác nhận và xử lý lỗi 409 với thông điệp thân thiện.
- Tạo lệnh hoàn gửi `Idempotency-Key`; bấm đúp không tạo trùng (nhờ key sinh cố định cho một lần submit); lỗi vượt số tiền hiển thị rõ.
- Đếm ngược cọc pending chạy đúng, không nhấp nháy khi re-render; hết hạn hiển thị trạng thái quá hạn.
- Phân trang cursor giữ dữ liệu, “Tải thêm” hoạt động; empty/loading/error đầy đủ.
- Mobile 360px không tràn; sáng/tối; focus trap trong modal; build/typecheck sạch.
