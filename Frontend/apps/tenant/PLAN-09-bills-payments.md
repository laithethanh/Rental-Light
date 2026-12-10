# PLAN-09 — Bills & Payments

> Phase minh bạch tiền nong. Mục tiêu: người thuê xem hóa đơn tháng rõ từng dòng, thanh toán an toàn (idempotent), báo đã chuyển khoản, xem biên nhận.

---

## 1. Mục tiêu

- Trang **Hóa đơn** (`/tai-khoan/hoa-don`): danh sách theo trạng thái, kỳ, tổng tiền, số còn nợ.
- Trang **Chi tiết hóa đơn** (`/tai-khoan/hoa-don/[id]`): breakdown (phòng, dịch vụ, khác, giảm giá, phạt), chỉ số điện/nước, các thanh toán đã có, nút thanh toán.
- **PaymentSheet** dùng chung (cọc & hóa đơn): tạo payment với `Idempotency-Key`, upload chứng từ, trạng thái chờ xác nhận.
- Trang **Thanh toán** (`/tai-khoan/thanh-toan/[id]`): trạng thái, biên nhận, huỷ.

**Phụ thuộc:** PLAN-01, PLAN-06, PLAN-07 (tái dùng PaymentSheet).

---

## 2. API & shape

### 2.1 Hóa đơn
- `GET /me/bills?status&page&limit` → `{ items: Bill[], page, limit, total }`
- `GET /bills/:billId` → `{ bill: Bill, details: BillDetail[], usage: BillUsage[] }`

**Bill**
```ts
{
  id, billCode, contractId, contractCode, billType, month, year,
  periodStart, periodEnd,
  roomAmount, serviceAmount, otherAmount, discountAmount, lateFee,
  totalAmount, paidAmount,               // tất cả là CHUỖI decimal
  status, sequenceNumber, dueDate, issuedAt, paidAt, note,
  roomId, roomNumber, houseId, houseName, houseSlug, houseAddress,
  tenantId, tenantFullName, tenantPhone
}
```
**BillDetail** = `{ id, itemType: "room"|"service"|..., serviceName|null, description, oldValue|null, newValue|null, quantity, unit|null, unitPrice, subTotal }`
**BillUsage** = `{ serviceName, unit, readingType, month, year, oldValue, newValue, isMeterReset, usageValue, imageProofMediaId }`

> `remaining = totalAmount - paidAmount` tính bằng `decimal.js` (không dùng float).

### 2.2 Thanh toán cho bill
- `GET /bills/:billId/payments?status&page&limit`
- `POST /payments` (header `Idempotency-Key`), một trong 2 kiểu:
  - Một bill: `{ billId, collectionMode, method, amount, proofImageMediaId?, transferContent? }`
  - Nhiều bill (phân bổ): `{ allocations: [{billId, amount}], collectionMode, method, amount, ... }` — tổng allocations **phải bằng** `amount`.
- `GET /me/payments`, `GET /payments/:id`, `GET /payments/:id/receipt`, `POST /payments/:id/cancel`.

`collectionMode` (`direct`|`platform`) & `method` phụ thuộc cấu hình nhà: lấy từ chi tiết nhà công khai `/public/houses/:houseSlug` (`allowDirectPayment`, `allowPlatformPayment`). Chỉ cho chọn mode được phép.

---

## 3. Status mapping

**Bill** (bổ sung cho PLAN-07)
| status | Nhãn | Variant |
|---|---|---|
| draft | "Bản nháp" | gray (tenant thường không thấy) |
| unpaid | "Chưa thanh toán" | yellow |
| partial | "Thanh toán một phần" | yellow |
| paid | "Đã thanh toán" | green |
| overdue | "Quá hạn" | red |
| canceled | "Đã huỷ" | gray |

**Payment**: xem PLAN-07 §3.

---

## 4. Wireframe — Danh sách hóa đơn

```
┌────────────────────────────────────────────────────────┐
│ Hóa đơn                    [Tất cả ▾ trạng thái]         │
├────────────────────────────────────────────────────────┤
│ ┌────────────────────────────────────────────────────┐ │
│ │ Tháng 12/2026 · Phòng 203 — Nhà ABC                │ │
│ │ Hạn: 05/01/2027              [Quá hạn]              │ │
│ │ Tổng 3.250.000 ₫ · Còn nợ 1.250.000 ₫              │ │
│ │ [Xem chi tiết]                  [Thanh toán]        │ │
│ └────────────────────────────────────────────────────┘ │
│ Tháng 11/2026 ...                       [Đã thanh toán] │
└────────────────────────────────────────────────────────┘
```

## 5. Wireframe — Chi tiết hóa đơn

```
┌────────────────────────────────────────────────────────┐
│ ← Hóa đơn HD-T12 · Tháng 12/2026        [Quá hạn]       │
│ Phòng 203 — Nhà ABC · Hạn đóng 05/01/2027               │
├────────────────────────────────────────────────────────┤
│ CHI TIẾT                                               │
│ Tiền phòng ............................. 3.000.000 ₫    │
│ Điện (120 kWh × 3.500) .................... 420.000 ₫    │
│ Nước (2 người × 100.000) ................. 200.000 ₫    │
│ Rác ....................................... 30.000 ₫    │
│ Khác ......................................... 0 ₫     │
│ Giảm giá .................................... -0 ₫     │
│ Phạt trễ .................................. 0 ₫         │
│ ────────────────────────────────────────────────────   │
│ TỔNG CỘNG ............................ 3.650.000 ₫      │
│ Đã trả ................................. 2.400.000 ₫     │
│ CÒN NỢ ................................. 1.250.000 ₫     │
├────────────────────────────────────────────────────────┤
│ CHỈ SỐ ĐIỆN NƯỚC                                       │
│ Điện: cũ 1.200 → mới 1.320 (dùng 120 kWh)              │
│ Nước: cũ 45 → mới 53 (dùng 8 m³)                        │
├────────────────────────────────────────────────────────┤
│ THANH TOÁN ĐÃ GHI NHẬN                                 │
│ 12/12/2026 · 2.400.000 ₫ · Chuyển khoản  [Đã xác nhận] │
├────────────────────────────────────────────────────────┤
│ [ Thanh toán còn nợ ]   (sticky mobile)                │
└────────────────────────────────────────────────────────┘
```

---

## 6. PaymentSheet (dùng chung)

```
┌─ Thanh toán hóa đơn / cọc ─────────────────────────────┐
│ Số tiền cần trả: 1.250.000 ₫                           │
│ Số tiền thanh toán *  [1.250.000]                      │
│ Hình thức *           (•) Chuyển khoản  ( ) Tiền mặt   │
│                        ( ) Momo / ZaloPay / VNPay ...   │
│ Nội dung CK           [HD-T12 P203]                     │
│ Ảnh chứng từ (tuỳ chọn) [Upload]                        │
│ [ Xác nhận thanh toán ]                                │
└────────────────────────────────────────────────────────┘
```
- Tạo `Idempotency-Key` **một lần** mỗi lần mở sheet; giữ nguyên khi retry (tránh double charge).
- Upload chứng từ: `POST /uploads/proxy/payment_proof` → `mediaId` → gắn `proofImageMediaId`.
- Nếu chọn thanh toán một phần: `amount < remaining` cho phép (bill → partial).
- Sau khi tạo: nếu thu qua cổng → theo dõi trạng thái; nếu chuyển khoản/tay → `awaiting_confirmation` hoặc `pending`.

---

## 7. Trang Thanh toán `/tai-khoan/thanh-toan/[id]`

- Hiển thị trạng thái payment, số tiền, phương thức, thời điểm, bill/cọc liên quan.
- Nút "Xem biên nhận" (`/payments/:id/receipt`).
- Nút "Huỷ" khi `pending` (idempotent; confirm).
- Nếu `awaiting_confirmation`: hiển thị "Đã báo chuyển khoản, chờ chủ nhà xác nhận".

---

## 8. States

| State | Hiển thị |
|---|---|
| Loading | Skeleton list/chi tiết |
| Empty | "Chưa có hóa đơn" |
| Quá hạn | Badge đỏ + nhấn "Thanh toán" |
| Thanh toán xong | Cập nhật status, disable nút, toast |
| Lỗi idempotency/409 | Thông báo "Giao dịch đã được xử lý" + refresh |
| Bill draft | Không hiển thị cho tenant (API trả 404) |

---

## 9. Bảo mật & đúng đắn

- **Không bao giờ** tính tiền bằng float. Dùng `decimal.js` cho `remaining`, phân bổ.
- `Idempotency-Key` sinh bằng `crypto.randomUUID()` (fallback), **giữ ổn định** trong một phiên submit.
- Số tiền gửi dạng chuỗi decimal, validate `^\\d+(\\.\\d{1,2})?$`.
- Không tin số tiền client? Server đã kiểm tra; client chỉ hiển thị, vẫn phải gửi khớp.

---

## 10. Responsive & A11y

- Mobile: chi tiết hóa đơn dạng list dòng; `dl`/table semantic; sticky nút thanh toán.
- Desktop: breakdown 2 cột (chi tiết | tổng kết), sticky panel.
- Input số tiền: `inputMode="decimal"`, hiển thị định dạng nhưng submit giá trị thô; label rõ.
- Thông báo trạng thái qua `aria-live`.

---

## 11. Acceptance criteria

- [ ] Danh sách + chi tiết hóa đơn đúng dữ liệu, breakdown khớp tổng.
- [ ] Payment tạo với `Idempotency-Key`, chống double submit/retry trùng.
- [ ] Phân bổ nhiều bill (nếu dùng) tổng bằng amount.
- [ ] Upload chứng từ + hiển thị biên nhận.
- [ ] Chọn đúng collectionMode theo cấu hình nhà.
- [ ] Trạng thái thanh toán cập nhật đúng; đủ states.
- [ ] Responsive, a11y, lint + typecheck pass.
