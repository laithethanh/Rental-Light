# PLAN-10 — Kiểm duyệt đánh giá

> Giai đoạn: 10
> Phụ thuộc: PLAN-00
> Quyền: `review:moderate`
> Route: `/reviews`

## 1. Mục tiêu

Xem và ẩn/hiện đánh giá của người thuê đối với nhà. Backend không có endpoint chi tiết riêng → dùng expand row.

## 2. Endpoint

| Method | Path | Dữ liệu |
|---|---|---|
| GET | `/admin/reviews` | `page, limit≤100, status, houseId, rating(1–5), search≤100` |
| PATCH | `/admin/reviews/:reviewId/status` | body `{ status: 'visible' \| 'hidden' }` |

- `status` ∈ `visible` \| `hidden`.
- `search` khớp `comment` hoặc `landlordReply`.
- `review`: `id, houseId, userId, contractId, rating, comment, status, landlordReply, repliedAt, createdAt, updatedAt, user: {id, fullName, phone, email}|null, house: {id, name, slug}|null`.
- `PATCH` cùng trạng thái hiện tại là no-op (backend trả lại review); UI luôn gửi trạng thái đối lập.

## 3. Bố cục

```
┌──────────────────────────────────────────────────────────────┐
│ Đánh giá                                                     │
│ Kiểm duyệt đánh giá của người thuê.                           │
├──────────────────────────────────────────────────────────────┤
│ [Tất cả][Hiển thị 120][Đang ẩn 3]                             │
│ [🔍 Nội dung / phản hồi] [Nhà ID] [★ 1–5 ▾]                  │
├──────────────────────────────────────────────────────────────┤
│ ID    │ Người đánh giá  │ Nhà             │ Sao      │ Nội dung         │ Trạng thái │ Tạo lúc │ ⋯ │
│ ──────┼─────────────────┼─────────────────┼──────────┼──────────────────┼────────────┼─────────┼───┤
│ #8001 │ Nguyễn Văn A    │ Nhà trọ Minh Anh│ ★★★★★ 5  │ "Phòng sạch..."  │ ● visible  │ 12/03   │ ▾ │
│       │ #1024           │ #88 ↗           │          │                  │            │         │   │
│ ├─ Mở rộng: toàn bộ nội dung + phản hồi chủ trọ (12/03 14:00)                            │
│      [Xem hợp đồng #55] (text)              [Ẩn đánh giá]                                  │
└──────────────────────────────────────────────────────────────┘
```

- Tabs trạng thái; filter `houseId` (input số), `rating` (`Select` 1–5), `search` debounce 300ms. URL sync `?status=&houseId=&rating=&q=&page=`.
- Cột: ID (`font-mono`), Người đánh giá (`user.fullName` + `#userId`, fallback `#userId`; link `/users/:id` nếu có `accounts:view`), Nhà (`house.name` + `#houseId`; link `/houses/:houseId` nếu có `house:review`), Sao (5 icon `Star`, sao vàng cho ≤ `rating`, `aria-label="5 trên 5"`), Nội dung (line-clamp 2, giữ xuống dòng), Trạng thái (`StatusBadge` domain `review`), Tạo lúc (`createdAt`), nút expand (chevron).
- Expand row: `comment` đầy đủ (whitespace-pre-line), `landlordReply` + `repliedAt` (nếu có, styled block trích dẫn), `contractId`, `updatedAt`; nút **Ẩn đánh giá** (khi `visible`) hoặc **Hiện lại** (khi `hidden`).
- Không có nút xoá đánh giá; không có nội dung ảnh (API không trả).

## 4. Hành động

- Ẩn: `ConfirmDialog` — "Đánh giá sẽ không còn hiển thị công khai; người thuê nhận thông báo."
- Hiện lại: `ConfirmDialog` — "Đánh giá sẽ hiển thị công khai trở lại."
- Thành công: toast message backend + invalidate `adminKeys.reviews*`, `adminKeys.dashboard`.
- Lỗi: `REVIEW_NOT_FOUND` → toast + refetch; `STATE_CONFLICT`/409 → refetch; 403 → `ForbiddenState`.

## 5. Trạng thái

- Skeleton 8 dòng; empty theo tab ("Chưa có đánh giá"); error retry.
- Expand không gọi thêm API.
- Pagination chuẩn; reset page khi đổi filter.

## 6. Checklist implement

- [ ] `AdminReviewsPage` + tabs/filter/expand + star rating.
- [ ] Modal ẩn/hiện + mutation + invalidate.
- [ ] Link user/house theo permission.
- [ ] A11y: nút expand có `aria-expanded`, sao có nhãn.
- [ ] Typecheck/lint.

## 7. Acceptance criteria

- Ẩn/hiện đúng trạng thái đối lập và UI cập nhật ngay.
- Tìm kiếm khớp cả `comment` và `landlordReply` (theo backend).
- Không gọi endpoint chi tiết không tồn tại.
- Không tràn layout với đánh giá dài (line-clamp + expand).
