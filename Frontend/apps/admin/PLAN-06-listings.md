# PLAN-06 — Duyệt tin đăng

> Giai đoạn: 06
> Phụ thuộc: PLAN-00
> Quyền: `listing:moderate` (xem/duyệt/từ chối/ẩn/bỏ ẩn); đọc chi tiết dùng `GET /listings/:listingId` (yêu cầu `listing:view`, admin có sẵn)
> Route: `/listings`, `/listings/:listingId`

## 1. Mục tiêu

Kiểm duyệt tin đăng: duyệt/từ chối tin `pending_review`, ẩn tin đã đăng (`published`/`expired`), bỏ ẩn tin bị admin ẩn.

## 2. Endpoint

| Method | Path | Ghi chú |
|---|---|---|
| GET | `/admin/listings?page&limit&status&category&search&userId` | `listing:moderate` |
| GET | `/listings/:listingId` | trả `{ listing: AdminListingDetail }`; dùng cho chi tiết |
| POST | `/admin/listings/:listingId/approve` | chỉ `pending_review` |
| POST | `/admin/listings/:listingId/reject` `{ reason }` | chỉ `pending_review`, reason 3–500 |
| POST | `/admin/listings/:listingId/hide` `{ reason? }` | chỉ `published`/`expired`; reason ≤ 500 |
| POST | `/admin/listings/:listingId/restore` | chỉ `hidden` + `hiddenByAdmin = true` |

- Query: `status` ∈ `LISTING_STATUSES`: `draft`, `pending_payment`, `pending_review`, `published`, `expired`, `rejected`, `hidden`, `canceled`. `category` ∈ `LISTING_CATEGORIES`. `search` ≤ 200 (tìm `title`/`address`). `userId` (số dương).
- **Không có** endpoint admin riêng cho detail và không có filter `tier`/`houseId` — chỉ dùng đúng các tham số trên.
- `listingApi` hiện có: `listAdmin`, `getAdminDetail`, `approve`, `reject`, `adminHide`. **Bổ sung** `adminRestore(listingId)` vào `@repo/api-client/src/listing.ts` (`POST /admin/listings/:listingId/restore` → `{ listing }`).

## 3. Danh sách `/listings`

```
┌──────────────────────────────────────────────────────────────┐
│ Duyệt tin đăng                                               │
│ Duyệt tin mới và xử lý tin vi phạm.                           │
├──────────────────────────────────────────────────────────────┤
│ [Tất cả][Chờ duyệt 12][Đã đăng][Bị từ chối][Đã ẩn][Hết hạn]   │
│ [🔍 Tiêu đề / địa chỉ] [Loại tin ▾] [Người đăng ID]           │
├──────────────────────────────────────────────────────────────┤
│ Tin đăng               │ Người đăng │ Giá / Cọc │ Gói  │ Trạng thái │ Hết hạn │ ⋯ │
│ ───────────────────────┼────────────┼───────────┼──────┼────────────┼─────────┼───┤
│ Cho thuê 2PN gần ĐH    │ #1024      │ 5.500.000 │ VIP  │ ● Chờ duyệt│ —       │ → │
│ Quận 10 · 45 m²        │            │ 5.000.000 │      │            │         │   │
├──────────────────────────────────────────────────────────────┤
│ Hiển thị 1–20 / 210                     [‹ 1 2 3 … 11 ›]      │
└──────────────────────────────────────────────────────────────┘
```

- Tabs mặc định `pending_review`; map status sang nhãn `StatusBadge` domain `listing`.
- Filter `category` bằng `Select`; `userId` bằng input số (submit on Enter/blur), không tự bịa.
- Cột: Tin đăng (title + address, category icon), Người đăng (`userId`), Giá/Cọc (`formatMoney`, tiền trả chuỗi), Gói (`tier` + `packageId`), Trạng thái, Hết hạn (`expiresAt`), action menu nhanh (Duyệt/Từ chối Ẩn/Bỏ ẩn tuỳ trạng thái).
- Row click → `/listings/:id`. URL sync `?status=&category=&q=&userId=&page=`.

## 4. Chi tiết `/listings/:listingId`

```
┌──────────────────────────────────────────────────────────────┐
│ ← Duyệt tin / Cho thuê 2PN gần ĐH        [Ẩn] [Từ chối] [Duyệt]│
│ #501 · ● Chờ duyệt · gói VIP · hết hạn 12/04/2026             │
├──────────────────────────────────────────────────────────────┤
│ Ảnh tin (4)                                                   │
│ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐                  │
│ │ ảnh 1  │ │ ảnh 2  │ │ ảnh 3  │ │ ảnh 4  │                  │
│ └────────┘ └────────┘ └────────┘ └────────┘                  │
├───────────────────────────────┬──────────────────────────────┤
│ Thông tin tin                 │ Người đăng & gói             │
│ Tiêu đề     Cho thuê 2PN...   │ Người đăng  #1024            │
│ Loại tin    Căn hộ            │ Nhà         #88              │
│ Giá         5.500.000 đ/tháng │ Phòng       #12              │
│ Cọc         5.000.000 đ       │ Gói         VIP · #3         │
│ Diện tích   45 m²             │ Lượt xem    128              │
│ Địa chỉ     12 Lê Lợi, Q.10   │ Trạng thái  ● Chờ duyệt      │
│ Tỉnh/TP     TP. Hồ Chí Minh   │ Duyệt bởi   —                │
│ Mô tả       ...               │ Duyệt lúc   —                │
│ Tiện ích    [máy lạnh][wifi]  │ Lý do từ chối: —             │
│                               │ Ẩn bởi admin: Không          │
│                               │ Lý do ẩn: —                  │
├───────────────────────────────┴──────────────────────────────┤
│ Đơn đăng tin (2)                                             │
│ Mã đơn  │ Loại  │ Gói  │ Trạng thái │ Số tiền │ Tạo lúc       │
│ LSP-001 │ new   │ VIP  │ ● success  │ 550.000 │ 12/03 09:10   │
└──────────────────────────────────────────────────────────────┘
```

- Dữ liệu lấy từ `AdminListingDetail`: toàn bộ field `serializeListing` + `images[]` (signed `url`), `amenities[]` (`id`, `name`, `icon`), `orders[]` (mã đơn, loại, gói, trạng thái, số tiền, thời gian).
- Gallery lightbox như PLAN-05. Field null ẩn gọn, không hiện "undefined".
- Action theo trạng thái (khớp backend):
  - `pending_review`: "Duyệt" (`ConfirmDialog`), "Từ chối" (modal lý do).
  - `published` / `expired`: "Ẩn tin" (modal lý do tuỳ chọn).
  - `hidden` + `hiddenByAdmin`: "Bỏ ẩn" (`ConfirmDialog`).
  - Còn lại: chỉ xem.
- Link phụ: "Xem chủ trọ" → `/users/:userId` (nếu có `accounts:view`), "Xem nhà" → `/houses/:houseId` (nếu có `house:review`).

## 5. Modal hành động

- **Duyệt**: xác nhận; hiển thị `expiresAt` dự kiến theo `durationDays` của gói nếu có, ghi chú "Hết hạn tính lại theo thời hạn gói".
- **Từ chối**: `Textarea` bắt buộc 3–500 ký tự, đếm ký tự.
- **Ẩn**: `Textarea` tuỳ chọn ≤ 500; cảnh báo "Tin sẽ bị ẩn khỏi công khai và chủ tin không thể tự hiện lại".
- **Bỏ ẩn**: xác nhận; ghi chú "Nếu `expiresAt` đã qua, tin sẽ chuyển `expired`".

## 6. Lỗi nghiệp vụ

| Mã | UI |
|---|---|
| `LISTING_INVALID_STATE` | Toast "Tin đăng đã thay đổi trạng thái" + refetch |
| `REASON_REQUIRED` (hoặc lỗi zod 3 ký tự) | Lỗi field lý do từ chối |
| `LISTING_NOT_FOUND` | `NotFoundState` |
| `FORBIDDEN` | `ForbiddenState` (thiếu `listing:moderate`) |

## 7. Trạng thái

- List: skeleton 8 dòng; empty theo tab; error retry.
- Detail: skeleton gallery + info + orders; ảnh lazy-load; lightbox cleanup phím `Esc`.
- Mutation: disable nút + spinner; đóng modal; invalidate `adminKeys.listings*`, `adminKeys.listing(id)`, `adminKeys.dashboard`; toast từ message backend.

## 8. Checklist implement

- [ ] Thêm `adminRestore` vào `@repo/api-client/src/listing.ts` + type check.
- [ ] `AdminListingsPage` (thay trang cũ) + tabs/status/category/search/userId/pagination.
- [ ] `AdminListingDetailPage` + gallery lightbox + amenities + orders table.
- [ ] Modal reject/hide; confirm approve/restore.
- [ ] Ẩn action theo trạng thái + quyền `listing:moderate`.
- [ ] Invalidate query keys.
- [ ] Typecheck/lint.

## 9. Acceptance criteria

- Duyệt/từ chối chỉ hiện với `pending_review`; ẩn chỉ với `published`/`expired`; bỏ ẩn chỉ với `hidden` + admin ẩn.
- Lý do từ chối 3–500, lý do ẩn ≤ 500; lỗi hiển thị đúng field.
- Ảnh dùng signed URL; đơn đăng tin hiển thị đúng dữ liệu `orders`.
- Không gọi endpoint không tồn tại; không thêm filter `tier`/`houseId`.
