# Giai đoạn 03 — Dashboard vận hành & Trung tâm thông báo

## 1. Mục tiêu

- Trang `/dashboard` trả lời nhanh: “Hôm nay tôi cần làm gì, tình hình kinh doanh các nhà đang thế nào?”.
- Tập trung việc cần làm từ các nguồn hiện có: yêu cầu thuê chờ xử lý, thanh toán chờ xác nhận, hóa đơn quá hạn, sự cố mở, yêu cầu trả phòng, cọc sắp hết hạn, gói quản lý sắp đến hạn/bị khóa.
- Trung tâm thông báo `/notifications` + dropdown chuông ở topbar với trạng thái chưa đọc và đánh dấu đã đọc.

## 2. Nguồn dữ liệu & lưu ý kiến trúc

- Backend **chưa có endpoint tổng hợp dashboard**. Giai đoạn này ghép dữ liệu từ các API hiện có, chấp nhận nhiều request song song có kiểm soát:
  - `GET /landlord/houses?limit=100` — danh sách nhà, trạng thái duyệt/ẩn.
  - `GET /landlord/subscriptions` — trạng thái gói quản lý từng nhà (active/warning/locked/canceled, nextDueDate, hạn khóa) để hiển thị banner/task.
  - Với từng nhà (giới hạn số nhà fetch chi tiết; nếu nhiều nhà dùng chiến lược ưu tiên nhà đang chọn + lazy theo từng thẻ):
    - Phòng: `GET /landlord/houses/:houseId/rooms` (có thể dùng filter/status nếu controller hỗ trợ) — tính tổng phòng, phòng trống/đang thuê/bảo trì.
    - Công nợ & doanh thu: `GET /houses/:houseId/receivables` — `totalDue`, `overdueDue`, danh sách hợp đồng/hóa đơn còn nợ (shape có `summary` + `items`; kiểm tra chi tiết repository/service khi triển khai).
    - Yêu cầu thuê chờ: `GET /houses/:houseId/rental-requests?status=pending&limit=...`.
    - Thanh toán chờ xác nhận: `GET /houses/:houseId/payments?status=awaiting_confirmation&limit=...`.
    - Sự cố mở: `GET /houses/:houseId/maintenance-requests` (lọc trạng thái mở/chưa xong ở FE hoặc query status nếu hỗ trợ).
    - Hóa đơn quá hạn: `GET /houses/:houseId/bills?status=overdue&limit=...` nếu API hỗ trợ filter; nếu không, lấy trang đầu và lọc theo trạng thái.
    - Cọc sắp hết hạn: `GET /houses/:houseId/deposits?status=pending&limit=...` (đọc shape list — có `expiredAt`).
- Cần đọc kỹ validator/query của từng route trong lúc triển khai để dùng đúng tham số `status`, `limit`, `cursor`, `search`.
- Không gọi endpoint ghi trong dashboard. Dùng `useQueries` với stagger nhẹ hoặc gộp theo nhà; hiển thị skeleton theo khối, lỗi từng khối không làm sập cả trang.
- Ghi chú tương lai: nếu số nhà lớn, đề xuất backend bổ sung `/landlord/dashboard/summary`; thiết kế UI tách composable để thay nguồn dữ liệu dễ dàng.

## 3. API thông báo

- `GET /me/notifications?cursor=&limit=` — danh sách (shape cần đọc từ `notification.controller.ts`/service khi triển khai: id, type, title/body, relatedType/relatedId, isRead, createdAt...).
- `GET /me/notifications/unread-count` → số chưa đọc.
- `POST /me/notifications/read-all`.
- `POST /me/notifications/:notificationId/read`.
- `POST /me/device-tokens`, `DELETE /me/device-tokens/:token` — chỉ dùng nếu có luồng push trong web (nếu không, không cần UI; backend worker đã gửi kênh khác).
- Polling unread-count mỗi 60 giây khi tab visible (dùng `refetchInterval` có điều kiện + `refetchOnWindowFocus`); sau khi đọc thì invalidate danh sách và count.

## 4. `/dashboard` — thiết kế

### 4.1 Cấu trúc
1. **Lời chào & ngữ cảnh:** “Chào buổi sáng, {tên}” (theo giờ máy), ngày hôm nay; nếu KYC chưa duyệt/bị từ chối hiển thị banner hành động dẫn tới `/profile`; nếu tài khoản chưa có nhà hiển thị onboarding tạo nhà.
2. **Dải nhắc gói quản lý:** nếu có nhà `warning`/`locked`, banner/callout ưu tiên cao (đỏ cho locked, hổ phách cho warning) liệt kê tên nhà + CTA “Xem gói quản lý”. Locked giải thích các thao tác ghi sẽ bị chặn.
3. **KPI cards** (4 thẻ, responsive 1/2/4 cột):
   - “Phòng đang cho thuê” — `đang thuê / tổng phòng` + tỷ lệ lấp phòng, phụ chú phòng trống/bảo trì.
   - “Cần thu tháng này” — `totalDue` (tông outstanding) + phụ chú “Quá hạn: {overdueDue}” (tông overdue nếu > 0).
   - “Chờ xác nhận thanh toán” — số giao dịch + tổng tiền nếu có từ danh sách.
   - “Việc cần xử lý hôm nay” — tổng task (yêu cầu thuê pending + sự cố mở + trả phòng pending + cọc sắp hết hạn).
   Số tiền dùng `MoneyText` từ chuỗi API; không tự cộng bằng float; nếu cần tổng hợp nhiều chuỗi tiền thì cộng bằng phép cộng chuỗi thập phân (helper decimal) hoặc chỉ hiển thị từng nguồn.
4. **Bảng điều hành theo nhà (main + side):**
   - Trái: **“Việc cần làm hôm nay”** — danh sách task ưu tiên, mỗi dòng có icon loại, tiêu đề, nhà/phòng, thời gian, badge trạng thái, click điều hướng thẳng tới màn hình xử lý (`/houses/:houseId/requests`, `/payments`, `/maintenance`, ...). Có filter chip theo nhà (Tất cả / từng nhà). Nhóm theo mức khẩn: Quá hạn → Hôm nay → Sắp tới. Empty state tích cực “Hôm nay bạn đã xử lý xong!”.
   - Phải: **Biểu đồ doanh thu 6 tháng** (SVG/CSS thuần, dựa trên dữ liệu hóa đơn đã thu nếu API bills có `period`/`status=paid`; nếu không đủ dữ liệu thì hiển thị trạng thái “Chưa đủ dữ liệu” thay vì bịa số) + **Tỷ lệ lấp phòng** donut/thanh tiến độ theo từng nhà.
5. **Danh sách nhà trọ (tóm tắt):** mỗi thẻ nhà có ảnh bìa, tên, khu vực, badge trạng thái duyệt, thanh lấp phòng, công nợ, nút “Mở nhà” → `/houses/:houseId` (hoặc trang mặc định của nhà); CTA “Thêm nhà”.
6. **Trạng thái rỗng tổng thể:** chưa có nhà → hero onboarding 3 bước (Hoàn tất hồ sơ/KYC → Tạo nhà & phòng → Thêm dịch vụ & tạo hợp đồng), CTA chính “Tạo nhà đầu tiên”.

### 4.2 Responsive & tương tác
- Desktop: grid 12 cột; KPI 4 cột; task list rộng hơn chart.
- Mobile: KPI cuộn ngang dạng thẻ snap hoặc 2 cột; task list là cards; chart đơn giản hóa nhãn.
- Hover task row tô nền nhẹ; keyboard focus ring; click cả dòng.
- Nút “Làm mới” nhỏ ở header để refetch toàn bộ dashboard có hiệu ứng spin nhẹ.

## 5. `/notifications` — thiết kế

- Header + nút “Đọc tất cả” (disable khi không có chưa đọc hoặc đang gọi).
- Tabs: **Tất cả** / **Chưa đọc** (badge đếm); danh sách nhóm theo ngày (Hôm nay, Hôm qua, Trước đó) — nếu API trả cursor thì dùng “Tải thêm”/infinite query.
- Mỗi dòng: dot xanh cho chưa đọc, icon theo loại thông báo (payment, bill, contract, maintenance, request, subscription, hệ thống), tiêu đề, nội dung, thời gian tương đối + tuyệt đối khi hover, badge loại. Click: gọi mark read (nếu chưa đọc) và điều hướng theo `relatedType/relatedId` nếu có mapping an toàn (payment → danh sách/chi tiết thanh toán, bill → hóa đơn, contract → hợp đồng, maintenance → sự cố, request → yêu cầu thuê; cần biết `houseId` — nếu payload không có, điều hướng tới danh sách tương ứng hoặc dùng nhà hiện tại).
- Dropdown chuông ở topbar: 6–8 thông báo mới nhất, nút “Xem tất cả”; click ngoài/Esc đóng; quản lý focus; trên mobile dropdown thành `Sheet` hoặc điều hướng trang.
- Empty state: “Chưa có thông báo nào.” Skeleton khi tải lần đầu.

## 6. Types & api-client

- `@repo/types`: `NotificationItem`, `NotificationListResponse`, `UnreadCountResponse`, `HouseReceivablesSummary` (nếu chưa có), `LandlordDashboardRoomSummary` (type nội bộ app cũng được).
- `@repo/api-client`: thêm `notifications.ts`; bổ sung type cho `houses`/`subscriptions` responses (dùng chung các giai đoạn sau); helper `createQueryOptions` không bắt buộc.

## 7. Tiêu chí nghiệm thu

- Dashboard hiển thị đúng khi có 0 nhà, 1 nhà, nhiều nhà; lỗi một API con không làm trắng cả trang.
- Không hiển thị số liệu bịa; phần nào thiếu nguồn dữ liệu có trạng thái “Chưa đủ dữ liệu”.
- Mọi task điều hướng được tới đúng route (route có thể chưa có trang chi tiết ở giai đoạn 03 — khi đó dùng placeholder rõ ràng, hoàn thiện theo các giai đoạn sau).
- Đánh dấu đã đọc từ dropdown/trang đều cập nhật badge; “Đọc tất cả” hoạt động; polling dừng khi tab ẩn.
- Sáng/tối, 360px, focus keyboard đạt; build/typecheck sạch.
