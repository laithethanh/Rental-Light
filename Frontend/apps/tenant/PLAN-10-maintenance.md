# PLAN-10 — Maintenance (Báo sự cố)

> Phase hỗ trợ. Mục tiêu: người thuê báo sự cố kèm ảnh, theo dõi tiến độ, trao đổi với chủ nhà/nhân viên trong một luồng rõ ràng.

---

## 1. Mục tiêu

- Trang **Sự cố** (`/tai-khoan/su-co`): danh sách, lọc theo trạng thái/ưu tiên, nút báo mới.
- Trang **Tạo sự cố** (`/tai-khoan/su-co/moi`): form + upload ảnh.
- Trang **Chi tiết** (`/tai-khoan/su-co/[id]`): thông tin, ảnh, timeline trạng thái, bình luận, huỷ.

**Phụ thuộc:** PLAN-01, PLAN-06, PLAN-08 (cần contract active).
**Giới hạn nghiệp vụ:** chỉ tạo được khi có hợp đồng `active` (API trả `MAINTENANCE_NO_ACTIVE_CONTRACT` nếu không).

---

## 2. API & shape

- `POST /maintenance-requests` `{ contractId, title, description?, priority, imageMediaIds? }`
- `GET /me/maintenance-requests?status&priority&page&limit` → `{ items, page, limit, total }`
- `GET /maintenance-requests/:requestId` → row + `images[]`, `comments[]`
- `POST /maintenance-requests/:requestId/cancel`
- `POST /maintenance-requests/:requestId/comments` `{ message }`
- `POST /maintenance-requests/:requestId/images` `{ imageMediaIds[] }`

**MaintenanceRequest**
```ts
{
  id, roomId, contractId|null, tenantId, title, description|null,
  priority: "low"|"medium"|"high"|"urgent",
  status: "open"|"assigned"|"processing"|"fixed"|"rejected"|"canceled",
  assignedTo|null, rejectReason|null, estimatedCost|null, actualCost|null,
  costBearer: "landlord"|"tenant"|"none", chargeBillId|null, resolvedAt|null,
  createdAt, updatedAt,
  roomNumber, houseId, houseName, tenantName, tenantPhone|null, assigneeName|null
}
```
**Detail** thêm: `images: [{id, mediaId, url|null, createdAt}]`, `comments: [{id,userId,message,createdAt,author:{id,fullName}}]`.

---

## 3. Status & priority mapping

**Status**
| status | Nhãn | Variant |
|---|---|---|
| open | "Mới gửi" | yellow |
| assigned | "Đã phân công" | indigo |
| processing | "Đang xử lý" | indigo |
| fixed | "Đã sửa xong" | green |
| rejected | "Bị từ chối" | red |
| canceled | "Đã huỷ" | gray |

**Priority**
| priority | Nhãn | Màu |
|---|---|---|
| low | "Thấp" | gray |
| medium | "Trung bình" | indigo |
| high | "Cao" | yellow |
| urgent | "Khẩn cấp" | red |

---

## 4. Wireframe — Danh sách

```
┌────────────────────────────────────────────────────────┐
│ Sự cố                          [+ Báo sự cố]            │
│ [Tất cả ▾ trạng thái]  [Tất cả ▾ ưu tiên]               │
├────────────────────────────────────────────────────────┤
│ ┌────────────────────────────────────────────────────┐ │
│ │ Vòi nước rỉ trong nhà tắm        [Đang xử lý]       │ │
│ │ Ưu tiên: Cao · Phòng 203 · 2 ảnh                    │ │
│ │ Gửi lúc 10:20, 08/12/2026 · 2 bình luận             │ │
│ │ [Xem chi tiết]                                      │ │
│ └────────────────────────────────────────────────────┘ │
│ ┌────────────────────────────────────────────────────┐ │
│ │ Bóng đèn hành lang cháy           [Đã sửa xong]     │ │
│ └────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────┘
```

## 5. Wireframe — Tạo sự cố

```
┌────────────────────────────────────────────────────────┐
│ ← Báo sự cố                                            │
├────────────────────────────────────────────────────────┤
│ Phòng: 203 — Nhà ABC (hợp đồng đang hiệu lực)          │
│ Tiêu đề *            [...............................]  │
│ Mô tả chi tiết       [textarea nhiều dòng]             │
│ Mức ưu tiên *        ( ) Thấp (•) TB ( ) Cao ( ) Khẩn  │
│ Ảnh đính kèm (≤10)   [+ Thêm ảnh]  [thumb][thumb]      │
│ [ Gửi yêu cầu ]                                        │
└────────────────────────────────────────────────────────┘
```

---

## 6. Wireframe — Chi tiết

```
┌────────────────────────────────────────────────────────┐
│ ← Sự cố / #vòi nước            [Đang xử lý]  [Huỷ]     │
│ Phòng 203 — Nhà ABC · Ưu tiên Cao · 08/12/2026         │
├────────────────────────────────────────────────────────┤
│ Mô tả: Vòi nước trong nhà tắm bị rỉ từ sáng...         │
│ ẢNH: [thumb] [thumb] [thumb]  → lightbox               │
├────────────────────────────────────────────────────────┤
│ TIẾN ĐỘ                                                │
│ ● Mới gửi (08/12 10:20)                                │
│ ● Đã phân công cho anh Bảo (08/12 11:00)              │
│ ● Đang xử lý (08/12 14:00)                             │
│ ○ Đã sửa xong                                          │
├────────────────────────────────────────────────────────┤
│ TRAO ĐỔI                                               │
│ [Chủ nhà] Chiều nay mình qua nhé.     08/12 12:00      │
│ [Bạn]     Vâng, em ở nhà từ 5h.       08/12 12:05      │
│ ┌────────────────────────────────────────────────────┐ │
│ │ [Nhập bình luận...]                          [Gửi] │ │
│ └────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────┘
```

---

## 7. Hành vi

### 7.1 Tạo sự cố
- `contractId`: tự lấy từ hợp đồng `active` (nếu 1 hợp đồng) hoặc cho chọn (nếu nhiều — hiếm). Nếu không có → `EmptyState` "Bạn cần hợp đồng đang hiệu lực".
- Upload ảnh trước khi submit: `POST /uploads/proxy/maintenance_image` (mỗi ảnh) → `mediaId[]` → `imageMediaIds`.
- Validate: title bắt buộc ≤255, description ≤5000, ảnh ≤10.
- Thành công → điều hướng chi tiết + toast.

### 7.2 Comment
- Gửi `{message}` ≤2000; optimistic append (có rollback nếu lỗi); disable khi đang gửi.
- Realtime tuỳ chọn: dùng socket nếu có (`Backend/src/sockets`); nếu chưa, polling nhẹ hoặc refetch khi focus.

### 7.3 Huỷ
- Chỉ khi `open`/`assigned` (theo máy trạng thái). `ConfirmDialog` + cập nhật list.

### 7.4 Ảnh
- Hiển thị qua `url` (đã ký) từ API detail; nếu null → placeholder.
- Lightbox dùng chung từ PLAN-04.

---

## 8. States

| State | Hiển thị |
|---|---|
| Chưa có hợp đồng active | EmptyState + CTA liên hệ/xem hợp đồng |
| Loading | Skeleton list/detail |
| Empty list | "Chưa có sự cố nào" + CTA báo sự cố |
| Lỗi upload | Hiển thị ảnh lỗi, cho xoá/thử lại |
| Gửi comment lỗi | Giữ nội dung, toast lỗi |

---

## 9. Responsive & A11y

- Mobile: form full-width, ảnh grid 3 cột thumb, comment list dọc.
- Desktop: chi tiết 2 cột (nội dung | trao đổi sticky).
- Upload có label rõ, hỗ trợ kéo-thả ở desktop và chọn từ máy mobile; preview có nút xoá (aria-label).
- Priority dùng radio group có label; timeline semantic `<ol>`.

---

## 10. Acceptance criteria

- [ ] Tạo sự cố với ảnh (upload trước) thành công; chặn khi không có hợp đồng active.
- [ ] Danh sách lọc theo status/priority + phân trang.
- [ ] Chi tiết hiển thị timeline + comments + ảnh lightbox.
- [ ] Gửi bình luận cập nhật UI; huỷ đúng trạng thái.
- [ ] Đủ states, responsive, a11y, lint + typecheck pass.
