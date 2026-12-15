# Giai đoạn 10 — Tin đăng & Gói đăng tin cho Chủ trọ

## 1. Mục tiêu

- Chủ trọ tự tạo và quản lý tin đăng lấy nguồn từ nhà/phòng của mình: trạng thái duyệt/thanh toán/hết hạn, chỉnh sửa, ẩn/hiện, xóa, gửi duyệt.
- Mua gói đăng tin (thường/VIP, làm mới, đẩy tin) đúng luồng: chọn gói → tạo đơn → chuyển cổng thanh toán VNPay → quay lại cập nhật trạng thái tin.
- Tận dụng `listing.routes.ts` + `public.ts` (types sẵn có), `GET /me/listing-sources`, `GET /public/listing-packages`, upload purpose `listing`; quyền `listing:create/update/view`.
- Lưu ý API: **không có endpoint để chủ trọ liệt kê lịch sử đơn đăng tin** (chỉ admin có `GET /admin/orders`). Vì vậy không dựng trang `/listing-orders`; kết quả đơn hiển thị ngay sau khi tạo và trạng thái phản ánh trên tin đăng.

## 2. API & ràng buộc

### 2.1 Tin đăng
- `GET /me/listing-sources` — danh sách nguồn nhà/phòng của tôi để gắn tin (`ListingSourceHouse`, `ListingSourceRoom` trong `@repo/types/public.ts`).
- `POST /listings` — tạo tin: `houseId?`, `roomId?`, `category` (`phong_tro`/`o_ghep`/`nha_nguyen_can`/`can_ho_chung_cu`/`can_ho_mini`/`can_ho_dich_vu`), `title` (10–255), `description` (20–20000), `price`, `depositAmount?`, `area?`, `address` (3–255), `provinceName`, `districtName?`, `wardName?`, `contactName` (2–100), `contactPhone`, `amenityIds?` (tối đa theo validator), `mediaIds` (đối chiếu `createListingSchema`; nếu roomId được cung cấp thì houseId phải có theo superRefine). Upload ảnh purpose `listing`; ảnh chính có thể chọn trong danh sách ảnh.
- `GET /listings/mine` — query `status?`, `category?`, `search?`/`q?`, phân trang (`page`/`limit` hoặc theo validator `listMyListingsQuerySchema`); response danh sách `MyListing`.
- `GET /listings/:listingId` — chi tiết tin của tôi (đọc từ `getListingForViewer`; lưu ý người dùng có thể xem tin công khai qua `/public/listings/:slug`).
- `PATCH /listings/:listingId` — sửa tin (theo `updateListingSchema`, chỉ trường được phép theo trạng thái; backend có thể chặn sửa khi đang chờ duyệt/đã xuất bản tùy service → hiển thị lỗi backend và disable theo trạng thái nếu service quy định).
- `DELETE /listings/:listingId` — xóa tin (confirm nguy hiểm).
- `PATCH /listings/:listingId/visibility` — body `{ hidden: boolean }` — ẩn/hiện tin (theo trạng thái hiện tại; đối chiếu `setListingVisibility`).
- `POST /listings/:listingId/submit` — gửi duyệt (khi tin đủ điều kiện/đã thanh toán nếu quy trình yêu cầu; kiểm tra điều kiện từ service và hiển thị gợi ý).
- Trạng thái `ListingStatus`: `draft`, `pending_payment`, `pending_review`, `published`, `rejected`, `expired`, `hidden`, `canceled`; `tier`: `normal`/`vip`; `rejectReason` hiển thị khi bị từ chối.
- Trường hiển thị `MyListing`: `id`, `title`, `slug`, `category`, `price`, `depositAmount`, `area`, `address`, `provinceName`, `districtName`, `wardName`, `contactName`, `contactPhone`, `status`, `tier`, `packageId`, `publishedAt`, `expiresAt`, `rejectReason`, `viewCount`, `createdAt`, `updatedAt`.

### 2.2 Gói & đơn đăng tin
- `GET /public/listing-packages?category=` — catalog `ListingPackageCatalog`: `vatPercent`, `packages[]` (`id`, `code`, `name`, `tier`, `category`, `durationDays`, `price`, `isVip`, `boostPrice: { price, durationDays } | null`).
- `POST /listings/:listingId/orders` — body `{ packageId, type: 'new' | 'renew' | 'boost' }` (mặc định `new`); response `ListingOrderResult`: `order` (`ListingOrder`: `orderCode`, `tier`, `durationDays`, `orderType`, `boostDays`, `amount`, `vatPercent`, `vatAmount`, `totalAmount`, `status: pending/success/failed/canceled`, `provider: 'vnpay'`, `paidAt`, `expiresAt`, `createdAt`) và `paymentUrl` (`string | null`).
- Thanh toán: nếu `paymentUrl` có → điều hướng người dùng sang cổng VNPay (`window.location.assign(paymentUrl)`); sau khi quay lại ứng dụng (backend return URL xử lý IPN/return), UI refetch `GET /listings/mine` + chi tiết tin; có thể lắng nghe `visibilitychange`/`focus` để refetch khi người dùng trở lại tab. Hiển thị hướng dẫn “Sau khi thanh toán thành công, trạng thái tin sẽ tự cập nhật; nếu chưa thấy, bấm Làm mới.”
- Không tạo giao dịch tiền trực tiếp ở payment API — idempotency do luồng order/paymentUrl của backend xử lý; nếu service yêu cầu `Idempotency-Key` cho `POST /orders` thì gửi kèm (kiểm tra middleware/service khi triển khai); tránh bấm đúp bằng disable loading.

## 3. Types & api-client

- `@repo/types`: đã có trong `public.ts` (`MyListing`, `ListingPackage`, `ListingPackageCatalog`, `ListingOrder`, `ListingOrderResult`, `ListingSourceHouse`, `ListingSourceRoom`, `ListingCategory`, `ListingStatus`, `ListingTier`); bổ sung type response list phân trang và input `CreateListingInput`, `UpdateListingInput`, `CreateListingOrderInput`.
- `@repo/api-client`: mở rộng/hoàn thiện module `listing.ts` cho các hàm landlord: `listMyListings`, `getMyListing`, `createListing`, `updateListing`, `deleteListing`, `setVisibility`, `submitListing`, `createListingOrder`, `listMyListingSources`, `getListingPackages`; upload purpose `listing`.
- Query key: `["landlord","listings",filters]`, `["landlord","listing",id]`, `["landlord","listing-sources"]`, `["landlord","listing-packages",category]`.

## 4. `/listings` — Tin đăng của tôi

- Header “Tin đăng cho thuê” + CTA **Tạo tin đăng** (primary, disable/giải thích nếu thiếu quyền `listing:create` hoặc chưa có nguồn nhà/phòng).
- `StatusTabs`: **Tất cả** · **Bản nháp** (`draft`) · **Chờ thanh toán** (`pending_payment`) · **Chờ duyệt** (`pending_review`) · **Đang hiển thị** (`published`) · **Bị từ chối** (`rejected`) · **Hết hạn** (`expired`) · **Đã ẩn** (`hidden`) · **Đã hủy** (`canceled`).
- Bộ lọc: danh mục (`category`), ô tìm kiếm (map `search`/`q` theo validator), nút xóa lọc; phân trang (page/limit) hoặc “Tải thêm” theo response.
- Grid thẻ tin đăng (1 cột mobile, 2–3 cột desktop):
  - Ảnh bìa (primary image nếu có; fallback placeholder), badge `tier` VIP nổi bật góc trên (huy hiệu vàng/tím nhẹ), badge trạng thái; nếu `expired` hiển thị mờ ảnh/nhãn “Hết hạn”.
  - Tiêu đề, giá (`MoneyText`), diện tích, khu vực (`wardName, districtName, provinceName`), loại hình, `viewCount` (icon mắt), ngày đăng/hết hạn (`publishedAt`/`expiresAt`) hiển thị tương đối + tooltip tuyệt đối.
  - Nếu `rejected`: callout lý do (`rejectReason`) ngắn gọn.
  - Hành động theo trạng thái (chỉ hiện hợp lệ + theo quyền `listing:update`):
    - `draft`: Sửa · Gửi duyệt · Xóa.
    - `pending_payment`: Thanh toán (mở sheet chọn gói/tiếp tục thanh toán) · Sửa (nếu backend cho phép) · Xóa.
    - `pending_review`: Xem · (rút/hủy nếu backend hỗ trợ qua PATCH/DELETE — chỉ hiện khi biết chắc).
    - `published`: Sửa · Ẩn (`visibility hidden=true`) · Làm mới/Gia hạn · Đẩy tin (`boost`) · Xem tin công khai (mở URL tenant/public nếu có `VITE_PUBLIC_URL` hoặc `/public/listings/:slug` tuỳ cấu hình; dùng `slug`).
    - `rejected`: Sửa · Gửi duyệt lại · Xóa.
    - `hidden`: Hiện lại (`hidden=false`) · Sửa · Xóa.
    - `expired`: Gia hạn (đơn `renew`) · Xóa.
    - `canceled`: Xem · Xóa (nếu cho phép).
  - Menu “...” gom hành động phụ để thẻ gọn.
- Empty state: chưa có tin → hướng dẫn “Tạo tin từ phòng trống của bạn” + CTA tạo tin; nếu chưa có nhà/phòng → CTA dẫn tới `/houses`.

## 5. Tạo / Sửa tin đăng — `/listings/new`, `/listings/:listingId/edit`

### 5.1 Bố cục
- Form dài chia **3 bước** (desktop hiển thị stepper ngang; mobile là từng bước có nút Quay lại/Tiếp tục; dữ liệu giữ trong form state khi chuyển bước) hoặc form theo section nếu sửa:
  1. **Nguồn & loại tin:** chọn nhà (từ `/me/listing-sources`, lọc theo nhà hiện tại nếu đang ở context nhà), chọn phòng (tùy chọn — nếu chọn phòng, tự động điền tiền thuê/tiền cọc/diện tích từ nguồn nếu dữ liệu nguồn có và cho phép sửa; hiển thị gợi ý nguồn); chọn loại hình (`category`) bằng các thẻ chọn có mô tả ngắn.
  2. **Nội dung & vị trí:** tiêu đề (đếm ký tự 10–255), mô tả (20–20000, textarea lớn có đếm), giá thuê + tiền cọc (input tiền VND → chuỗi decimal), diện tích (số thập phân, đơn vị m²), địa chỉ (`address`), tỉnh/thành + phường/xã từ `/public/regions` (hoặc cho phép nhập tay nếu validator cho phép; ưu tiên chọn từ regions để đúng dữ liệu), tiện ích chọn nhiều từ `/public/amenities`; thông tin liên hệ (`contactName`, `contactPhone`).
  3. **Hình ảnh & xem trước:** upload ảnh purpose `listing` (tối đa theo validator, kéo thả/nút chọn nhiều, preview grid, chọn ảnh chính, xóa, sắp xếp nếu API hỗ trợ thứ tự); thẻ **Xem trước** hiển thị như tin công khai (ảnh, tiêu đề, giá, địa chỉ, mô tả, liên hệ); checkbox xác nhận thông tin đúng.
- Nút lưu: “Lưu nháp” (tạo/cập nhật không gửi duyệt) và “Lưu & gửi duyệt” (nếu luồng cho phép submit ngay sau lưu; nếu submit yêu cầu thanh toán trước, hiển thị thông báo và mở luồng chọn gói sau khi lưu).
- Sửa tin: prefill toàn bộ dữ liệu từ `GET /listings/:listingId`; nếu trạng thái không cho sửa, chuyển chế độ xem chỉ đọc kèm giải thích; validate giống tạo mới.
- Rời trang khi form dirty: cảnh báo xác nhận (dùng blocker của router nếu khả dụng hoặc beforeunload).

### 5.2 Luồng thanh toán & gửi duyệt
- Sau khi lưu nháp thành công ở trạng thái cần thanh toán (`pending_payment`) hoặc khi người dùng bấm “Thanh toán/Gia hạn/Đẩy tin”: mở `Sheet`/trang **Chọn gói đăng tin**:
  - Gọi `GET /public/listing-packages?category=...` (theo danh mục tin); hiển thị thẻ từng gói: tên, thời hạn (`durationDays` ngày), giá (`price`), nhãn VIP nếu `isVip`, mô tả quyền lợi suy từ dữ liệu (duration, tier, boost); tổng thanh toán kèm VAT (`vatPercent` từ catalog; tính hiển thị bằng decimal helper hoặc hiển thị rõ cách tính “Giá + VAT x%”), giá trị cuối hiển thị.
  - Đối với tin đã xuất bản/hết hạn: hiển thị thêm tùy chọn **Đẩy tin (boost)** nếu gói có `boostPrice` (`boostDays`, giá) → chọn loại đơn `boost`; hiển thị khác biệt giữa `renew` (gia hạn) và `boost`.
  - Nút “Thanh toán qua VNPay” → gọi `POST /listings/:listingId/orders` với `{ packageId, type }`; loading chống double; nếu trả `paymentUrl` → thông báo ngắn “Đang chuyển tới cổng thanh toán…” rồi `window.location.assign(paymentUrl)`. Nếu `paymentUrl` null (ví dụ đơn 0đ/đã xử lý) → hiển thị kết quả đơn và refetch tin.
  - Modal/trang **Kết quả đơn**: mã đơn (`orderCode`), gói, số tiền, trạng thái; nếu người dùng quay lại mà đơn còn `pending` → hướng dẫn kiểm tra thanh toán và nút “Kiểm tra lại” (refetch tin + nếu có thể lấy lại order? không có GET order cho landlord — hiển thị trạng thái tin; nếu tin vẫn `pending_payment` thì cho phép thử thanh toán lại bằng cách tạo đơn mới sau khi xác nhận không thành công, hoặc chờ backend cập nhật).
- `POST /listings/:listingId/submit`: nút “Gửi duyệt” hiển thị khi tin ở trạng thái cho phép; xác nhận; thành công chuyển `pending_review` và hiển thị thông báo chờ admin duyệt.

## 6. `/listing-packages` — Gói đăng tin (tham khảo)

- Trang đọc catalog: tiêu đề “Gói đăng tin”, mô tả ngắn; lọc theo loại hình (`category`) hoặc Tất cả; grid thẻ gói: tên, thời hạn, giá (`MoneyText`), badge VIP, giá trị đẩy tin nếu có (`boostPrice`), ghi chú VAT (`vatPercent` từ catalog). Không có nút mua trực tiếp ở đây (mua gắn với tin cụ thể); CTA “Tạo tin để chọn gói” dẫn `/listings/new`.
- Empty/error state; skeleton; responsive.

## 7. Thành phần mới

- `ListingStatusBadge` (mapping 8 trạng thái), `ListingCard`, `ListingFilters`, `ListingWizard`, `ListingForm`, `ListingSourcePicker`, `ListingImageManager` (tận dụng pattern `ImageManager` từ giai đoạn 04), `ListingPreviewCard`, `PackagePickerSheet`, `PackageCard`, `ListingOrderResultDialog`, `CategoryPicker`.
- Tận dụng `MoneyText`, `StatusTabs`, `Sheet`, `Modal`, `ConfirmDialog`, `FileUploadField`, `RegionSelect`, `AmenityPicker`, `EmptyState`.

## 8. Tiêu chí nghiệm thu

- Tạo tin từ nguồn nhà/phòng: nguồn hiển thị đúng; nếu chọn roomId mà thiếu houseId, form tự gắn houseId từ room để tránh lỗi validator.
- Validate đúng giới hạn tiêu đề/mô tả/giá/ảnh; tiền gửi chuỗi decimal; lỗi backend map đúng trường; ảnh upload hiển thị và lưu khi tạo/sửa.
- Trạng thái tin hiển thị và hành động đúng theo trạng thái + quyền; rejected hiển thị lý do; ẩn/hiện, xóa, gửi duyệt hoạt động và refetch đúng.
- Chọn gói tạo đơn thành công; có `paymentUrl` thì chuyển hướng VNPay; quay lại trang tin refetch theo focus; không tạo đơn trùng khi bấm đúp.
- Không dựng trang lịch sử đơn giả; không gọi API không tồn tại.
- Mobile 360px, sáng/tối, focus modal/sheet, dirty-form guard; build/typecheck sạch.
