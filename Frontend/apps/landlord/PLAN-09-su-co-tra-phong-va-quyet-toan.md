# Giai đoạn 09 — Sự cố, Trả phòng & Quyết toán hợp đồng

## 1. Mục tiêu

- Xử lý sự cố trong nhà như một ticket vận hành: theo dõi theo mức ưu tiên/trạng thái, phân công, cập nhật tiến độ & chi phí, bình luận, ảnh, tính chi phí vào khách thuê.
- Xử lý yêu cầu trả phòng và quyết toán chấm dứt hợp đồng: duyệt/từ chối trả phòng, lập quyết toán với khấu trừ hư hỏng/khác, gắn hóa đơn cuối, hạn thanh toán công nợ, xác nhận/hoàn tất.
- Tận dụng `maintenance.routes.ts`, `moveOut.routes.ts`, `settlement.routes.ts`; quyền `maintenance:view/manage`, `move_out:handle` + `contract:view`, `settlement:manage`; upload purpose `maintenance`.

## 2. API & ràng buộc

### 2.1 Sự cố
- `GET /houses/:houseId/maintenance-requests` — danh sách (query status/priority/cursor/limit nếu validator hỗ trợ; đối chiếu `maintenance.validator.ts`).
- `GET /maintenance-requests/:requestId` — chi tiết (trạng thái, mức ưu tiên, mô tả, ảnh, bình luận, lịch sử/assignment, chi phí `estimatedCost`, `actualCost`, `costBearer`, lý do từ chối, liên kết hóa đơn nếu đã tính vào khách).
- Trạng thái: `open` → `assigned` → `processing` → `fixed`; `open`/`assigned` → `rejected`/`canceled`. Ưu tiên: `low`/`medium`/`high`/`urgent`.
- Hành động chủ trọ (`maintenance:manage`):
  - `POST /maintenance-requests/:requestId/assign` — phân công (body theo validator: người xử lý/ghi chú...).
  - `POST /maintenance-requests/:requestId/status` — body gồm `status` (`processing`/`fixed`/`rejected`), khi `rejected` bắt buộc `rejectReason`; các trường chi phí `estimatedCost`, `actualCost` (chuỗi decimal), `costBearer` (đối chiếu enum trong validator/model).
  - `POST /maintenance-requests/:requestId/cancel` — hủy (khi trạng thái cho phép; body lý do nếu có).
  - `POST /maintenance-requests/:requestId/comments` — bình luận (nội dung theo validator; không ghi log nội dung nhạy cảm không cần thiết).
  - `POST /maintenance-requests/:requestId/images` — đính ảnh xử lý (purpose `maintenance`).
  - `POST /maintenance-requests/:requestId/charge-tenant` — tính chi phí vào khách (body số tiền/mô tả/hóa đơn nếu validator yêu cầu; thực hiện khi sự cố `fixed`/phù hợp; lỗi 409 nếu đã tính → hiển thị rõ).
- Upload ảnh người thuê gửi ban đầu (nếu có trong detail) và ảnh chủ trọ gửi bổ sung đều xem qua URL an toàn.

### 2.2 Trả phòng
- Chỉ có API theo hợp đồng: `GET /contracts/:contractId/move-out-requests`.
- `POST /move-out-requests/:requestId/approve` (`pending` → `approved`; theo validator có thể nhận ghi chú/ngày).
- `POST /move-out-requests/:requestId/reject` — bắt buộc `rejectReason` (`pending` → `rejected`).
- `POST /move-out-requests/:requestId/cancel` — thường dành cho khách; chủ trọ không có quyền `move_out:create`; chỉ hiển thị nếu backend cho phép với quyền hiện tại (kiểm tra middleware) — mặc định ẩn với chủ trọ.
- Trạng thái: `pending` → `approved` → `completed`; `pending` → `rejected` / `canceled`. (`completed` do backend/luồng quyết toán/hoàn tất hợp đồng xử lý; nếu có endpoint liên quan ở luồng khác thì dẫn link, không tự bịa nút.)
- Dữ liệu: `expectedMoveOutDate`, `reason`, `status`, `rejectReason`, `handledAt`, `createdAt`.
- **Không có endpoint danh sách trả phòng theo nhà.** Vì vậy:
  - Nơi xử lý chính: tab **Trả phòng** trong chi tiết hợp đồng (`/contracts/:contractId?tab=move-out`), nơi có dữ liệu trực tiếp và rẻ.
  - Trang tổng hợp `/move-outs` (nếu làm): gọi `GET /contracts` (lọc trạng thái phù hợp nếu API hỗ trợ) rồi với từng hợp đồng gọi `GET /contracts/:contractId/move-out-requests` có giới hạn đồng thời (ví dụ 4–6 request) và cache; hiển thị ghi chú nếu số hợp đồng lớn; chỉ hiển thị các hợp đồng có yêu cầu; deep-link về chi tiết hợp đồng. Không gọi N+1 vô hạn; nếu hợp đồng > ngưỡng (ví dụ 30), yêu cầu chọn hợp đồng thay vì quét toàn bộ.

### 2.3 Quyết toán
- `GET /contracts/:contractId/settlement` — lấy quyết toán (404 nếu chưa có → hiển thị CTA tạo).
- `POST /contracts/:contractId/settlement` — tạo nháp (`draft`): body gồm `finalBillId?`, `damageDeduction`, `otherDeduction` (chuỗi decimal), `debtDueDate`, `note` (đối chiếu `settlement.validator.ts`; có thể bắt buộc `finalBillId` hoặc cho phép null tùy validator).
- `PATCH /settlements/:settlementId` — sửa khi `draft` (cùng các trường khấu trừ/ghi chú/hạn).
- `POST /settlements/:settlementId/confirm` (`draft` → `confirmed`).
- `POST /settlements/:settlementId/complete` (`confirmed` → `completed`); endpoint này có thể kích hoạt hoàn tất hợp đồng/hoàn cọc theo service — hiển thị rõ hệ quả trước khi gọi.
- Trạng thái: `draft` → `confirmed` → `completed`; quyền `settlement:manage`, đọc cần `contract:view`.
- Tiền khấu trừ là chuỗi decimal; tổng tiền hoàn/còn lại nếu backend trả thì hiển thị, nếu không chỉ hiển thị các khoản và ghi chú để tránh tự bịa công thức.

## 3. Types & api-client

- `@repo/types`: `MaintenanceRequestListItem`, `MaintenanceRequestDetail`, `MaintenanceStatus`, `MaintenancePriority`, `MaintenanceComment`, `UpdateMaintenanceStatusInput`, `ChargeTenantInput`, `MoveOutRequest`, `MoveOutStatus`, `ContractSettlement`, `SettlementStatus`, `SettlementInput`.
- `@repo/api-client`: module `maintenance.ts`, `move-out.ts`, `settlements.ts`; thêm hàm upload ảnh maintenance dùng chung; `Idempotency-Key` cho `charge-tenant` nếu backend xử lý như giao dịch tiền/hóa đơn (kiểm tra middleware; nếu yêu cầu thì gửi kèm).
- Query key: `["landlord","house",houseId,"maintenance",filters]`, `["landlord","maintenance",id]`, `["landlord","contract",contractId,"move-out-requests"]`, `["landlord","contract",contractId,"settlement"]`; invalidate chéo hóa đơn/công nợ khi charge-tenant hoặc hoàn tất quyết toán.

## 4. `/maintenance` — Sự cố

### 4.1 Danh sách
- Header “Sự cố & bảo trì” + CTA? (chủ trọ không có quyền tạo sự cố — ẩn nút tạo; chỉ tenant tạo).
- `StatusTabs`: **Đang mở** (`open` + `assigned` gộp hoặc 2 tab riêng), **Đang xử lý**, **Đã sửa**, **Từ chối**, **Đã hủy**, **Tất cả**.
- Bộ lọc mức ưu tiên (Tất cả/Thấp/Trung bình/Cao/Khẩn cấp) kèm màu badge: urgent đỏ, high hổ phách, medium xanh, low xám.
- Card/hàng sự cố: tiêu đề, phòng, người gửi (nếu có), mức ưu tiên, badge trạng thái, thời gian tạo + tuổi ticket (“Quá 2 ngày”), thumbnail ảnh đầu tiên nếu có, số bình luận nếu có; nút xem chi tiết.
- Sắp xếp ưu tiên: quá hạn/chưa xử lý lâu lên trước nếu API không hỗ trợ sort thì sort client trong trang hiện tại.
- Phân trang cursor; empty state theo tab (Đang mở: “Không có sự cố nào cần xử lý.”); skeleton.

### 4.2 Chi tiết sự cố (`DetailDrawer` hoặc `/maintenance/:requestId`)
- Header: tiêu đề, badge trạng thái + ưu tiên, phòng, thời gian; nút hành động chính theo trạng thái (khi có quyền):
  - `open`: Phân công (primary) · Từ chối (nhập lý do) · Hủy.
  - `assigned`: Bắt đầu xử lý (`processing`) · Từ chối · Hủy.
  - `processing`: Đánh dấu đã sửa (`fixed`, có thể nhập chi phí thực tế/người chịu) · Từ chối.
  - `fixed`: Tính chi phí vào khách (nếu chưa) · Xem lịch sử.
- Nội dung: mô tả khách gửi, ảnh hiện trường (grid ảnh, mở `ImageViewer`), thông tin liên hệ/người xử lý nếu có, chi phí dự kiến/thực tế & người chịu (badge), ghi chú từ chối nếu rejected.
- **Bình luận:** danh sách tin nhắn kiểu hội thoại (người gửi, vai trò, thời gian, nội dung), ô soạn cuối có nút gửi; phân trang/tải thêm nếu backend hỗ trợ; gửi xong append/invalidate.
- **Ảnh bổ sung:** nút “Thêm ảnh” upload purpose `maintenance`, gắn vào sự cố; hiển thị tiến trình.
- Modal cập nhật trạng thái: theo hành động chọn, hiển thị trường tương ứng:
  - Phân công: người xử lý/ghi chú theo validator.
  - Đã sửa: `actualCost` (input tiền VND → chuỗi decimal), `costBearer` (select theo enum), ghi chú nếu có.
  - Từ chối: `rejectReason` bắt buộc.
- Modal **Tính vào khách**: số tiền (chuỗi decimal), mô tả/lý do, tùy chọn tạo/gắn vào hóa đơn nếu validator cho phép; cảnh báo hệ quả (khách sẽ thấy khoản phí); confirm; thành công hiển thị badge “Đã tính vào khách” và link tới hóa đơn nếu API trả.
- Timeline trạng thái (Tạo → Phân công → Xử lý → Hoàn tất / Từ chối) dùng `ActivityTimeline`.

## 5. Trả phòng — tab trong hợp đồng & `/move-outs`

### 5.1 Trong chi tiết hợp đồng (nguồn chính)
- Tab **Trả phòng** (trong `/contracts/:contractId`): danh sách yêu cầu trả phòng của hợp đồng (thường 0–1 yêu cầu đang mở): thẻ hiển thị `expectedMoveOutDate` (ngày dự kiến trả, cảnh báo nếu sắp tới), lý do, trạng thái, thời điểm tạo; nếu `pending`: nút **Duyệt trả phòng** / **Từ chối** (mở modal lý do bắt buộc); nếu `approved`: callout “Đã duyệt — tiếp tục lập biên bản bàn giao ra và quyết toán” kèm nút điều hướng tới tab Bàn giao/Quyết toán; nếu `rejected`: lý do; nếu chưa có: empty state “Khách chưa gửi yêu cầu trả phòng.”
- Confirm duyệt: nêu hệ quả (hợp đồng sẽ đi theo luồng kết thúc/quyết toán); nếu validator yêu cầu ngày/ghi chú thì thu thập.

### 5.2 `/move-outs` (tổng hợp có kiểm soát)
- Header “Yêu cầu trả phòng”; cảnh báo nội bộ nhỏ nếu đang quét nhiều hợp đồng (không hiển thị thuật ngữ kỹ thuật cho người dùng cuối; chỉ hiển thị loading theo tiến trình).
- Danh sách các yêu cầu từ những hợp đồng có yêu cầu, mỗi card: khách, phòng, mã hợp đồng (link sang hợp đồng), ngày dự kiến trả, lý do, badge trạng thái, hành động duyệt/từ chối nếu pending (dùng chung dialog với tab hợp đồng).
- Bộ lọc trạng thái (client trên kết quả đã tải); empty state “Chưa có yêu cầu trả phòng nào.”; nếu lỗi tải một hợp đồng, vẫn hiển thị các hợp đồng khác và ghi chú lỗi cục bộ.
- Khi số hợp đồng vượt ngưỡng, hiển thị hướng dẫn chọn hợp đồng từ `/contracts` thay vì quét toàn bộ.

## 6. `/settlements` & `/contracts/:contractId/settlement` — Quyết toán

### 6.1 Điểm vào
- Trong chi tiết hợp đồng: tab **Quyết toán** (thay thế/hoàn thiện liên kết “Tài chính”) cho hợp đồng `finished`/`terminated`/`liquidated` hoặc khi có yêu cầu trả phòng đã duyệt. Route riêng `/contracts/:contractId/settlement` cho deep-link/in.
- `/settlements`: danh sách hợp đồng có quyết toán, gom tương tự `/move-outs` (từ danh sách hợp đồng trạng thái kết thúc/chấm dứt/thanh lý + gọi settlement từng hợp đồng có kiểm soát); hiển thị trạng thái từng quyết toán, click vào chi tiết hợp đồng tab Quyết toán. Ghi chú giới hạn N+1 và ngưỡng chọn hợp đồng.

### 6.2 Giao diện quyết toán
- Header: “Quyết toán hợp đồng {mã} — phòng {X}”, badge trạng thái (`draft`/`confirmed`/`completed`), khách thuê.
- Tóm tắt hợp đồng: ngày bắt đầu/kết thúc/chấm dứt, tiền thuê, cọc; liên kết nhanh tới hóa đơn cuối/công nợ/cọc.
- Form/khối nội dung (khi `draft` và có quyền `settlement:manage`):
  - **Hóa đơn cuối:** combobox chọn từ các hóa đơn của hợp đồng (tải hóa đơn theo nhà/hợp đồng qua API bills hiện có; hiển thị kỳ/tổng/trạng thái; cho phép trống nếu validator cho phép). Nếu hợp đồng chưa có hóa đơn cuối, gợi ý tạo hóa đơn adhoc/final ở giai đoạn 07 và quay lại.
  - **Khấu trừ hư hỏng** (`damageDeduction`): input tiền VND → chuỗi decimal, mặc định `0`.
  - **Khấu trừ khác** (`otherDeduction`): input tiền + trường lý do/ghi chú nếu validator có.
  - **Hạn thanh toán công nợ** (`debtDueDate`): date picker.
  - **Ghi chú** (`note`): textarea.
  - Tổng khấu trừ hiển thị (cộng decimal helper) và nếu backend trả số hoàn/còn lại thì hiển thị; không tự áp công thức hoàn cọc nếu backend không cung cấp rõ.
  - Nút “Lưu nháp” (POST nếu chưa có, PATCH nếu đã có); chỉ gửi field thay đổi.
- Khi `confirmed`/`completed`: chế độ chỉ xem, hiển thị đầy đủ số liệu + badge; `confirmed` có nút **Hoàn tất quyết toán** (confirm giải thích hệ quả: có thể chốt hoàn cọc/kết thúc hợp đồng); `completed` hiển thị thời điểm hoàn tất nếu có và khóa form.
- Nút chuyển trạng thái: **Xác nhận quyết toán** (`draft` → `confirmed`) có confirm; **Hoàn tất** (`confirmed` → `completed`); xử lý 409 nếu trạng thái đã đổi.
- Empty state khi chưa có quyết toán: giải thích 3 bước (chốt hóa đơn cuối → lập quyết toán → xác nhận/hoàn tất) + CTA “Tạo quyết toán”.

## 7. Thành phần mới

- `MaintenanceCard`, `MaintenancePriorityBadge`, `MaintenanceStatusBadge`, `MaintenanceDetailDrawer`, `MaintenanceStatusDialog`, `AssigneeSelect`, `ChargeTenantDialog`, `CommentThread`, `ImageAttachments`.
- `MoveOutCard`, `RejectMoveOutDialog`, `MoveOutListAggregated`.
- `SettlementStatusBadge`, `SettlementWorkspace`, `FinalBillSelect`, `DeductionInput`, `SettlementSummary`.
- Tận dụng `MoneyText`, `StatusTabs`, `DetailDrawer`, `ImageViewer`, `FileUploadField`, `ActivityTimeline`, `ConfirmDialog`.

## 8. Tiêu chí nghiệm thu

- Sự cố: chuyển trạng thái đúng luồng, reject bắt buộc lý do, bình luận gửi và hiển thị ngay, thêm ảnh hiển thị sau upload, charge-tenant chống bấm đúp và phản ánh trạng thái đã tính.
- Trả phòng: duyệt/từ chối từ cả tab hợp đồng và trang tổng hợp cập nhật nhất quán; không gọi quét vô hạn; trang tổng hợp chịu lỗi từng phần.
- Quyết toán: tạo nháp, sửa, xác nhận, hoàn tất đúng trạng thái + quyền; tiền là chuỗi decimal, tổng khấu trừ cộng đúng không dùng float; lỗi 409 hiển thị và refetch.
- Mọi luồng chặn ghi khi gói quản lý khóa/thiếu quyền; ảnh maintenance xem an toàn; mobile 360px tốt; sáng/tối; build/typecheck sạch.
