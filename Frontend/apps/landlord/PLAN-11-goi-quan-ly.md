# Giai đoạn 11 — Phí quản lý (Gói quản lý nhà trọ)

## 1. Mục tiêu

- Thiết kế lại hoàn chỉnh trang phí quản lý hiện có (`subscription-billing-page.tsx`) theo ngôn ngữ thị giác mới và vai trò vận hành: nhìn ngay trạng thái gói từng nhà (`active`/`warning`/`locked`/`canceled`), số phòng tính phí, kỳ hiện tại, hạn tiếp theo, số tiền tháng, hóa đơn và thanh toán.
- Tích hợp cảnh báo gói quản lý toàn cục: banner trong shell/dashboard và tại trang nhà khi sắp hạn/bị khóa; giải thích rõ vì sao thao tác ghi bị chặn khi `locked`.
- Dùng các API và types đã có sẵn trong `@repo/api-client` (`subscription.ts`) và `@repo/types` (`subscription.ts`): `listMine()`, `getMine(houseId)`, `payInvoice(invoiceId, idempotencyKey)` — không tạo API mới.

## 2. API & dữ liệu

- `GET /landlord/subscriptions` — `{ subscriptions: LandlordSubscription[] }`; mỗi phần tử gồm `id`, `houseId`, `landlordId`, `pricePerRoom`, `roomCount`, `monthlyAmount`, `status`, `currentPeriodStart`, `currentPeriodEnd`, `nextDueDate`, `warnDaysBefore`, `graceDays`, `lockedAt`, `invoices?`.
- `GET /landlord/subscriptions/:houseId` — `{ subscription }` kèm `invoices` (danh sách hóa đơn gói quản lý).
- `POST /landlord/subscription-invoices/:invoiceId/pay` — bắt buộc `Idempotency-Key` (api-client đã hỗ trợ tham số thứ hai); trả `SubscriptionPaymentResult`: `payment` (`paymentCode`, `invoiceId`, `subscriptionId`, `amount`, `status: pending/success/failed/canceled`, `provider: 'vnpay'`, `paidAt`, `expiresAt`...) và `paymentUrl: string | null`.
- Hóa đơn (`SubscriptionInvoice`): `id`, `subscriptionId`, `periodStart`, `periodEnd`, `roomCount`, `pricePerRoom`, `amount`, `vatPercent`, `vatAmount`, `totalAmount`, `status: pending/paid/overdue/canceled`, `dueDate`, `paidAt`, `createdAt`.
- Trạng thái gói:
  - `active`: bình thường (màu xanh lá/`--finance-received`).
  - `warning`: sắp đến hạn (`nextDueDate` trong ngưỡng `warnDaysBefore`) — màu hổ phách; vẫn thao tác được; hiển thị đếm ngày còn lại.
  - `locked`: quá hạn cả `graceDays` — màu đỏ; các thao tác ghi trên nhà bị backend chặn; CTA thanh toán ưu tiên tuyệt đối.
  - `canceled`: đã hủy — màu xám; hiển thị thông tin và hướng dẫn liên hệ/nhà không hoạt động theo trạng thái.
- Phí tính theo phòng: `roomCount × pricePerRoom = monthlyAmount` (backend tính sẵn); hiển thị rõ đơn giá/phòng và số phòng. VAT/hoa hồng chỉ hiển thị từ dữ liệu backend, không tự tính bằng float.
- Lưu ý: `payInvoice` có thể trả `paymentUrl` để chuyển VNPay; sau khi quay lại trang, refetch `subscriptions` và `getMine` để cập nhật trạng thái; lắng nghe `focus`/`visibilitychange` để refetch khi người dùng trở lại tab.
- Kiểm tra quyền: người dùng có role landlord được xem gói của mình; backend giới hạn self scope.

## 3. Types & api-client

- Đã có trong `@repo/types/subscription.ts`: `LandlordSubscription`, `SubscriptionInvoice`, `SubscriptionStatus`, `SubscriptionInvoiceStatus`, `SubscriptionPayment`, `SubscriptionPaymentResult`. Bổ sung (nếu thiếu) type input/result và helper format kỳ (`periodStart`/`periodEnd`, `nextDueDate`).
- `@repo/api-client/src/subscription.ts`: đã có `listMine`, `getMine`, `payInvoice`; có thể chỉ cần export đúng từ index; không gọi các hàm admin.
- Query key: `["landlord","subscriptions"]`, `["landlord","subscription",houseId]`; placeholderData giữ dữ liệu cũ khi đổi nhà; invalidate sau khi thanh toán thành công/quay lại tab.

## 4. `/subscription` — Trang phí quản lý (làm mới)

### 4.1 Bố cục & điểm nhấn
- Header “Phí quản lý” + mô tả ngắn giải thích phí tính theo số phòng đang quản lý; nút “Làm mới”; chọn nhà nếu nhiều nhà (hoặc dùng `HouseSwitcher` chung — trang hỗ trợ xem tất cả).
- **Banner tổng hợp đầu trang** (nếu có bất kỳ nhà `locked` hoặc `warning`):
  - `locked`: callout đỏ “Có nhà đang bị khóa do chưa thanh toán phí quản lý. Một số thao tác tạo/sửa đã tạm chặn.” kèm nút “Thanh toán ngay” cuộn tới thẻ nhà đó.
  - `warning`: callout hổ phách “Phí quản lý sắp đến hạn trong X ngày” kèm nút “Xem chi tiết”.
  - Tất cả `active`: không chiếm chỗ, có thể hiển thị dòng trạng thái xanh nhỏ “Tất cả nhà đang hoạt động bình thường”.
- **Danh sách thẻ gói theo nhà** (1 cột mobile, 2 cột desktop):
  - Đầu thẻ: tên nhà (link tới `/houses/:houseId`) + badge trạng thái (`SubscriptionStatusBadge`).
  - Thông tin chính: **Số tiền mỗi tháng** (lớn, `MoneyText`), `roomCount` phòng × `pricePerRoom`/phòng; kỳ hiện tại (`currentPeriodStart` → `currentPeriodEnd`); **Hạn thanh toán kế tiếp** (`nextDueDate`) kèm trạng thái tương đối (còn X ngày / quá hạn X ngày); nếu `warning`/`locked` làm nổi bật ngày hạn và số ngày.
  - Nếu `locked`: callout đỏ giải thích `lockedAt`, các thao tác bị chặn (tạo/sửa nhà, phòng, hợp đồng, hóa đơn...), CTA **Thanh toán hóa đơn đang nợ** (mở `InvoiceListSheet` hoặc chuyển xuống danh sách hóa đơn).
  - Nếu `canceled`: ghi chú trạng thái + hướng liên hệ hỗ trợ.
  - Hành động: “Xem lịch sử hóa đơn” (mở `Sheet`/section tải `getMine(houseId)`), “Thanh toán ngay” nếu có hóa đơn `pending`/`overdue` (gọi `getMine` rồi mở sheet hóa đơn hoặc nếu listMine đã có `invoices` thì dùng luôn).
- **Mục “Cách tính phí”** (collapse/accordion hoặc card thông tin): công thức minh họa `Số phòng × Đơn giá mỗi phòng`, giải thích ngưỡng nhắc (`warnDaysBefore` ngày) và thời gian ân hạn (`graceDays` ngày) từ dữ liệu gói; không bịa chính sách khác.
- Empty state: chưa có nhà/gói → giải thích phí quản lý sẽ xuất hiện khi có nhà; CTA tới `/houses` hoặc tạo nhà. Nếu nhà mới tạo chưa có gói, hiển thị hướng dẫn chờ đồng bộ/liên hệ.

### 4.2 Sheet/trang hóa đơn gói quản lý
- Mở từ thẻ nhà: gọi `GET /landlord/subscriptions/:houseId`, hiển thị:
  - Tóm tắt gói (trạng thái, số phòng, đơn giá, phí tháng, kỳ hiện tại, ngày đến hạn, ngày khóa nếu có).
  - Danh sách hóa đơn (bảng desktop/card mobile): kỳ (`periodStart`–`periodEnd`), số phòng, đơn giá, thành tiền trước VAT (`amount`), VAT (`vatPercent`, `vatAmount`), **Tổng (`totalAmount`)**, trạng thái (badge: Chờ thanh toán/Đã thanh toán/Quá hạn/Đã hủy), hạn (`dueDate`), ngày thanh toán (`paidAt`).
  - Sắp xếp hóa đơn chưa thanh toán (`pending`/`overdue`) lên đầu hoặc làm nổi bật; nút **Thanh toán** trên từng hóa đơn `pending`/`overdue`.
- Luồng thanh toán hóa đơn:
  - Nhấn “Thanh toán” → xác nhận ngắn/ngay lập tức gọi `payInvoice(invoiceId, idempotencyKey)`; sinh key bằng `crypto.randomUUID()` lưu trong state theo invoice trong một lần thanh toán; disable nút khi đang xử lý; hiển thị loading “Đang tạo giao dịch…”.
  - Nếu trả `paymentUrl` → thông báo “Đang chuyển tới cổng thanh toán VNPay…” và điều hướng `window.location.assign(paymentUrl)`.
  - Nếu không có `paymentUrl` → hiển thị kết quả giao dịch (`payment.paymentCode`, trạng thái) và refetch.
  - Khi người dùng quay lại trang (return từ VNPay): refetch khi `focus`/`visibilitychange`; hiển thị trạng thái mới. Nếu hóa đơn còn `pending`, hiển thị ghi chú “Nếu bạn đã hoàn tất thanh toán, trạng thái có thể mất ít phút để cập nhật” + nút “Kiểm tra lại”.
  - Lỗi tạo giao dịch (mạng, 4xx/5xx): giữ nguyên sheet, hiển thị lỗi thân thiện; cho phép thử lại với key mới nếu yêu cầu trước thất bại rõ ràng (kiểm tra hành vi idempotency; nếu không chắc, giữ same key cho retry cùng tham số để tránh trùng).
- Trạng thái rỗng hóa đơn: “Chưa có hóa đơn nào cho nhà này.”; skeleton khi tải; lỗi có retry.

### 4.3 Tích hợp toàn app
- Sidebar mục “Gói quản lý” hiển thị badge chấm đỏ/hổ phách nhỏ khi có nhà `locked`/`warning` (dữ liệu từ `useQuery(["landlord","subscriptions"])` dùng chung, cache; refetch khi focus).
- Banner nhắc gói (dùng component chung `SubscriptionAlert`) xuất hiện ở `/dashboard` và khi vào trang chi tiết nhà nếu nhà đó `warning`/`locked`; bấm CTA mở `/subscription` (có thể cuộn tới thẻ nhà qua state/query `?houseId=`).
- Các trang ghi dữ liệu (nhà, phòng, dịch vụ, hợp đồng, hóa đơn, thanh toán...) tiếp tục disable hành động khi nhà `locked` với tooltip/link tới `/subscription` (đã nêu ở các giai đoạn trước; giai đoạn này hoàn thiện helper `useHouseWritable(houseId)` đọc từ subscriptions cache).
- Không thay đổi hành vi backend; chỉ hiển thị đúng theo dữ liệu.

## 5. Thiết kế thị giác riêng cho trang phí

- Sử dụng tông `--finance-outstanding` cho warning, `--finance-overdue` cho locked, `--finance-received` cho active; thẻ gói có dải màu nhấn bên trái (4px) theo trạng thái.
- Con số `monthlyAmount` dùng `.metric-value`; tổng hóa đơn dùng `.money`.
- Bố cục 2 cột trên desktop; hóa đơn trong sheet rộng hơn (max-width ~560px) với hàng tổng được làm nổi bật (viền trên, chữ lớn).
- Empty/loading/error đẹp như các giai đoạn trước; không dùng bảng cứng trên mobile.

## 6. Thành phần mới / tái sử dụng

- `SubscriptionStatusBadge`, `SubscriptionCard`, `SubscriptionAlert`, `InvoiceListSheet`, `InvoiceCard`, `InvoiceStatusBadge`, `PayInvoiceButton`, `PaymentRedirectNotice`, `PricingExplainer`, `useHouseWritable(houseId)`, hook `useLandlordSubscriptions`.
- Tái sử dụng `MoneyText`, `Sheet`, `Modal`, `ConfirmDialog`, `EmptyState`, `Skeleton`, `PageHeader`, `Button`.
- Xóa/thay thế nội dung cũ của `src/pages/subscription-billing-page.tsx` (hoặc đổi tên thành `subscription-page.tsx`, cập nhật route `/subscription`).

## 7. Tiêu chí nghiệm thu

- `/subscription` hiển thị đúng danh sách gói theo dữ liệu API cho 0/1/nhiều nhà; badge, màu, banner phản ánh đúng `active`/`warning`/`locked`/`canceled`.
- Hóa đơn trong sheet hiển thị đủ các khoản tiền dạng chuỗi đã format; tổng khớp `totalAmount`; làm nổi bật hóa đơn chưa thanh toán/quá hạn.
- Thanh toán gọi `payInvoice` kèm `Idempotency-Key`; bấm đúp bị chặn; có `paymentUrl` thì chuyển hướng; quay lại tab tự refetch và cập nhật trạng thái.
- Banner và trạng thái khóa nhất quán giữa dashboard, chi tiết nhà và các nút hành động ghi; người dùng hiểu vì sao bị chặn và cách mở khóa.
- Trang cũ không còn sót giao diện lỗi thời; responsive 360px, sáng/tối, focus sheet/modal; build/typecheck sạch.
