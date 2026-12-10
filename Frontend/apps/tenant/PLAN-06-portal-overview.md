# PLAN-06 — Portal Overview (`/tai-khoan`)

> Phase mở cổng người thuê. Mục tiêu: tổng quan nhanh "tôi đang thuê gì, cần làm gì tiếp", cảm giác app tiêu dùng chứ không phải dashboard quản trị.

---

## 1. Mục tiêu

- Dựng portal shell hoàn chỉnh (PortalHeader + tab nav + MobileTabBar + SessionGate) — dùng lại từ PLAN-01.
- Trang Tổng quan hiển thị: phòng/hợp đồng hiện tại, hóa đơn tới hạn, yêu cầu sự cố đang mở, thông báo mới, lối tắt hành động.
- Trạng thái "chưa thuê" (empty state) dẫn về tìm phòng.

**Phụ thuộc:** PLAN-01, PLAN-05.
**Không bao gồm:** chi tiết từng module (07–12).

---

## 2. Dữ liệu (gọi song song, chịu lỗi từng phần)

| Khối | API |
|---|---|
| Hồ sơ | `GET /me` |
| Hợp đồng đang hiệu lực | `GET /contracts?status=active` (lấy bản ghi `active` đầu tiên) |
| Hóa đơn gần đây | `GET /me/bills?limit=3` |
| Sự cố đang mở | `GET /me/maintenance-requests` (lọc `open/assigned/processing`) |
| Yêu cầu thuê | `GET /me/rental-requests` (pending/confirmed) |
| Cọc | `GET /me/deposits` (held/pending) |
| Thông báo | `GET /me/notifications?limit=5` + `unread-count` |

> Trang tổng quan phải chịu được việc **một số API lỗi** mà không hỏng cả trang: mỗi khối có loading/error riêng.

---

## 3. Wireframe

```
┌────────────────────────────────────────────────────────────────────────┐
│ PortalHeader: [Logo]  Chào buổi chiều, Thành ▾        [🔔3] [🌙]        │
├────────────────────────────────────────────────────────────────────────┤
│ Tổng quan · Yêu cầu thuê · Cọc · Hợp đồng · Hóa đơn · Sự cố ...        │
├────────────────────────────────────────────────────────────────────────┤
│ ┌─ HERO NHỎ: "Nhà của tôi" ──────────────────────────────────────────┐ │
│ │ ┌──────────────┐  Nhà ABC — Phòng 203                              │ │
│ │ │  Ảnh phòng   │  Quận 7, TP.HCM · Hợp đồng đến 30/06/2027         │ │
│ │ └──────────────┘  Tiền thuê 3.500.000 ₫/tháng   [Xem hợp đồng]     │ │
│ └────────────────────────────────────────────────────────────────────┘ │
│                                                                        │
│ ┌─ CẦN LÀM HÔM NAY ──────────────────────────────────────────────────┐ │
│ │ • Hóa đơn tháng 12 (3.250.000 ₫) quá hạn sau 3 ngày  [Thanh toán]  │ │
│ │ • Sự cố "Vòi nước rỉ" đang được xử lý                [Xem]         │ │
│ │ • Lịch xem phòng 14:00 hôm nay                        [Xem]         │ │
│ └────────────────────────────────────────────────────────────────────┘ │
│                                                                        │
│ ┌─ HÓA ĐƠN GẦN ĐÂY ────────────┐  ┌─ THÔNG BÁO ──────────────────┐   │
│ │ Tháng 12  [Chưa thanh toán]  │  │ • Hợp đồng đã được kích hoạt │   │
│ │ 3.250.000 ₫      [Xem]       │  │ • Nhắc thanh toán...         │   │
│ │ Tháng 11  [Đã thanh toán]    │  │ [Xem tất cả]                 │   │
│ └──────────────────────────────┘  └──────────────────────────────┘   │
│                                                                        │
│ ┌─ LỐI TẮT ──────────────────────────────────────────────────────────┐ │
│ │ [Báo sự cố]  [Yêu cầu trả phòng]  [Xem hóa đơn]  [Liên hệ chủ nhà] │ │
│ └────────────────────────────────────────────────────────────────────┘ │
├────────────────────────────────────────────────────────────────────────┤
│ SiteFooter (thu gọn)                                                   │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Sections

### 4.1 Greeting + hero "Nhà của tôi"
- Nếu có hợp đồng `active`: card phòng hiện tại (ảnh từ room/house detail nếu có, tên nhà, phòng, địa chỉ, ngày hết hạn, tiền thuê, nút "Xem hợp đồng").
- Nếu **không** có hợp đồng active nhưng có cọc `held`/yêu cầu `confirmed`: card "Bạn sắp dọn vào" + bước tiếp theo.
- Nếu **chưa có gì**: `EmptyState` "Bạn chưa thuê phòng nào" + CTA "Tìm phòng ngay" → `/tim-phong`.

### 4.2 Cần làm hôm nay (action list)
- Tập hợp các việc cần chú ý, ưu tiên: hóa đơn quá hạn/sắp hạn > sự cố mở > lịch xem > chờ xác nhận thanh toán.
- Mỗi dòng: icon + mô tả + CTA ngắn. Tối đa 3–4 dòng, còn lại "Xem tất cả".
- Nếu không có việc: ẩn section hoặc "Mọi thứ đang ổn".

### 4.3 Hóa đơn gần đây
- 3 hóa đơn mới nhất: kỳ, số tiền, `StatusBadge`, nút xem (→ `/tai-khoan/hoa-don/[id]`).

### 4.4 Thông báo
- 5 thông báo mới, chấm chưa đọc, click → đánh dấu đọc + điều hướng `relatedId` (nếu map được). "Xem tất cả" → `/tai-khoan/thong-bao`.

### 4.5 Lối tắt
- 4 nút lớn có icon: Báo sự cố, Yêu cầu trả phòng, Xem hóa đơn, Liên hệ chủ nhà (nếu có SĐT trong hợp đồng).

---

## 5. States

| State | Hiển thị |
|---|---|
| Loading | Skeleton các khối (không spinner toàn trang) |
| Chưa thuê | EmptyState + CTA tìm phòng |
| API lỗi từng khối | Khối đó hiện `Alert` nhẹ "Không tải được, thử lại" |
| Không có thông báo | "Chưa có thông báo nào" |

---

## 6. Responsive

- Mobile: mọi khối xếp dọc; hero card ảnh nhỏ trên, nội dung dưới; action list dạng danh sách.
- `lg`: hero full-width; 2 cột dưới (hóa đơn | thông báo); lối tắt 4 cột.
- Giữ `pb-24` mobile cho bottom bar.

---

## 7. A11y

- Tiêu đề trang H1 "Tổng quan".
- Danh sách "cần làm" dùng `<ul>`; CTA có label rõ ràng (không chỉ icon).
- `StatusBadge` có text, không chỉ màu.
- Số thông báo chưa đọc có `aria-label="3 thông báo chưa đọc"`.

---

## 8. Acceptance criteria

- [ ] Portal shell hoạt động: tab active đúng, bottom bar mobile, session gate.
- [ ] Overview hiển thị đúng theo 3 kịch bản: đang thuê / sắp dọn vào / chưa thuê.
- [ ] Mỗi khối có loading/error độc lập; một API lỗi không sập trang.
- [ ] Lối tắt điều hướng đúng.
- [ ] Responsive + dark + a11y + lint/typecheck pass.
