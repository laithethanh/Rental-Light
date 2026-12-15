# Giai đoạn 06 — Hợp đồng thuê, người ở & bàn giao tài sản

## 1. Mục tiêu

- Quản lý vòng đời hợp đồng thuê: tạo nháp → gửi ký → tải bản ký → kích hoạt → gia hạn/đổi giá → kết thúc/chấm dứt → thanh lý, theo đúng máy trạng thái.
- Quản lý người ở trong hợp đồng (thông tin, CCCD, trạng thái tạm trú) và biên bản bàn giao vào/ra kèm tài sản & ảnh.
- Trực quan hóa tiến trình trạng thái, điều khoản tiền thuê/cọc, lịch sử thay đổi giá thuê và liên kết sang hóa đơn/cọc/quyết toán.
- Tận dụng `contract.routes.ts`; quyền `contract:view/manage`; upload purpose `contract_pdf`, `handover`; chặn hành động ghi khi gói quản lý khóa.

## 2. API & ràng buộc

### 2.1 Hợp đồng
- `GET /contracts` — danh sách (nhà/trạng thái/cursor/limit/search theo validator; mapper đọc `contract.controller.ts`/service để biết filter hỗ trợ).
- `POST /houses/:houseId/contracts` — tạo hợp đồng (nháp): chọn phòng, khách thuê (`tenantId`/thông tin), `startDate`, `endDate?`, `monthlyRent`, `depositAmount`, `paymentCycle`, `paymentDueDay`, `noticeDays`, ghi chú, người đại diện... (đối chiếu `createContractSchema`).
- `GET /contracts/:contractId`, `PATCH /contracts/:contractId` — xem/sửa (chỉ trạng thái cho phép, thường `draft`; nếu backend chặn sửa khi đã ký/gửi ký thì UI disable và nêu lý do).
- `POST /contracts/:contractId/send-for-signature` (`draft` → `pending_signature`).
- `POST /contracts/:contractId/upload-signed` — đính kèm PDF đã ký (`contractPdfMediaId`, purpose `contract_pdf`); theo validator có thể kèm thông tin ngày ký.
- `POST /contracts/:contractId/activate` (`pending_signature` → `active`; điều kiện cọc/thanh toán theo service; lỗi nghiệp vụ hiển thị rõ).
- `POST /contracts/:contractId/cancel` (`draft`/`pending_signature` → `terminated`, kèm lý do nếu validator yêu cầu).
- `POST /contracts/:contractId/finish` (`active` → `finished`), `POST /contracts/:contractId/terminate` (`active` → `terminated`, lý do), `POST /contracts/:contractId/liquidate` (`terminated`/`finished` → `liquidated`; có thể yêu cầu quyết toán trước — đọc service/validator).
- `POST /contracts/:contractId/extend` — gia hạn `endDate` mới (và điều khoản nếu có).
- `GET/POST /contracts/:contractId/rent-changes` — lịch sử đổi giá thuê: `newRent` (chuỗi decimal), `effectiveFrom`, `reason`.
- Trạng thái hợp lệ: `draft` → `pending_signature` → `active` → `finished` → `liquidated`; `draft`/`pending_signature` → `terminated`; `active` → `terminated` → `liquidated`.
- Ràng buộc unique backend (`uq_contract_one_open_per_room`) sẽ trả 409 khi phòng đã có hợp đồng mở → thông báo “Phòng đã có hợp đồng đang mở” + refetch.

### 2.2 Người ở
- `GET /contracts/:contractId/occupants` — danh sách người ở.
- `POST /contracts/:contractId/occupants` — thêm: `fullName`, `phone`, `idCardNumber`, `dateOfBirth`, `gender`, `hometown`, `permanentAddress`, `idCardFrontMediaId`, `idCardBackMediaId`, `isRepresentative`, `moveInDate`, `residenceStatus`, `residenceRegisteredAt` (validator đối chiếu).
- `PATCH /contracts/:contractId/occupants/:occupantId` — sửa thông tin.
- `POST /contracts/:contractId/occupants/:occupantId/move-out` — đánh dấu đã chuyển đi (`moveOutDate` nếu validator nhận).
- `PATCH /contracts/:contractId/occupants/:occupantId/residence` — cập nhật tạm trú: `residenceStatus` (`not_registered`/`registered`/`expired`), `residenceRegisteredAt`.
- Hành động chỉ khi phù hợp trạng thái hợp đồng (backend kiểm tra; UI ẩn/disable khi hợp đồng đã kết thúc/thanh lý).

### 2.3 Bàn giao
- `GET /contracts/:contractId/handovers` — danh sách biên bản (`type`: `move_in` / `move_out`), kèm items (tên tài sản, tình trạng `good/damaged/needs_repair/missing`, ghi chú, ảnh).
- `POST /contracts/:contractId/handovers` — tạo biên bản: `type`, `handoverAt`, `note`, danh sách items (`roomAssetId?`, `itemName`, `conditionStatus`, `note`, `photoMediaId?`) theo validator.
- `POST /handovers/:handoverId/sign` — ghi nhận bên ký (khách/chủ trọ) theo validator; hiển thị trạng thái ký `tenantSignedAt`/`landlordSignedAt`.
- Upload ảnh hiện trường với purpose `handover`.

## 3. Types & api-client

- `@repo/types`: `ContractListItem`, `ContractDetail`, `ContractStatus`, `ContractInput`, `ContractOccupant`, `ContractRentChange`, `HandoverRecord`, `HandoverItem`, `HandoverType`, `ResidenceStatus`, các input tương ứng.
- `@repo/api-client`: module `contracts.ts` (danh sách, chi tiết, CRUD, chuyển trạng thái, gia hạn, đổi giá, occupants, handovers). Không cần idempotency trừ khi service yêu cầu (không tạo payment ở đây).
- Query key: `["landlord","contracts",filters]`, `["landlord","contract",contractId]`, `...,"occupants"`, `...,"rent-changes"`, `...,"handovers"`; mutation invalidate chi tiết + danh sách + phòng/cọc liên quan (nếu có).

## 4. `/contracts` — Danh sách hợp đồng

- Header “Hợp đồng thuê” + CTA **Tạo hợp đồng** (mở wizard hoặc `/contracts/new`).
- `StatusTabs`: **Tất cả**, **Nháp**, **Chờ ký**, **Đang hiệu lực**, **Đã kết thúc**, **Đã chấm dứt**, **Đã thanh lý**; badge đếm nếu backend trả tổng theo trạng thái (nếu không, ẩn badge để tránh số sai).
- Bộ lọc nhà (nếu trang toàn cục), tìm kiếm mã hợp đồng/tên khách/số phòng nếu API hỗ trợ `search`; nếu không, chỉ tìm client trên trang hiện tại và ghi chú rõ.
- Mỗi dòng/card hợp đồng:
  - Mã hợp đồng, badge trạng thái, tên khách thuê, phòng + nhà.
  - Tiền thuê/tháng (`MoneyText`), tiền cọc, kỳ thanh toán (`paymentCycle` tháng) + ngày đến hạn (`paymentDueDay`), thời hạn `startDate → endDate` (nếu `endDate` gần/đã qua, hiển thị cảnh báo nhỏ).
  - Hành động nhanh theo trạng thái: `draft` → Gửi ký; `pending_signature` → Tải bản ký/Kích hoạt; `active` → Xem; menu “...”.
- Phân trang cursor “Tải thêm”; skeleton; empty state CTA tạo hợp đồng (chú thích cần phòng trống và khách đã có cọc/đặt phòng tùy luồng).
- Trên mobile: card thay bảng; các con số quan trọng xếp 2 dòng.

## 5. Tạo / Sửa hợp đồng — Wizard

- **Bước 1 — Chọn phòng & khách:** chọn nhà (mặc định nhà hiện tại), chọn phòng từ danh sách phòng khả dụng (hiển thị trạng thái; disable phòng đang có hợp đồng mở — phụ thuộc dữ liệu phòng), chọn khách thuê (nhập userId/email/SĐT tìm kiếm nếu API hỗ trợ, hoặc trường chọn khách từ dữ liệu sẵn có; nếu backend yêu cầu `tenantId` cụ thể, cung cấp ô tìm theo SĐT/email qua API phù hợp — kiểm tra `createContractSchema`; trường hợp không có API tìm user, cho phép nhập `tenantId` kèm hướng dẫn hoặc lấy từ yêu cầu thuê/cọc đã xác nhận qua nút “Tạo từ cọc/khách đã xác nhận” nếu backend cho phép).
  - Hiển thị gợi ý: nếu phòng đang có cọc `held` cho khách này, nối thông tin cọc vào form nếu API hỗ trợ (cọc `converted` khi hợp đồng hiệu lực do backend xử lý).
- **Bước 2 — Điều khoản:** `startDate`, `endDate` (có thể để trống nếu hợp đồng không thời hạn theo validator), `monthlyRent`, `depositAmount`, `paymentCycle` (tháng), `paymentDueDay` (1–31 theo validator), `noticeDays`, ghi chú. Input tiền định dạng VND; validate số dương, chuỗi decimal; hiển thị tóm tắt tiền sẽ thu mỗi kỳ.
- **Bước 3 — Xem lại:** tóm tắt dạng thẻ (phòng, khách, thời hạn, tiền, kỳ hạn) + checkbox xác nhận thông tin; nút “Tạo hợp đồng (nháp)”.
- Sửa: cùng form gộp bước (không wizard) cho gọn; chỉ cho sửa trường backend cho phép ở trạng thái hiện tại; thông báo nếu chuyển sang chế độ chỉ xem.
- Lỗi backend theo trường hiển thị cạnh input; cuộn tới lỗi đầu tiên.

## 6. `/contracts/:contractId` — Chi tiết hợp đồng

### 6.1 Header
- Breadcrumb, mã hợp đồng + badge trạng thái; tên khách, phòng/nhà; nút hành động chính theo trạng thái:
  - `draft`: Sửa · Gửi ký · Hủy hợp đồng.
  - `pending_signature`: Tải bản đã ký · Kích hoạt · Hủy.
  - `active`: Ghi nhận kết thúc · Chấm dứt · Gia hạn · Đổi giá thuê (trong tab liên quan cũng có).
  - `finished`: Thanh lý (nếu đủ điều kiện) · xem quyết toán.
  - `terminated`: Thanh lý (dẫn tới quyết toán nếu chưa có) · xem quyết toán.
  - `liquidated`: chỉ xem.
- Menu “...” gom hành động ít dùng; mọi hành động phá hủy (hủy/chấm dứt/thanh lý/kết thúc) mở modal xác nhận, với trường lý do nếu validator yêu cầu; cảnh báo hệ quả (phòng, cọc, hóa đơn).
- Banner gói quản lý khóa → disable hành động ghi kèm link `/subscription`; banner hợp đồng đã kết thúc/đã thanh lý.
- Tabs: **Tổng quan** · **Người ở** · **Bàn giao** · **Điều chỉnh giá** · **Tài chính** (liên kết tóm tắt hóa đơn/cọc/quyết toán; dữ liệu chi tiết thuộc giai đoạn 05/07/09).

### 6.2 Tab Tổng quan
- Stepper trạng thái ngang (Nháp → Chờ ký → Hiệu lực → Kết thúc → Thanh lý; nhánh Chấm dứt) với mốc thời gian nếu có (`signedAt`, `terminatedAt`).
- Thẻ thông tin: phòng/nhà, khách thuê (tên/SĐT), thời hạn + đếm ngày còn lại (nhắc nếu sắp hết theo `noticeDays`), tiền thuê, cọc, kỳ thanh toán/ngày đến hạn, ngày thông báo (`noticeDays`), ghi chú.
- Tệp hợp đồng: nếu có `contractPdfMediaId`, hiển thị thẻ tệp với nút “Xem PDF” (mở signed URL trong tab mới/trình xem) và “Tải xuống”; nếu chưa có, CTA tải bản ký ở trạng thái phù hợp.
- Nút sửa thông tin (nếu cho phép) mở form.

### 6.3 Tab Người ở
- Danh sách thẻ người ở: avatar chữ cái, họ tên, badge “Người đại diện” nếu có, SĐT, CCCD (che bớt khi hiển thị? hiển thị đầy đủ trong trang chi tiết quản trị nội bộ nhưng không log), ngày sinh, giới tính, quê quán, địa chỉ thường trú, ngày vào ở, trạng thái tạm trú (badge: Chưa đăng ký / Đã đăng ký / Hết hạn) + ngày đăng ký, ngày chuyển đi nếu có; ảnh CCCD 2 mặt xem qua `ImageViewer`.
- Hành động: Thêm người ở · Sửa · Cập nhật tạm trú · Ghi nhận chuyển đi (confirm).
- Modal thêm/sửa: chia nhóm “Thông tin cá nhân”, “Giấy tờ & ảnh”, “Lưu trú”; upload ảnh purpose `kyc`; validate CCCD 9/12 số, ngày hợp lệ, SĐT; cho phép để trống trường không bắt buộc theo validator.
- Modal tạm trú: radio/segmented trạng thái + date picker ngày đăng ký (bắt buộc khi `registered` nếu validator yêu cầu).
- Empty state: “Chưa có người ở nào — thêm người đại diện và các thành viên cùng thuê.”

### 6.4 Tab Bàn giao
- Hai nhóm **Bàn giao vào (move_in)** / **Bàn giao ra (move_out)**; mỗi biên bản là card: thời điểm bàn giao, ghi chú, trạng thái ký (Khách: đã/chưa ký + thời điểm; Chủ trọ: đã/chưa ký), bảng items: tên tài sản, tình trạng badge, ghi chú, thumbnail ảnh (mở `ImageViewer`).
- Nút **Tạo biên bản** mở modal lớn/`Sheet`:
  - Chọn loại (`move_in`/`move_out`), thời điểm, ghi chú chung.
  - Danh sách item lấy gợi ý từ tài sản phòng (`GET /landlord/rooms/:roomId/assets`) — nút “Thêm từ tài sản phòng” sao chép tên/tình trạng; cho phép thêm dòng tự do (`itemName`, `conditionStatus`, `note`, ảnh purpose `handover`); xóa dòng.
  - Validate ít nhất 1 item nếu backend yêu cầu.
- Nút **Ghi nhận chữ ký** trên biên bản (nếu chưa đủ ký) mở confirm chọn bên ký theo validator (`POST /handovers/:handoverId/sign`).
- Empty state hướng dẫn tạo biên bản bàn giao vào khi nhận phòng.

### 6.5 Tab Điều chỉnh giá thuê
- Timeline/ bảng lịch sử `rentChanges`: ngày hiệu lực, giá cũ → giá mới (nếu backend trả giá cũ; nếu không, suy ra từ bản ghi trước), lý do, người tạo/thời gian tạo.
- Form/Modal “Đổi giá thuê”: `newRent`, `effectiveFrom` (date, nên sau hôm nay/hợp lệ theo validator), `reason`; cảnh báo nếu đã có thay đổi cùng ngày/trùng hiệu lực; sau lưu refetch + cập nhật `monthlyRent` hiển thị.
- Chỉ cho phép khi hợp đồng `active` và còn quyền + gói không khóa.

### 6.6 Tab Tài chính (tóm tắt liên kết)
- Thẻ liên kết nhanh: Hóa đơn của hợp đồng (lọc `/bills?contractId=...` — nếu route hỗ trợ query; nếu không, hiển thị nút điều hướng `/houses/:houseId/bills`), Thanh toán/công nợ của phòng/hợp đồng, Cọc liên quan (nếu có contractId trong cọc), Quyết toán. Ở giai đoạn 06 chỉ hiển thị khung + liên kết; dữ liệu chi tiết được nối ở giai đoạn 07–09.

## 7. Thành phần mới

- `ContractStatusStepper`, `ContractCard`, `ContractWizard`, `ContractForm`, `StatusActionDialogs` (Hủy/Chấm dứt/Kết thúc/Thanh lý/Gia hạn với form lý do/ngày), `OccupantCard`, `OccupantFormModal`, `ResidenceStatusBadge`, `HandoverCard`, `HandoverFormSheet`, `HandoverStatusBadge`, `RentChangeTimeline`, `PdfFileCard`.
- Tận dụng `MoneyText`, `StatusBadge`, `DetailDrawer`, `FileUploadField`, `ImageViewer`, `EmptyState`.

## 8. Tiêu chí nghiệm thu

- Wizard tạo hợp đồng tạo thành công nháp và mở chi tiết; lỗi trùng hợp đồng mở/phòng không hợp lệ hiển thị rõ.
- Mọi chuyển trạng thái đúng máy trạng thái; nút chỉ hiện khi hợp lệ theo trạng thái; 409 xử lý + refetch; hành động phá hủy có confirm + lý do khi cần.
- Upload bản ký PDF và ảnh bàn giao/CCCD hoạt động qua signed URL; không lộ dữ liệu nhạy cảm ra log.
- CRUD người ở, tạm trú, chuyển đi, biên bản bàn giao items + ký hoạt động; tiền hiển thị/nhập dạng VND chuyển chuỗi decimal.
- Giao diện chặn ghi khi gói quản lý khóa hoặc thiếu `contract:manage`; mobile 360px, sáng/tối, focus tốt; build/typecheck sạch.
