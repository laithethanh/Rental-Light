# PLAN-07 — Rental Requests & Deposits

> Phase chuyển từ "quan tâm" → "giữ phòng". Gồm đặt lịch xem (rental request) và đặt cọc (deposit + thanh toán cọc).

---

## 1. Mục tiêu

- **BookingSheet** (mở từ chi tiết phòng/nhà): 2 chế độ — "Đặt lịch xem" và "Đặt cọc giữ phòng".
- Trang quản lý **yêu cầu thuê** (`/tai-khoan/yeu-cau-thue`): danh sách + chi tiết + huỷ.
- Trang quản lý **cọc** (`/tai-khoan/coc`): danh sách + chi tiết + huỷ + thanh toán cọc.
- Tuân thủ `Idempotency-Key` khi tạo payment.

**Phụ thuộc:** PLAN-01, PLAN-04, PLAN-06.

---

## 2. API & input

### 2.1 Rental request
- `POST /rooms/:roomId/rental-requests`
```ts
{ appointmentDate: ISO datetime, quantityPeople: 1..20, expectedMoveInDate?: "YYYY-MM-DD"|null, note?: string }
```
- `GET /me/rental-requests?cursor&limit&status` (cursor)
- `POST /rental-requests/:requestId/cancel`

### 2.2 Deposit
- `POST /rooms/:roomId/deposits` body `{ rentalRequestId?: number }` (ký quỹ phòng).
- `POST /houses/:houseId/deposits` body `{ roomId, phone, rentalRequestId? }` (dùng khi bắt đầu từ trang nhà).
- `GET /me/deposits?cursor&limit&status`
- `GET /deposits/:depositId`
- `POST /deposits/:depositId/cancel`

### 2.3 Thanh toán cọc
- `POST /payments` (header `Idempotency-Key`)
```ts
{
  depositId: number,
  collectionMode: "direct" | "platform",
  method: "cash"|"bank_transfer"|"momo"|"zalopay"|"vnpay"|"deposit_offset",
  amount: string,               // decimal string
  proofImageMediaId?: number,   // ảnh chứng từ (upload trước)
  transferContent?: string
}
```
- `GET /me/payments`, `GET /payments/:id`, `GET /payments/:id/receipt`, `POST /payments/:id/cancel`.

> `collectionMode` phụ thuộc `house.allowDirectPayment` / `allowPlatformPayment` từ chi tiết. Chỉ cho chọn mode được phép.

---

## 3. Status mapping (dùng `lib/status.ts`)

**Rental request**
| status | Nhãn | Variant |
|---|---|---|
| pending | "Chờ xác nhận" | yellow |
| confirmed | "Đã xác nhận" | indigo |
| viewed | "Đã xem phòng" | indigo |
| completed | "Hoàn tất" | green |
| rejected | "Bị từ chối" | red |
| no_show | "Không đến" | gray |
| canceled | "Đã huỷ" | gray |

**Deposit**
| status | Nhãn | Variant |
|---|---|---|
| pending | "Chờ thanh toán" | yellow |
| held | "Đã giữ phòng" | green |
| converted | "Đã chuyển hợp đồng" | green |
| refunded | "Đã hoàn cọc" | gray |
| forfeited | "Mất cọc" | red |
| expired | "Hết hạn" | gray |
| canceled | "Đã huỷ" | gray |

**Payment**
| status | Nhãn | Variant |
|---|---|---|
| pending | "Chờ thanh toán" | yellow |
| awaiting_confirmation | "Chờ xác nhận" | indigo |
| success | "Thành công" | green |
| failed | "Thất bại" | red |
| canceled | "Đã huỷ" | gray |
| refunded | "Đã hoàn" | gray |

---

## 4. BookingSheet (mở từ PLAN-04)

```
┌─ Đặt lịch xem phòng / Đặt cọc ───────────────────────┐
│ [Tab: Đặt lịch xem] [Tab: Đặt cọc giữ phòng]          │
├──────────────────────────────────────────────────────┤
│ ĐẶT LỊCH XEM                                          │
│ Ngày & giờ xem *      [date + time]                   │
│ Số người *            [1 ▾]                            │
│ Ngày dự kiến dọn vào  [date] (tuỳ chọn)               │
│ Ghi chú              [textarea]                        │
│ [ Gửi yêu cầu ]                                        │
├──────────────────────────────────────────────────────┤
│ ĐẶT CỌC                                                │
│ Tiền cọc: 3.500.000 ₫                                 │
│ Hình thức: (•) Chuyển khoản  ( ) Tiền mặt (nếu cho phép)│
│ [Thanh toán cọc]  → tạo deposit + payment              │
└──────────────────────────────────────────────────────┘
```
- Là `Sheet`/`Dialog` mobile-friendly; bẫy focus.
- Validate client (schema `@repo/contracts`) + map lỗi server.
- Sau khi gửi yêu cầu: toast + đóng + hiển thị trạng thái trong trang `yeu-cau-thue`.
- Đặt cọc: nếu cần chứng từ, cho upload ảnh trước (PLAN-01 upload) rồi gắn `proofImageMediaId`.

---

## 5. Trang Yêu cầu thuê `/tai-khoan/yeu-cau-thue`

```
┌────────────────────────────────────────────────────────┐
│ Yêu cầu thuê phòng           [Tất cả ▾ trạng thái]      │
├────────────────────────────────────────────────────────┤
│ ┌────────────────────────────────────────────────────┐ │
│ │ [Ảnh phòng] Phòng 203 — Nhà ABC                     │ │
│ │ 14:00, 12/12/2026 · 2 người    [Chờ xác nhận]       │ │
│ │ Dự kiến dọn vào: 20/12/2026                          │ │
│ │ [Xem chi tiết]                  [Huỷ yêu cầu]       │ │
│ └────────────────────────────────────────────────────┘ │
│ ... (cursor load-more)                                  │
└────────────────────────────────────────────────────────┘
```
- Chi tiết: thông tin lịch hẹn, phòng, ghi chú, timeline trạng thái, nút huỷ (khi `pending`/`confirmed`).
- Huỷ dùng `ConfirmDialog` + lý do (nếu API cho phép; hiện cancel không body → chỉ xác nhận).

---

## 6. Trang Cọc `/tai-khoan/coc`

```
┌────────────────────────────────────────────────────────┐
│ Đặt cọc                 [Tất cả ▾ trạng thái]            │
├────────────────────────────────────────────────────────┤
│ ┌────────────────────────────────────────────────────┐ │
│ │ Phòng 203 — Nhà ABC                                 │ │
│ │ Tiền cọc 3.500.000 ₫        [Chờ thanh toán]        │ │
│ │ Hết hạn giữ phòng: 12/12/2026 14:00                 │ │
│ │ [Thanh toán cọc]  [Xem chi tiết]                    │ │
│ └────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────┘
```
- Chi tiết cọc: trạng thái, thời hạn giữ phòng (countdown nếu `pending`), tiền cọc, thanh toán liên quan, nút huỷ (khi `pending`).
- "Thanh toán cọc" → mở `PaymentSheet` (PLAN-09 tái sử dụng) hoặc điều hướng `/tai-khoan/thanh-toan/new?depositId=...`.

> Dùng `useCountdown` (đã có trong `@repo/ui`) cho hạn giữ phòng.

---

## 7. States

| State | Hiển thị |
|---|---|
| Loading list | Skeleton dạng dòng |
| Empty | "Bạn chưa có yêu cầu/cọc nào" + CTA `/tim-phong` |
| Error | Alert + thử lại |
| Huỷ thành công | Toast + cập nhật list (optimistic/invalidate) |
| Cọc hết hạn | Badge "Hết hạn", ẩn nút thanh toán |

---

## 8. Responsive & A11y

- Mobile: list card dọc; sheet full-height.
- Desktop: list dạng bảng nhẹ hoặc card 2 cột; chi tiết panel.
- Form label trên input; date/time dùng input native accessible; `aria-live` cho toast.
- Nút nguy hiểm (huỷ) dùng variant destructive + confirm.

---

## 9. Acceptance criteria

- [ ] BookingSheet 2 tab hoạt động; tạo request/cọc thành công.
- [ ] Payment cọc gửi `Idempotency-Key`, chọn đúng collectionMode theo nhà.
- [ ] List yêu cầu/cọc phân trang cursor + filter trạng thái.
- [ ] Huỷ có confirm + cập nhật UI.
- [ ] Countdown hạn giữ phòng đúng, tôn trọng reduced motion.
- [ ] Đủ states, responsive, a11y, lint + typecheck pass.
