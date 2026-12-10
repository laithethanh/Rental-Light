# PLAN-11 — Move-out & Settlement

> Phase kết thúc hành trình. Mục tiêu: người thuê gửi yêu cầu trả phòng, theo dõi trạng thái, xem quyết toán cọc/minh bạch.

---

## 1. Mục tiêu

- Trang **Trả phòng** (`/tai-khoan/tra-phong`): chọn hợp đồng active, gửi yêu cầu trả phòng, theo dõi trạng thái, huỷ.
- Hiển thị **quyết toán** (`contracts/:id/settlement`) khi có — trong trang trả phòng hoặc chi tiết hợp đồng.
- Liên kết chặt với PLAN-08 (hợp đồng) và PLAN-09 (hóa đơn cuối).

**Phụ thuộc:** PLAN-01, PLAN-06, PLAN-08.

---

## 2. API & shape

- `POST /contracts/:contractId/move-out-requests` `{ expectedMoveOutDate: "YYYY-MM-DD", reason? }`
- `GET /contracts/:contractId/move-out-requests` → `MoveOutRequest[]`
- `POST /move-out-requests/:requestId/cancel`
- `GET /contracts/:contractId/settlement` → `Settlement | null`

**MoveOutRequest**
```ts
{ id, contractId, requestedBy, expectedMoveOutDate, reason|null,
  status: "pending"|"approved"|"rejected"|"canceled"|"completed",
  rejectReason|null, handledBy, handledAt|null, createdAt }
```
**Settlement**
```ts
{ id, contractId, finalBillId|null,
  depositHeld, damageDeduction, unpaidDeduction, otherDeduction,  // chuỗi decimal
  refundAmount, amountDue,
  debtDueDate|null, status: "draft"|"confirmed"|"completed",
  settledBy, settledAt|null, note|null, createdAt, updatedAt }
```

> Chỉ tạo được khi hợp đồng `active`; ngày trả phòng ≥ hôm nay và ≥ `startDate` (API trả `MOVE_OUT_DATE_INVALID`). Không tạo trùng khi đã có yêu cầu active.

---

## 3. Status mapping

**Move-out**
| status | Nhãn | Variant |
|---|---|---|
| pending | "Chờ duyệt" | yellow |
| approved | "Đã duyệt" | indigo |
| completed | "Hoàn tất" | green |
| rejected | "Bị từ chối" | red |
| canceled | "Đã huỷ" | gray |

**Settlement**
| status | Nhãn | Variant |
|---|---|---|
| draft | "Đang lập" | yellow |
| confirmed | "Đã xác nhận" | indigo |
| completed | "Đã quyết toán" | green |

---

## 4. Wireframe

```
┌────────────────────────────────────────────────────────┐
│ Yêu cầu trả phòng                                       │
├────────────────────────────────────────────────────────┤
│ Hợp đồng: Phòng 203 — Nhà ABC (đang hiệu lực)          │
│                                                         │
│ ┌─ Gửi yêu cầu mới ──────────────────────────────────┐ │
│ │ Ngày dự kiến trả phòng *  [dd/mm/yyyy]             │ │
│ │ Lý do                    [textarea]                │ │
│ │ [ Gửi yêu cầu trả phòng ]                          │ │
│ └────────────────────────────────────────────────────┘ │
│                                                         │
│ LỊCH SỬ YÊU CẦU                                         │
│ ┌────────────────────────────────────────────────────┐ │
│ │ Trả phòng 30/01/2027        [Chờ duyệt]            │ │
│ │ Gửi 10/12/2026 · Lý do: chuyển công tác            │ │
│ │ [Huỷ yêu cầu]                                       │ │
│ └────────────────────────────────────────────────────┘ │
│                                                         │
│ QUYẾT TOÁN (khi có)                                     │
│ ┌────────────────────────────────────────────────────┐ │
│ │ Cọc giữ: 3.500.000 ₫                               │ │
│ │ Trừ hư hỏng: 200.000 ₫                             │ │
│ │ Trừ nợ hóa đơn: 0 ₫                                │ │
│ │ Trừ khác: 0 ₫                                      │ │
│ │ ───────────────────────────────────                │ │
│ │ Hoàn lại: 3.300.000 ₫                              │ │
│ │ [Đã xác nhận]                                      │ │
│ └────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────┘
```

---

## 5. Hành vi

### 5.1 Chọn hợp đồng
- Nếu nhiều hợp đồng `active`: dropdown chọn. Nếu 1: tự chọn. Nếu 0: `EmptyState` "Bạn không có hợp đồng đang hiệu lực".

### 5.2 Gửi yêu cầu
- Validate ngày ≥ hôm nay (client) + map lỗi server (`MOVE_OUT_DATE_INVALID`, đã có yêu cầu active → thông báo).
- Thành công → thêm vào lịch sử, reset form, toast.

### 5.3 Huỷ
- Chỉ hiện khi `pending`/`approved`; `ConfirmDialog`; cập nhật list.

### 5.4 Quyết toán
- Fetch settlement khi chọn hợp đồng; nếu `null` → "Chưa có quyết toán — sẽ được lập khi trả phòng".
- Chỉ đọc (tenant không sửa). Hiển thị công thức rõ ràng: cọc − khấu trừ = hoàn lại / còn nợ.
- Nếu `amountDue > 0` → hiện "Còn phải trả: X ₫" + liên kết hóa đơn cuối (nếu có `finalBillId`).
- Dùng `decimal.js` nếu cần kiểm tra tổng; chỉ hiển thị từ API.

---

## 6. States

| State | Hiển thị |
|---|---|
| Không có hợp đồng active | EmptyState + liên kết hợp đồng |
| Đang tải | Skeleton form + lịch sử |
| Đã có yêu cầu active | Disable form + thông báo "Bạn đã có yêu cầu đang xử lý" |
| Settlement null | Thông báo chưa có |
| Lỗi | Alert + thử lại |

---

## 7. Responsive & A11y

- Mobile: form → lịch sử → quyết toán xếp dọc.
- Desktop: 2 cột (form + lịch sử | quyết toán sticky).
- Date input native; label rõ; thông báo lỗi dưới field.
- Bảng quyết toán dùng `dl`/table semantic; số tiền căn phải, có đơn vị.

---

## 8. Acceptance criteria

- [ ] Gửi/huỷ yêu cầu trả phòng đúng máy trạng thái.
- [ ] Chặn ngày không hợp lệ & yêu cầu trùng.
- [ ] Hiển thị lịch sử + trạng thái + lý do từ chối.
- [ ] Hiển thị quyết toán đúng (hoàn lại/còn nợ), chỉ đọc.
- [ ] Đủ states, responsive, a11y, lint + typecheck pass.
