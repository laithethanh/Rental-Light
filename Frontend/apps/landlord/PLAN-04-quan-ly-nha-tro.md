# Giai đoạn 04 — Quản lý nhà trọ, phòng, dịch vụ, tài sản & ảnh

## 1. Mục tiêu

- Biến `/houses` thành nơi quản lý danh mục bất động sản trực quan: thẻ nhà trọ, trạng thái duyệt/ẩn, tỷ lệ phòng, hành động nhanh.
- Trang chi tiết nhà `/houses/:houseId` là workspace cho mọi cấu hình nền: thông tin nhà, phòng, dịch vụ & lịch sử giá, tài sản phòng, ảnh, cài đặt thanh toán.
- Tận dụng API `landlordProperty.routes.ts`, catalog `/public/amenities`, `/public/regions`, upload purpose `house`, `room`.
- Phản ánh đúng điều kiện gói quản lý (nhà bị khóa thì chặn hành động ghi và giải thích) và quyền `house:view/create/update`, `room:view/manage`, `service:view/manage`.

## 2. API & ràng buộc

### 2.1 Nhà trọ
- `GET /landlord/houses` — query: `page`, `limit`, `search`, `listingStatus`, `provinceName` (đọc validator để xác nhận đầy đủ); response phân trang.
- `POST /landlord/houses` — tạo nhà: tên, slug (`^[a-z0-9]+(?:-[a-z0-9]+)*$`), địa chỉ, phường/quận/tỉnh (lấy từ `/public/regions`), mô tả, loại hình, diện tích, tiện ích, ảnh...
- `GET /landlord/houses/:houseId`, `PATCH /landlord/houses/:houseId`, `DELETE /landlord/houses/:houseId`.
- `PATCH /landlord/houses/:houseId/payment-settings` — cấu hình thanh toán (đọc validator `updateHousePaymentSettingsSchema`/service để biết trường: tài khoản ngân hàng, QR, nội dung chuyển khoản...).
- `POST /landlord/houses/:houseId/submit-review` (tương đương `.../submit`) — gửi duyệt; `POST .../hide`, `POST .../unhide`, `PATCH .../visibility` — ẩn/hiện.
- Ảnh nhà: `POST .../images`, `PUT .../images/:imageId/primary`, `PATCH .../images/:imageId` (sortOrder?), `DELETE .../images/:imageId`; upload purpose `house`.
- `GET /landlord/houses/:houseId/amenities` — tiện ích của nhà (khác với danh mục chuẩn).
- Trạng thái `houses.listingStatus`: `draft` → `pending_review` (chủ gửi) → `published`/`rejected` (admin); `rejected` → `pending_review`; `published` ↔ `hidden`. UI phải hiển thị rõ và chỉ cho hành động hợp lệ theo trạng thái hiện tại; 409 sẽ được xử lý bằng thông báo + refetch.

### 2.2 Phòng & tài sản
- `GET /landlord/houses/:houseId/rooms` — danh sách phòng theo nhà (có thể có query filter/sort theo validator).
- `POST /landlord/houses/:houseId/rooms` — tạo phòng: số phòng, tầng, diện tích, giá thuê, tiền cọc, số người tối đa, mô tả, tiện ích, ảnh...
- `GET /landlord/rooms/:roomId`, `PATCH /landlord/rooms/:roomId`, `PATCH /landlord/rooms/:roomId/status`, `DELETE /landlord/rooms/:roomId`.
- Trạng thái phòng: `available`, `reserved`, `partially_rented`, `full`, `maintenance`. Không cho đổi trạng thái thủ công nếu backend từ chối (ví dụ đang có hợp đồng/cọc); ẩn/disable kèm tooltip lý do; lỗi backend hiển thị rõ.
- Ảnh phòng: `POST /landlord/rooms/:roomId/images`, `PUT .../images/:imageId/primary`, `PATCH .../images/:imageId`, `DELETE .../images/:imageId`; upload purpose `room`.
- Tiện ích phòng: `PUT /landlord/rooms/:roomId/amenities` (gửi danh sách id).
- Tài sản phòng: `GET/POST /landlord/rooms/:roomId/assets`, `PATCH/DELETE /landlord/rooms/:roomId/assets/:assetId`; trường `name`, số lượng, tình trạng `good/damaged/needs_repair/missing`, ghi chú, ảnh (nếu validator cho phép).
- Dịch vụ gán cho phòng: `GET/POST/PUT /landlord/rooms/:roomId/services`, `PATCH/DELETE /landlord/rooms/:roomId/services/:serviceId` (dịch vụ có thể override đơn giá/cách tính theo phòng nếu validator hỗ trợ).

### 2.3 Dịch vụ & lịch sử giá
- `GET/POST /landlord/houses/:houseId/services` — dịch vụ theo nhà.
- `GET/PATCH/DELETE /landlord/services/:serviceId`.
- `GET/POST /landlord/services/:serviceId/price-history`.
- Loại tính: `meter` (theo chỉ số), `per_person`, `per_room`, `per_quantity`; đơn giá tiền gửi dạng chuỗi decimal (vd `"3500.00"`), không dùng float.

### 2.4 Catalog
- `GET /public/amenities` — danh mục tiện ích chuẩn (id, tên, icon).
- `GET /public/regions` — tỉnh/phường để chọn địa chỉ.

## 3. Types & api-client

- `@repo/types`: `HouseListItem`, `HouseDetail`, `HousePaymentSettings`, `Room`, `RoomListItem`, `RoomAsset`, `Service`, `ServicePriceHistoryItem`, `HouseImage`, `RoomImage`, enums tương ứng (`RoomStatus`, `ServiceCalcType`, `AssetCondition`).
- `@repo/api-client`: module `landlord-property.ts` gom house/room/service/asset/image; sửa `upload.ts` hỗ trợ purpose `house`/`room`; helper query string.
- Query key: `["landlord","houses", params]`, `["landlord","house", houseId]`, `["landlord","house", houseId,"rooms"]`, `["landlord","room", roomId]`, `["landlord","house", houseId,"services"]`, `["landlord","service", serviceId,"price-history"]`.

## 4. `/houses` — danh sách nhà trọ

- Header: tiêu đề “Nhà trọ của tôi”, mô tả ngắn, CTA “Thêm nhà trọ”.
- Toolbar: ô tìm kiếm (debounce, map `search`), bộ lọc `listingStatus` dạng select/segmented (Tất cả, Bản nháp, Chờ duyệt, Đang hiển thị, Bị từ chối, Đã ẩn), lọc tỉnh/thành nếu cần; nút xóa lọc; hiển thị tổng số.
- Grid thẻ nhà (1/2/3 cột theo breakpoint):
  - Ảnh bìa (primary image; fallback placeholder có icon nhà), badge trạng thái duyệt/ẩn góc trên, menu “...” (Sửa, Gửi duyệt, Ẩn/Hiện, Xem).
  - Tên nhà, địa chỉ rút gọn, badge loại hình, số phòng (nếu có từ API list; nếu không có, lấy ở trang chi tiết hoặc hiển thị “—” tránh gọi N+1).
  - Chân thẻ: button “Mở nhà” nổi bật; nếu `rejected` hiển thị lý do từ chối (nếu có trong response) bằng callout ngắn.
- Empty state: chưa có nhà → minh họa + 3 gợi ý chuẩn bị + CTA “Tạo nhà đầu tiên”.
- Phân trang dùng `Pagination` từ `@repo/ui` (page/limit) dựa trên response phân trang; giữ filter trong URL query string để quay lại không mất trạng thái.
- Tạo nhà: chuyển tới `/houses/new` hoặc mở modal lớn/trang riêng. Trang riêng dễ mở rộng: **form nhiều section** (Thông tin cơ bản; Địa chỉ; Mô tả & tiện ích; Ảnh). Ở trạng thái tạo mới, ảnh có thể upload ngay sau khi tạo thành công hoặc upload trước rồi gắn sau (theo API hiện có: ảnh house cần houseId nên tạo nhà trước rồi ở trang chi tiết upload; ghi rõ UX: tạo nhà → chuyển tới trang chi tiết tab Tổng quan với gợi ý thêm ảnh/phòng).
- Sửa nhà: cùng form, prefill; chỉ gửi field dirty; slug có thể tự sinh từ tên nếu backend không yêu cầu, vẫn cho phép sửa và validate regex.

## 5. `/houses/:houseId` — workspace nhà

### 5.1 Header chung
- Breadcrumb `Nhà trọ / {tên nhà}`; tên nhà, địa chỉ, `StatusBadge` trạng thái; action chính tùy trạng thái: Gửi duyệt / Ẩn / Hiện / Sửa; menu phụ “Xóa nhà” (confirm nguy hiểm, giải thích hệ quả, chỉ khi backend cho phép).
- Banner gói quản lý: dùng `GET /landlord/subscriptions/:houseId` (hoặc từ list) — nếu `warning` hiển thị nhắc hạn; nếu `locked` hiển thị callout đỏ “Gói quản lý đã bị khóa — các thao tác tạo/sửa bị tạm chặn” kèm CTA tới `/subscription`; disable nút ghi tương ứng.
- Banner trạng thái duyệt: `draft` gợi ý hoàn thiện rồi gửi duyệt; `pending_review` thông báo đang chờ admin; `rejected` hiển thị lý do + CTA gửi duyệt lại sau khi sửa.
- Tabs (query param `?tab=`): **Tổng quan** · **Phòng** · **Dịch vụ** · **Tài sản** · **Ảnh** · **Cài đặt**. Trên mobile tab cuộn ngang.

### 5.2 Tab Tổng quan
- Thẻ tóm tắt: tổng phòng theo trạng thái, dịch vụ đang cấu hình, số ảnh, cấu hình thanh toán hiện tại; nút nhanh “Thêm phòng”, “Thêm dịch vụ”, “Gửi duyệt”.
- Form thông tin nhà (hoặc nút Sửa mở form) + checklist hoàn thiện tin nhà (ảnh bìa, mô tả, tiện ích, cấu hình thanh toán) trước khi gửi duyệt.
- Tiện ích nhà: chip tiện ích đang gắn (từ `houses/:houseId/amenities`), cho phép chọn từ `/public/amenities` nếu endpoint cập nhật nhà nhận danh sách `amenityIds`.

### 5.3 Tab Phòng
- Chế độ xem: nhóm theo tầng (nếu có `floor`), mỗi phòng là thẻ nhỏ: số phòng, tầng, giá thuê, cọc, số người `current/max`, badge trạng thái màu tương ứng, thumbnail ảnh. Có thể chuyển sang bảng compact trên desktop; trên mobile luôn card.
- Toolbar: tìm phòng, lọc trạng thái, nút “Thêm phòng”.
- Tạo/sửa phòng: modal lớn hoặc `Sheet`/trang con `/rooms/:roomId`. Trang chi tiết phòng (`/houses/:houseId/rooms/:roomId` hoặc drawer) gồm tabs/nhóm:
  - Thông tin cơ bản (số phòng, tầng, diện tích, giá, cọc, max người, mô tả) + đổi trạng thái (cảnh báo nếu đang có cọc/hợp đồng; disable trạng thái không nên set tay nếu backend quy định).
  - Ảnh phòng: grid ảnh, đặt ảnh chính, sửa thứ tự/gắn nhãn nếu API hỗ trợ, xóa có confirm.
  - Tiện ích phòng: chọn nhiều chip từ danh mục amenities, lưu gửi mảng id.
  - Tài sản: bảng/danh sách tài sản (tên, số lượng, tình trạng badge, ghi chú); modal thêm/sửa; xóa confirm. Tình trạng dùng nhãn tiếng Việt: Tốt / Hư hỏng / Cần sửa / Mất.
  - Dịch vụ của phòng: danh sách dịch vụ nhà đang gán cho phòng, bật/tắt/chọn dịch vụ, override đơn giá/cách tính nếu validator cho phép; thông báo dịch vụ được tính vào hóa đơn tháng.
- Xóa phòng: confirm nguy hiểm; nếu 409 (đang có dữ liệu liên quan) hiển thị lý do từ backend.

### 5.4 Tab Dịch vụ
- Danh sách dịch vụ nhà: tên, loại tính (badge diễn giải: Theo chỉ số / Theo người / Theo phòng / Theo số lượng), đơn giá (MoneyText), trạng thái hoạt động nếu có, nút Sửa, Xem lịch sử giá, Xóa.
- Tạo/sửa dịch vụ trong modal: tên, loại tính, đơn giá (input số/thập phân, hiển thị định dạng VND và gửi chuỗi decimal), mô tả, các trường đặc thù nếu validator yêu cầu (ví dụ miễn phí/ngưỡng, đơn vị).
- Lịch sử giá: `Sheet`/trang con với danh sách thay đổi theo thời gian (giá cũ → mới, ngày hiệu lực, lý do nếu có) + form thêm mốc giá mới (`POST /landlord/services/:serviceId/price-history`), validate ngày hiệu lực và giá.
- Gán dịch vụ cho phòng có thể thực hiện từ tab Phòng hoặc nút “Gán cho phòng” (chọn nhiều phòng nếu backend hỗ trợ PUT từng phòng — nếu chỉ PUT từng phòng thì gọi tuần tự và hiển thị tiến trình).

### 5.5 Tab Tài sản
- Xem tổng hợp tài sản toàn nhà (gom từ từng phòng) để dễ kiểm kê; lọc theo phòng/tình trạng; nút thêm tài sản chọn phòng trước; cùng modal CRUD như trong chi tiết phòng. Nếu số phòng nhiều, fetch assets theo từng phòng khi tab mở, có skeleton từng dòng.

### 5.6 Tab Ảnh
- Grid ảnh nhà: kéo/thứ tự (hoặc nút lên/xuống gọi PATCH sortOrder), badge “Ảnh chính”, nút đặt chính, xóa confirm. Upload nhiều ảnh qua `FileUploadField` (purpose `house`), hiển thị tiến trình từng ảnh, nén/giới hạn kích thước theo backend upload (kiểm tra giới hạn ở `upload.validator`/service; hiển thị lỗi rõ nếu vượt).
- Empty state: hướng dẫn ảnh bìa nên chụp toàn cảnh, ánh sáng tốt.

### 5.7 Tab Cài đặt
- Form cấu hình thanh toán nhà (`PATCH .../payment-settings`): chọn tài khoản ngân hàng mặc định/đang dùng (từ `/me/bank-accounts`), QR nếu cần, nội dung chuyển khoản/mẫu mã thanh toán tùy validator; preview thẻ “Thông tin chuyển khoản” để chủ trọ hình dung khách nhận gì; cảnh báo nếu chưa có tài khoản ngân hàng active → link `/bank-accounts`.
- Khu vực nguy hiểm: ẩn/xóa nhà (theo quyền/trạng thái); confirm mạnh.

## 6. Thành phần mới

- `HouseCard`, `HouseStatusBadge` (dùng `StatusBadge` + mapping), `HouseForm`, `RoomCard`, `RoomForm`, `RoomDetailSheet/Page`, `AssetList`, `ServiceForm`, `PriceHistorySheet`, `ImageManager` (dùng chung nhà/phòng), `AmenityPicker`, `RegionSelect` (tỉnh → phường), `PaymentSettingsForm`.
- Token: badge trạng thái phòng dùng màu semantic hiện có; ảnh cover overlay gradient nhẹ để badge/tiêu đề dễ đọc.

## 7. Tiêu chí nghiệm thu

- Tạo nhà → thấy trong danh sách; sửa, gửi duyệt, ẩn/hiện cập nhật đúng badge và phản ánh sau refetch/invalidate.
- Tạo phòng, sửa, đổi trạng thái, gán tiện ích/dịch vụ/tài sản, CRUD ảnh đều hoạt động; lỗi 409/400 hiển thị rõ và dữ liệu được refetch.
- Mọi hành động ghi bị chặn/disable đúng khi thiếu quyền hoặc gói quản lý bị khóa, kèm giải thích.
- Chọn địa chỉ lấy từ `/public/regions`; slug/giá tiền validate đúng; tiền gửi dạng chuỗi decimal.
- Mobile 360px: grid thẻ 1 cột, tab cuộn ngang, form không tràn; keyboard/focus tốt; sáng/tối đúng.
- Build/typecheck sạch.
