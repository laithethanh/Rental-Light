# Giai đoạn 07 — Ghi chỉ số điện/nước & Hóa đơn

## 1. Mục tiêu

- Tối ưu thao tác nhập chỉ số hàng tháng: bảng nhập nhanh theo dịch vụ, hỗ trợ nhập hàng loạt, ghi chú chỉ số đặc biệt (vào ở/ra đi, reset đồng hồ), đính ảnh chụp.
- Quản lý hóa đơn trọn vòng: tạo nháp tháng (`generate`), hóa đơn adhoc (phát sinh), xem chi tiết hạng mục & chỉ số, sửa nháp/phát hành, phát hành hàng loạt, hủy có lý do.
- Tận dụng `billing.routes.ts`; quyền `bill:view`, `bill:manage`, `meter:record`; chặn ghi khi gói quản lý nhà không ở trạng thái cho phép.
- Money chỉ xử lý như chuỗi decimal; mọi tính toán hiển thị bằng helper decimal (hoặc hiển thị số backend tính sẵn).

## 2. API & ràng buộc

### 2.1 Chỉ số
- `GET /houses/:houseId/meter-readings` — danh sách chỉ số theo nhà (query room/period/service nếu validator hỗ trợ — xem `billing.validator.ts`/controller).
- `PUT /rooms/:roomId/meter-readings` — ghi/cập nhật chỉ số một phòng: kỳ `month` (1–12), `year` (2000–2100), danh sách reading gồm `serviceId`, `readingType` (`monthly`/`move_in`/`move_out`), `oldValue`, `newValue` (số thập phân tối đa 10 nguyên + 2 lẻ, chuỗi), `isMeterReset`, `imageProofMediaId` (upload purpose `meter_reading`), ghi chú nếu validator có.
- `POST /houses/:houseId/meter-readings/bulk` — ghi hàng loạt nhiều phòng (payload theo validator: kỳ + mảng phòng/reading).
- Quy tắc: `newValue ≥ oldValue` trừ khi `isMeterReset`; nếu thiếu `oldValue` backend có thể tự lấy từ kỳ trước — UI tự điền gợi ý chỉ số cũ từ reading gần nhất nếu API trả trong danh sách, người dùng vẫn sửa được.

### 2.2 Hóa đơn
- `POST /houses/:houseId/bills/generate` — tạo nháp hóa đơn tháng cho các phòng/hợp đồng (body: `month`, `year`, phạm vi phòng/hợp đồng nếu validator cho phép). Kết quả trả danh sách đã tạo/bỏ qua; UI hiển thị kết quả tóm tắt; unique `uq_bill_period` trả 409 khi trùng kỳ.
- `GET /houses/:houseId/bills` — danh sách (query: trạng thái, kỳ, phòng, cursor/limit/search theo validator).
- `GET /bills/:billId` — chi tiết: kỳ, phòng/hợp đồng, trạng thái, `items` (type: `room`/`service`/`other`/`discount`/`penalty`/`prorate`; mô tả, số lượng/chỉ số, đơn giá, thành tiền), tổng, hạn thanh toán (`dueDate`), ngày phát hành, lý do hủy, lịch sử thanh toán tóm tắt nếu có.
- `PATCH /bills/:billId` — sửa hóa đơn (thường nháp; có thể sửa hạn/mục khác theo validator; thao tác trên hóa đơn đã phát hành có thể yêu cầu lý do — đối chiếu validator).
- `POST /bills/:billId/issue` — phát hành (`draft` → `unpaid`).
- `POST /houses/:houseId/bills/issue` — phát hành hàng loạt (body danh sách id hoặc kỳ; theo validator).
- `POST /bills/:billId/cancel` — hủy (`draft`/`unpaid` → `canceled`, body lý do nếu validator yêu cầu).
- `POST /contracts/:contractId/bills` — tạo hóa đơn adhoc/final/khác gắn hợp đồng (body theo validator: loại hóa đơn, hạng mục, hạn...).
- Trạng thái: `draft` → `unpaid` → `partial` → `paid`; `unpaid`/`partial` → `overdue` (job); `overdue` → `partial`/`paid`; `draft`/`unpaid` → `canceled`. UI chỉ hiện hành động hợp lệ theo trạng thái.

## 3. Types & api-client

- `@repo/types`: `MeterReading`, `MeterReadingInput`, `ReadingType`, `MeterReadingBulkInput`, `BillListItem`, `BillDetail`, `BillItem`, `BillStatus`, `BillType`, `GenerateBillsInput`, `CreateAdhocBillInput`, `UpdateBillInput`.
- `@repo/api-client`: module `bills.ts` (readings + bills). `upload.ts` purpose `meter_reading`.
- Query key: `["landlord","house",houseId,"meter-readings",filters]`, `["landlord","house",houseId,"bills",filters]`, `["landlord","bill",billId]`; mutation invalidate danh sách + chi tiết + dashboard tasks.

## 4. Màn hình ghi chỉ số — `/houses/:houseId/meter-readings`

- Header: “Chỉ số điện, nước”, chọn kỳ `Tháng` + `Năm` (mặc định tháng hiện tại; điều hướng tháng trước/sau bằng nút mũi tên).
- Chọn dịch vụ: `SegmentedControl`/select các dịch vụ tính theo chỉ số (`calcType = meter`) của nhà (điện, nước...). Nếu nhà chưa có dịch vụ theo chỉ số: empty state dẫn sang tab Dịch vụ của nhà.
- Bảng nhập (desktop):
  - Cột: Phòng · Chỉ số cũ · Chỉ số mới · Sử dụng (tính hiển thị) · Loại ghi (`monthly/move_in/move_out`) · Reset đồng hồ (checkbox) · Ghi chú/Ảnh · Trạng thái lưu.
  - Hàng có input số thập phân (cho phép dấu phẩy/chấm theo locale, chuẩn hóa về chuỗi decimal khi gửi); chỉ số cũ tự điền từ kỳ trước nếu có trong dữ liệu trả về; ô “Sử dụng” tự tính bằng decimal helper (hiển thị, không gửi lên nếu backend tự tính).
  - Nút “Chụp/đính ảnh” mỗi hàng mở `FileUploadField` gọn (preview thumbnail, xóa); ảnh lưu `imageProofMediaId`.
  - Khi `isMeterReset` bật, cho phép `newValue < oldValue` và hiện gợi ý.
  - Chỉ báo trạng thái dòng: Chưa nhập / Đã lưu / Có thay đổi chưa lưu / Lỗi. Lỗi validate hiện dưới ô (ví dụ “Chỉ số mới không được nhỏ hơn chỉ số cũ”).
- Mobile: mỗi phòng là card nhập liệu, các trường xếp dọc; nút “Lưu tất cả” sticky dưới.
- Hành động: “Lưu thay đổi” (gọi bulk nếu nhiều phòng thay đổi, hoặc PUT từng phòng nếu bulk không khả dụng — ưu tiên `POST .../bulk`), “Lưu tất cả”. Disable khi không có `meter:record`, gói khóa, hoặc không có thay đổi; loading chống double submit; sau lưu hiển thị toast kết quả và invalidate.
- Lịch sử chỉ số (tùy chọn ở cuối trang/mở `Sheet` từng phòng): các kỳ trước với chỉ số cũ/mới/sử dụng/ảnh — nếu API get list trả kèm; nếu không có endpoint lịch sử riêng thì dùng dữ liệu list theo kỳ hiện có khi chọn kỳ khác (không bịa endpoint).

## 5. `/bills` — Danh sách & thao tác hóa đơn

### 5.1 Danh sách
- Header “Hóa đơn” + CTA **Tạo hóa đơn tháng** (mở modal generate) và nút **Hóa đơn phát sinh** (mở modal tạo adhoc theo hợp đồng; chọn hợp đồng/phòng).
- `StatusTabs`: Tất cả · Nháp · Chưa thanh toán · Thanh toán một phần · Đã thanh toán · Quá hạn · Đã hủy (badge đếm nếu API hỗ trợ).
- Bộ lọc: kỳ (tháng/năm), phòng (nếu API hỗ trợ lọc; không thì lọc client theo trang hiện tại kèm ghi chú), tìm kiếm nếu validator hỗ trợ.
- Hàng/card hóa đơn:
  - Mã/kỳ (`Tháng 12/2026`), phòng + khách thuê (nếu có), badge trạng thái, hạn thanh toán (cảnh báo đỏ nếu quá hạn/ sắp hạn), tổng tiền (`MoneyText`, tông theo trạng thái), số tiền đã thu/còn nợ nếu API list cung cấp.
  - Hành động nhanh: Xem chi tiết; `draft` → Phát hành; menu “...”: Sửa, Hủy, Ghi nhận thanh toán (liên kết sang giai đoạn 08 nếu đã có), In.
- Modal **Tạo hóa đơn tháng**: chọn tháng/năm (mặc định tháng hiện tại), tùy chọn phạm vi phòng/hợp đồng nếu validator cho phép (mặc định tất cả hợp đồng đang hiệu lực), cảnh báo “hóa đơn nháp sẽ được tạo, chưa gửi khách”; sau tạo hiển thị kết quả: số hóa đơn tạo, danh sách bỏ qua (ví dụ đã tồn tại), lỗi; CTA “Xem danh sách nháp”.
- Nút **Phát hành đã chọn** (nếu API bulk nhận danh sách id): checkbox chọn nhiều ở dòng nháp, thanh hành động nổi hiển thị số đã chọn → confirm phát hành; gọi bulk, hiển thị kết quả từng phần.
- Modal **Hóa đơn phát sinh**: chọn hợp đồng (combobox), loại hóa đơn theo validator (adhoc/final...), hạn thanh toán, các hạng mục tùy chỉnh (tên, loại `other`/`penalty`/`discount`..., số tiền/số lượng/đơn giá, ghi chú) hoặc nếu chỉ tạo khung thì tạo xong chuyển vào chi tiết để thêm hạng mục. Đối chiếu payload `POST /contracts/:contractId/bills`.
- Empty state theo tab; skeleton; tải thêm cursor.

### 5.2 `/bills/:billId` — Chi tiết hóa đơn
- Header: tiêu đề “Hóa đơn tháng {kỳ} — Phòng {X}”, badge trạng thái, phòng/khách/nhà, ngày phát hành, hạn thanh toán; nút theo trạng thái: Sửa (nếu cho phép), Phát hành, Hủy, In (nếu có dữ liệu in — dùng CSS `@media print`), Ghi nhận thanh toán (liên kết giai đoạn 08).
- Thẻ tổng quan: Tổng hóa đơn, Đã thu, Còn lại (nếu API trả; nếu không suy ra từ tổng − các payment trong chi tiết nếu có).
- Bảng hạng mục (desktop) / card từng mục (mobile):
  - Nhóm tiền phòng (`room`, có thể có prorate), dịch vụ (`service`: hiển thị chỉ số cũ → mới, sử dụng nếu dữ liệu có, đơn giá, thành tiền), khác (`other`), giảm trừ (`discount`, âm), phạt (`penalty`).
  - Cột: Mô tả · SL/Chỉ số · Đơn giá · Thành tiền. Tip/ghi chú loại prorate “tính theo ngày ở thực tế”.
- Chỉ số kèm theo: nếu hạng mục dịch vụ chứa breakdown reading, hiển thị inline dưới tên dịch vụ; ảnh chụp chỉ số (nếu có mediaId) xem qua `ImageViewer`.
- Form sửa hóa đơn (nếu trạng thái cho phép): trong trang hoặc modal — sửa hạn thanh toán, ghi chú, thêm/xóa/sửa hạng mục tùy chỉnh nếu validator cho phép; tổng tự tính hiển thị, gửi số tiền dạng chuỗi decimal; lỗi backend theo trường.
- Lịch sử thanh toán của hóa đơn: gọi `GET /bills/:billId/payments` nếu có quyền `payment:view`; hiển thị danh sách giao dịch + nút “Ghi nhận tiền mặt” (luồng thuộc giai đoạn 08; ở giai đoạn 07 đặt link/khung).
- Hủy hóa đơn: modal nhập lý do (bắt buộc nếu validator yêu cầu), cảnh báo nếu hóa đơn đã phát hành; confirm.
- Phát hành: modal xác nhận (không thể sửa một số trường sau phát hành nếu backend quy định) → sau thành công trạng thái cập nhật.
- In hóa đơn: bố cục A4 đơn giản (thông tin nhà/chủ, khách/phòng, kỳ, bảng hạng mục, tổng, QR/tài khoản nhận tiền nếu có) dùng CSS print, ẩn sidebar/topbar khi in.

## 6. Thành phần mới

- `MeterReadingGrid` (phiên bản desktop), `MeterReadingCards` (mobile), `ReadingCell`, `PeriodPicker`, `BillStatusBadge` (mapping 7 trạng thái), `BillCard`, `GenerateBillsDialog`, `AdhocBillDialog`, `BillItemsTable`, `BillItemFormRow`, `CancelBillDialog`, `PrintBillLayout`.
- Helper tiền/ số: `parseNumberInput`, `formatMeterValue`, `mulMoney`, `subMoney` (decimal, chuỗi).

## 7. Tiêu chí nghiệm thu

- Nhập chỉ số nhiều phòng, lưu thành công, tải lại hiển thị đúng; validate chặn số mới < số cũ khi không reset; ảnh chụp hiển thị sau khi lưu.
- Giá trị số thập phân (ví dụ `10234.55`) giữ đúng, không rơi mất chữ số thập phân, không tính bằng float.
- Generate hóa đơn tháng: trùng kỳ xử lý 409 rõ; kết quả tạo/bỏ qua được tóm tắt; hóa đơn nháp xuất hiện trong danh sách.
- Trạng thái hóa đơn và hành động tương ứng chính xác; hủy/phát hành/sửa chạy đúng, invalidate danh sách/chi tiết; lỗi 409/403 được báo.
- Giao diện in hóa đơn sạch (không sidebar), mobile 360px dùng card, sáng/tối, keyboard focus; chặn ghi khi gói khóa/thiếu quyền.
- Build/typecheck sạch.
