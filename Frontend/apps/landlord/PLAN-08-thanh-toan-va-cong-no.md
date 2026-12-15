# Giai đoạn 08 — Công nợ, Thanh toán & Biên nhận

## 1. Mục tiêu

- Trang công nợ theo nhà giúp chủ trọ thấy ngay tổng cần thu, quá hạn và công nợ từng hợp đồng/hóa đơn, đi thẳng tới hành động thu tiền.
- Quản lý giao dịch thanh toán: danh sách lọc trạng thái/phương thức/thời gian, chi tiết kèm chứng từ, xác nhận/từ chối/hủy đúng máy trạng thái.
- Ghi nhận thu tiền mặt cho hóa đơn/cọc và xem/in biên nhận.
- Tận dụng `payment.routes.ts`; quyền `payment:view`, `payment:confirm`; mọi POST tạo giao dịch tiền phải gửi `Idempotency-Key`.

## 2. API & ràng buộc

### 2.1 Công nợ
- `GET /houses/:houseId/receivables` — response gồm `summary` (`totalDue`, `overdueDue`... đối chiếu service) và `items` (dòng theo hợp đồng/phòng: khách, phòng, tổng nợ, nợ quá hạn, danh sách hóa đơn nếu backend trả; kiểm tra `payment.service.ts listHouseReceivables` khi triển khai để map chính xác).
- Query nếu validator hỗ trợ lọc/tìm kiếm (ví dụ quá hạn trước thời điểm X — `overdueBefore`); UI dùng mặc định backend; không tự bịa tham số.

### 2.2 Thanh toán
- `GET /houses/:houseId/payments` — danh sách (query status, method, from/to, cursor/limit theo validator; đối chiếu `listHousePaymentsQuerySchema`).
- `GET /payments/:paymentId` — chi tiết: mã giao dịch, người trả, phương thức (`cash`/`bank_transfer`/`deposit_offset`), số tiền, trạng thái, `paidAt`/`createdAt`, `transferContent`, chứng từ (`proofImageMediaId`/proofUrls), `allocations` (phân bổ vào hóa đơn: billId, số tiền, trạng thái hóa đơn), `targetType` (`deposit`/`bill`), lý do từ chối/hủy nếu có.
- Trạng thái: `pending` → `awaiting_confirmation` → `success`/`failed`/`canceled`; thu qua cổng: `pending` → `success`/`failed`; `success` → `refunded`. Chủ trọ xử lý chủ yếu `awaiting_confirmation`.
- `POST /payments/:paymentId/confirm` — xác nhận (`payment:confirm`), body theo validator (có thể rỗng hoặc ghi chú).
- `POST /payments/:paymentId/reject` — từ chối, body `rejectReason` (bắt buộc theo validator).
- `POST /payments/:paymentId/cancel` — hủy giao dịch (chỉ khi trạng thái cho phép; body lý do nếu cần).
- `POST /houses/:houseId/payments/cash` — ghi nhận thu tiền mặt (body: target bill/deposit/amounts, phương thức `cash`, người nộp, ghi chú... theo `createCashPayment` validator/controller).
- `POST /bills/:billId/cash-payments` — ghi nhận thu tiền mặt cho một hóa đơn cụ thể (thuận tiện từ trang hóa đơn).
- `GET /bills/:billId/payments` — thanh toán của một hóa đơn.
- `GET /payments/:paymentId/receipt` — dữ liệu biên nhận (thông tin nhà/chủ, khách, hóa đơn/cọc, số tiền, phương thức, thời gian, mã giao dịch...).
- **Idempotency bắt buộc:** `POST /houses/:houseId/payments/cash`, `POST /bills/:billId/cash-payments` gửi header `Idempotency-Key` (sinh UUID khi mở form, giữ nguyên cho tới khi thành công; nếu người dùng sửa form tạo submit mới thì sinh key mới khi lần gửi trước thất bại rõ ràng). Backend (`payments.idempotencyKey` UNIQUE) trả lại kết quả cũ khi trùng key.

## 3. Types & api-client

- `@repo/types`: `ReceivablesResponse`, `ReceivableItem`, `PaymentListItem`, `PaymentDetail`, `PaymentStatus`, `PaymentMethod`, `PaymentAllocation`, `PaymentReceipt`, `CreateCashPaymentInput`, `RejectPaymentInput`.
- `@repo/api-client`: module `payments.ts`; hỗ trợ truyền headers tùy chọn cho `post` (nếu chưa có) để gắn `Idempotency-Key`.
- Query key: `["landlord","house",houseId,"receivables",filters]`, `["landlord","house",houseId,"payments",filters]`, `["landlord","payment",paymentId]`, `["landlord","bill",billId,"payments"]`; mutation invalidate payments/receivables/bills liên quan + dashboard.

## 4. `/receivables` — Công nợ

- Header “Công nợ & phải thu” + ngữ cảnh nhà; nút “Làm mới”.
- Hai thẻ tổng (đầu trang):
  - **Tổng còn phải thu** (`totalDue`, tông outstanding/foreground).
  - **Quá hạn** (`overdueDue`, tông overdue; nếu > 0 hiển thị nhấn mạnh, nếu 0 hiển thị trạng thái tích cực).
  - (Tùy dữ liệu, thêm thẻ “Số hợp đồng còn nợ” nếu backend trả đếm; nếu không, đếm từ items trang hiện tại và ghi rõ không phải tổng toàn bộ nếu phân trang.)
- Danh sách công nợ theo hợp đồng/phòng:
  - Card/hàng: khách thuê, phòng, tổng nợ (MoneyText tông overdue nếu có nợ quá hạn), badge số hóa đơn/overdue, hạn gần nhất nếu có.
  - Expand để xem các hóa đơn còn nợ (nếu item chứa danh sách bill) với nút “Xem hóa đơn” và “Ghi nhận thanh toán”.
  - Hành động nhanh: “Thu tiền mặt” mở dialog thu tiền nhắm vào hợp đồng/hóa đơn (chọn hóa đơn nếu nhiều); “Nhắc nợ” không có API gửi nhắc — không dựng nút giả; có thể hiển thị gợi ý sao chép nội dung chuyển khoản nếu paymentInstruction có.
- Empty state: “Không có công nợ — mọi hóa đơn đã được thanh toán.” với minh họa nhẹ.
- Loading skeleton thẻ + danh sách; lỗi có retry; responsive: thẻ xếp dọc trên mobile.

## 5. `/payments` — Danh sách & chi tiết thanh toán

### 5.1 Danh sách
- `StatusTabs`: Tất cả · Chờ xác nhận (`awaiting_confirmation`, ưu tiên đầu) · Chờ thanh toán (`pending`) · Thành công (`success`) · Thất bại (`failed`) · Đã hủy (`canceled`) · Đã hoàn (`refunded`); badge đếm nếu API trả.
- Bộ lọc: phương thức (Tất cả/Tiền mặt/Chuyển khoản/Bù cọc), khoảng ngày (nếu validator hỗ trợ `from`/`to`), tìm mã giao dịch/người trả ở client nếu backend không hỗ trợ.
- Hàng/card: mã giao dịch, người trả, số tiền (MoneyText), phương thức (badge icon), đích (hóa đơn/phòng hoặc cọc), thời gian tạo, badge trạng thái; với `awaiting_confirmation` hiện nút **Xác nhận** / **Từ chối** ngay trên dòng (nếu `payment:confirm`) + thumbnail chứng từ nhỏ nếu có.
- Phân trang cursor “Tải thêm”; skeleton; empty theo tab.

### 5.2 Chi tiết thanh toán (`DetailDrawer` hoặc `/payments/:paymentId` để deep-link từ thông báo)
- Header: mã giao dịch, badge trạng thái, số tiền lớn; hành động theo trạng thái: Xác nhận (primary), Từ chối (nguy hiểm viền), Hủy giao dịch (nếu hợp lệ), In biên nhận (khi `success`).
- Thông tin: người trả, phương thức, thời gian tạo/thanh toán, nội dung chuyển khoản (`transferContent`), đích thanh toán (cọc/hóa đơn), ghi chú nếu có.
- **Chứng từ:** ảnh `proofImage`/proofUrls qua URL an toàn, thumbnail + click mở `ImageViewer` phóng to; nếu không có ảnh hiển thị “Không có chứng từ đính kèm”.
- **Phân bổ:** bảng `allocations` — hóa đơn (mã/kỳ/phòng), số tiền phân bổ, trạng thái hóa đơn kèm link mở chi tiết hóa đơn; tổng các phân bổ khớp số tiền thanh toán.
- Modal **Xác nhận thanh toán**: tóm tắt giao dịch + phân bổ + cảnh báo “Sau khi xác nhận, hóa đơn/cọc sẽ được cập nhật”; nút xác nhận loading; kết quả thành công → đóng, toast, invalidate danh sách/chi tiết/receivables/bill.
- Modal **Từ chối**: textarea bắt buộc lý do (`rejectReason`), cảnh báo rằng khách sẽ thấy trạng thái thất bại; gửi lỗi giữ nội dung.
- Modal **Hủy giao dịch**: confirm + lý do nếu validator yêu cầu.
- Sau thành công hiển thị link “Xem biên nhận”; click gọi `GET /payments/:paymentId/receipt` và mở trang/in (có thể trong drawer hoặc route `/payments/:paymentId/receipt` với layout in).

### 5.3 Biên nhận
- Hiển thị giống phiếu thu: tiêu đề “Biên nhận thanh toán”, mã giao dịch, tên nhà/địa chỉ (nếu có), người nộp, phòng, kỳ/hóa đơn, phân bổ, tổng tiền bằng chữ? (nếu helper chữ số tiền chưa có thì không tự sinh phức tạp; có thể chỉ hiển thị số), phương thức, thời gian, chữ ký trống cho người lập.
- Nút In (`window.print`) với CSS in ẩn shell; nút Đóng/Quay lại.

## 6. Ghi nhận thu tiền mặt

- Điểm vào: nút “Thu tiền mặt” ở `/receivables`, chi tiết hóa đơn (gọi `/bills/:billId/cash-payments`), chi tiết cọc (nếu API `/houses/:houseId/payments/cash` hỗ trợ deposit target — đối chiếu validator/controller trước khi làm nút).
- Modal:
  - Chọn đích (nếu mở chung): hóa đơn còn nợ của phòng (danh sách radio/card với số còn nợ) hoặc cọc `held/pending` nếu được hỗ trợ.
  - Số tiền (mặc định bằng số còn nợ; cho phép thu một phần nếu validator cho phép; không vượt quá tối đa — validate decimal).
  - Phương thức cố định `cash`; người nộp (mặc định tên khách), ghi chú; ngày thanh toán nếu validator hỗ trợ.
  - Xem trước phân bổ dự kiến (nếu thu một phần: phân bổ vào hóa đơn được chọn).
  - Submit gửi `Idempotency-Key`; disable khi đang gửi; thành công hiển thị toast + “Xem biên nhận” và invalidate.
  - Nếu backend trả replay (cùng key), hiển thị thông tin giao dịch cũ thay vì tạo mới.

## 7. Thành phần mới

- `ReceivablesSummary`, `ReceivableCard`, `PaymentCard`, `PaymentStatusBadge`, `PaymentMethodBadge`, `PaymentDetailDrawer`, `PaymentAllocationTable`, `ConfirmPaymentDialog`, `RejectPaymentDialog`, `CashPaymentDialog`, `BillPaymentHistory`, `ReceiptView`, `PrintLayout`.
- Tận dụng `StatusTabs`, `MoneyText`, `DetailDrawer`, `ImageViewer`, `Modal`, `ConfirmDialog`, `EmptyState`.

## 8. Tiêu chí nghiệm thu

- Công nợ hiển thị đúng tổng/quá hạn theo API; thu tiền mặt xong số liệu đổi ngay sau invalidate (không cộng trừ số bằng float ở client).
- Xác nhận/từ chối/hủy thanh toán đúng trạng thái + quyền; 409/403 có thông báo; reject bắt buộc lý do.
- Ghi nhận tiền mặt gửi `Idempotency-Key`; bấm đúp/retry cùng key không tạo giao dịch trùng; sửa form sau lỗi cho phép tạo key mới hợp lý.
- Ảnh chứng từ xem được qua URL an toàn, không lộ khi lỗi tải (fallback placeholder).
- Biên nhận in ra sạch, không kèm sidebar/topbar.
- Mobile 360px, sáng/tối, focus trap modal; build/typecheck sạch.
