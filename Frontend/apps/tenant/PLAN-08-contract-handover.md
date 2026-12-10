# PLAN-08 — Contract & Handover

> Phase an tâm pháp lý. Mục tiêu: người thuê xem/hiểu hợp đồng, người ở, lịch sử tăng giá, và ký biên bản bàn giao.

---

## 1. Mục tiêu

- Trang **Hợp đồng** (`/tai-khoan/hop-dong`): danh sách hợp đồng (active/finished/terminated...).
- Trang **Chi tiết hợp đồng** (`/tai-khoan/hop-dong/[id]`): điều khoản, phòng/nhà, người ở, lịch sử đổi giá, biên bản bàn giao, PDF (nếu có), nút ký bàn giao.
- Wrapper cho trạng thái `pending_signature` (cần ký) rõ ràng.

**Phụ thuộc:** PLAN-01, PLAN-06.

---

## 2. API & shape

- `GET /contracts?status&page&limit` → `{ items: ContractRow[], total, page, limit }`
- `GET /contracts/:contractId` → `ContractDetail`
- `GET /contracts/:contractId/occupants`
- `GET /contracts/:contractId/rent-changes`
- `GET /contracts/:contractId/handovers`
- `POST /handovers/:handoverId/sign`
- File hợp đồng: `contractPdfMediaId` → lấy URL ký qua `GET /files/signed-url`.

**ContractRow**
```ts
{
  id, contractCode, status, startDate, endDate,
  monthlyRent: string, depositAmount: string,
  paymentCycle, paymentDueDay, noticeDays,
  signedAt, terminatedAt, terminationReason,
  contractPdfMediaId, note, createdBy, renewedFromContractId,
  createdAt, updatedAt,
  room: { id, roomNumber, house: { id, name, slug, address } },
  tenant: { id, fullName, phone|null },
  landlord: { id, fullName, phone }
}
```
**ContractDetail** = ContractRow + `occupants[]`, `rentChanges[]`, `handovers[]`.
**Handover** = `{ id, type: "move_in"|"move_out", handoverAt, note, tenantSignedAt|null, landlordSignedAt|null, items: [{ itemName, conditionStatus, note, photoMediaId }] }`
**Occupant** = `{ id, fullName, phone|null(gated), isRepresentative, moveInDate, moveOutDate, residenceStatus, ... }` — dữ liệu nhạy cảm (CCCD) chỉ hiện với người có quyền.

> Lưu ý: `/contracts` trả **object** `{items,total,page,limit}` (không phải mảng). Dùng `api.get` và đọc `.items`; kiểm tra envelope thực tế khi implement.

---

## 3. Trạng thái hợp đồng → nhãn

| status | Nhãn | Variant |
|---|---|---|
| draft | "Bản nháp" | gray |
| pending_signature | "Chờ ký" | yellow |
| active | "Đang hiệu lực" | green |
| finished | "Đã kết thúc" | gray |
| terminated | "Đã chấm dứt" | red |
| liquidated | "Đã thanh lý" | gray |

---

## 4. Wireframe — Danh sách

```
┌────────────────────────────────────────────────────────┐
│ Hợp đồng của tôi                [Tất cả ▾ trạng thái]    │
├────────────────────────────────────────────────────────┤
│ ┌────────────────────────────────────────────────────┐ │
│ │ Phòng 203 — Nhà ABC · Quận 7                       │ │
│ │ Mã: HD-2026-0012            [Đang hiệu lực]        │ │
│ │ 01/07/2026 → 30/06/2027 · 3.500.000 ₫/tháng        │ │
│ │ [Xem chi tiết]                                     │ │
│ └────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────┘
```

## 5. Wireframe — Chi tiết

```
┌────────────────────────────────────────────────────────┐
│ ← Hợp đồng / HD-2026-0012            [Đang hiệu lực]    │
├────────────────────────────────────────────────────────┤
│ ┌─ Thông tin chung ──────────────┐ ┌─ Tài chính ───────┐│
│ │ Nhà ABC — Phòng 203            │ │ Tiền thuê 3.5tr   ││
│ │ Địa chỉ: ...                   │ │ Cọc 3.5tr         ││
│ │ Bắt đầu 01/07/2026             │ │ Kỳ TT: 1 tháng    ││
│ │ Kết thúc 30/06/2027            │ │ Hạn đóng: ngày 5  ││
│ │ Báo trước: 30 ngày             │ │ Báo trước: 30 ngày││
│ └────────────────────────────────┘ └───────────────────┘│
│                                                         │
│ Người ở (3)                                             │
│ • Nguyễn Văn A (đại diện) · 090...                      │
│ • Trần Thị B                                             │
│ • Lê Văn C                                               │
│                                                         │
│ Lịch sử điều chỉnh giá                                  │
│ 01/01/2027: 3.500.000 → 3.700.000 ₫ (lý do...)          │
│                                                         │
│ Biên bản bàn giao                                       │
│ ┌ Bàn giao vào (12/07/2026) ─────────────────────────┐ │
│ │ Đã ký: Chủ nhà ✓   Người thuê ✓                     │ │
│ │ [Xem biên bản]                                       │ │
│ └──────────────────────────────────────────────────────┘ │
│ ┌ Bàn giao ra ───────────────────────────────────────┐  │
│ │ Chưa có / Chờ ký người thuê  [Ký biên bản]          │  │
│ └──────────────────────────────────────────────────────┘ │
│                                                         │
│ [Tải hợp đồng PDF]  [Yêu cầu trả phòng →]              │
└────────────────────────────────────────────────────────┘
```

---

## 6. Hành vi

- **PDF:** nếu `contractPdfMediaId` → nút tải gọi `/files/signed-url`, mở tab mới. Nếu quá hạn URL, refetch.
- **Ký bàn giao:** `POST /handovers/:id/sign`; chỉ hiện nút khi `tenantSignedAt === null` và hợp đồng ở trạng thái phù hợp. Sau ký → refresh detail.
- **Người ở:** ẩn dữ liệu nhạy cảm khi API trả `null` (không tự bịa); hiển thị "Chỉ chủ nhà xem".
- **Yêu cầu trả phòng:** nút điều hướng `/tai-khoan/tra-phong?contractId=...` (PLAN-11), chỉ khi `active`.
- **Lịch sử giá & bàn giao:** timeline; empty → "Chưa có điều chỉnh".

---

## 7. States

| State | Hiển thị |
|---|---|
| Loading | Skeleton card/chi tiết |
| Empty list | "Bạn chưa có hợp đồng" + CTA tìm phòng |
| 404 | "Không tìm thấy hợp đồng" |
| Lỗi file | "Không tải được tệp, thử lại" |
| Ký lỗi | Alert inline, giữ trạng thái |

---

## 8. Responsive & A11y

- Mobile: thông tin chung → tài chính xếp dọc; người ở dạng list; bàn giao dạng card.
- Desktop: 2 cột thông tin; sticky action bar phải (PDF, trả phòng).
- Bảng/timeline dùng semantic (`dl` cho cặp label-value).
- Nút ký có mô tả rõ hành động + trạng thái sau khi ký.

---

## 9. Acceptance criteria

- [ ] Danh sách + chi tiết hợp đồng render đúng shape API.
- [ ] Tải PDF qua signed URL; xử lý lỗi/hết hạn.
- [ ] Ký biên bản bàn giao cập nhật UI đúng.
- [ ] Ẩn dữ liệu nhạy cảm khi null.
- [ ] Điều hướng yêu cầu trả phòng đúng.
- [ ] Đủ states, responsive, a11y, lint + typecheck pass.
