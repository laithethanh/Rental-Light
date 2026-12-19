# PLAN-08 — Phí quản lý (Subscriptions) & Hoá đơn phí quản lý

> Giai đoạn: 08
> Phụ thuộc: PLAN-00
> Quyền: `subscription:manage`
> Route: `/subscriptions`, `/subscription-invoices`

## 1. Mục tiêu

Theo dõi trạng thái phí quản lý theo nhà, xem hoá đơn phí quản lý, kích hoạt đồng bộ kỳ phí khi cần.

## 2. Endpoint

| Method | Path | Query/Body |
|---|---|---|
| GET | `/admin/subscriptions` | `page, limit≤100, status` |
| GET | `/admin/subscriptions/:subscriptionId` | trả `{ subscription }` kèm `invoices[]` |
| GET | `/admin/subscription-invoices` | `page, limit≤100, status, houseId, landlordId` |
| POST | `/admin/subscriptions/sync` | query `houseId?`; trả `{ synced: number }` |

- `status` subscription ∈ `active` \| `warning` \| `locked` \| `canceled`.
- `status` invoice ∈ `pending` \| `paid` \| `overdue` \| `canceled`; invoice `kind` ∈ `regular` \| `adjustment`.
- `SubscriptionInvoice` (types hiện chưa có `kind`): `id, subscriptionId, kind, periodStart, periodEnd, roomCount, pricePerRoom, amount, vatPercent, vatAmount, totalAmount, status, dueDate, paidAt, createdAt`.
- `AdminSubscriptionInvoice` thêm `house: {id, name}`, `landlord: {id, fullName, phone|null}`.
- `LandlordSubscription`: `id, houseId, landlordId, pricePerRoom, roomCount, monthlyAmount, status, currentPeriodStart, currentPeriodEnd, nextDueDate, warnDaysBefore, graceDays, lockedAt, invoices?`.
- API client `subscriptionApi` đã có: `listAdmin`, `getAdmin`, `listAdminInvoices`, `sync`.
- **Bổ sung type** `kind: "regular" | "adjustment"` vào `SubscriptionInvoice` trong `@repo/types/src/subscription.ts`.

## 3. `/subscriptions`

```
┌──────────────────────────────────────────────────────────────┐
│ Phí quản lý                           [⟳ Đồng bộ kỳ phí]     │
│ Tình trạng phí quản lý theo từng nhà.                         │
├──────────────────────────────────────────────────────────────┤
│ [Tất cả][Đang hiệu lực][Sắp quá hạn][Đã khoá][Đã huỷ]         │
├──────────────────────────────────────────────────────────────┤
│ Nhà     │ Chủ trọ │ Trạng thái │ Giá/phòng │ Phòng │/tháng   │ Kỳ hiện tại      │ Hạn kế tiếp │ ⋯ │
│ ────────┼─────────┼────────────┼───────────┼───────┼─────────┼──────────────────┼─────────────┼───┤
│ #88 ↗   │ #1024 ↗ │ ● active   │ 100.000 đ │ 8     │ 800.000 │ 01/03 → 31/03    │ 01/04       │ → │
│ #91 ↗   │ #1031 ↗ │ ● warning  │ 100.000 đ │ 5     │ 500.000 │ 01/03 → 31/03    │ 01/04       │ → │
├──────────────────────────────────────────────────────────────┤
│ Hiển thị 1–20 / 96                       [‹ 1 2 3 … 5 ›]      │
└──────────────────────────────────────────────────────────────┘
```

- Tabs trạng thái; URL sync `?status=&page=`.
- Nhà/Chủ trọ là link tới `/houses/:houseId` (nếu có `house:review`), `/users/:landlordId` (nếu có `accounts:view`).
- Trạng thái dùng `StatusBadge` domain `subscription`: active xanh, warning vàng, locked đỏ, canceled xám.
- Nút **Đồng bộ kỳ phí** (`subscription:manage`): mở modal:
  - Radio "Tất cả nhà" / "Một nhà" (input `houseId` số dương).
  - Cảnh báo "Đồng bộ có thể tạo hoá đơn mới cho kỳ hiện tại theo cấu hình phí quản lý."
  - Gọi `subscriptionApi.sync(houseId)`; toast `Đã đồng bộ ${synced} nhà.`; invalidate `adminKeys.subscriptions*`, `adminKeys.subscriptionInvoices*`, `adminKeys.dashboard`.
- Bấm dòng mở `Sheet` chi tiết (không thêm route):
  - Tổng quan: `monthlyAmount`, `pricePerRoom`, `roomCount`, `warnDaysBefore`, `graceDays`, `lockedAt`, kỳ hiện tại, hạn kế tiếp.
  - Gọi `subscriptionApi.getAdmin(subscription.id)` để lấy `invoices[]`.
  - Bảng hoá đơn: Kỳ, Loại (`regular`/`adjustment`), Số phòng, Tổng tiền, Trạng thái, Hạn, Đã trả lúc.
  - Link "Xem tất cả hoá đơn của nhà" → `/subscription-invoices?houseId=...`.

## 4. `/subscription-invoices`

```
┌──────────────────────────────────────────────────────────────┐
│ Hoá đơn phí quản lý                                          │
│ Hoá đơn định kỳ và điều chỉnh phí quản lý.                    │
├──────────────────────────────────────────────────────────────┤
│ [Tất cả][Chờ trả][Đã trả][Quá hạn][Đã huỷ]                    │
│ [Nhà ID] [Chủ trọ ID]                                         │
├──────────────────────────────────────────────────────────────┤
│ Hoá đơn │ Nhà                │ Chủ trọ        │ Loại │ Kỳ             │ T.Tiền   │ Trạng thái │ Hạn        │ Đã trả     │
│ ────────┼────────────────────┼────────────────┼──────┼────────────────┼──────────┼────────────┼────────────┼────────────┤
│ #1203   │ Nhà trọ Minh Anh   │ Nguyễn Văn A   │ ~    │ 01/03 → 31/03  │ 880.000  │ ● pending  │ 05/04      │ —          │
│         │ #88 ↗              │ #1024 · 0901.. │      │                │          │            │            │            │
├──────────────────────────────────────────────────────────────┤
│ Hiển thị 1–20 / 312                      [‹ 1 2 3 … 16 ›]     │
└──────────────────────────────────────────────────────────────┘
```

- Tabs trạng thái; filter `houseId`, `landlordId` (input số, submit Enter/blur, reset page). URL sync.
- Cột: ID (`font-mono`), Nhà (tên + link `#id`), Chủ trọ (tên + `#id` + phone, link), Loại (badge `regular` "Định kỳ" / `adjustment` "Điều chỉnh"), Kỳ (`periodStart → periodEnd`), Tiền (tổng `totalAmount`, sub-line `amount + VAT`), Trạng thái (`StatusBadge` domain `subscription_invoice`), Hạn (`dueDate`), Đã trả (`paidAt`).
- Expand row: `roomCount`, `pricePerRoom`, `amount`, `vatPercent`, `vatAmount`, `totalAmount`, `createdAt`.
- Không có mutation trên hoá đơn (thanh toán thuộc về chủ trọ → ghi chú "Chủ trọ thanh toán qua cổng VNPay").

## 5. Trạng thái & lỗi

- Skeleton 8 dòng; empty theo tab; error retry; 403 `ForbiddenState`.
- `SUBSCRIPTION_NOT_FOUND` trong sheet → thông báo + đóng sheet.
- 429 → chờ theo `Retry-After`.

## 6. Checklist implement

- [ ] Thêm `kind` vào `SubscriptionInvoice` type.
- [ ] `AdminSubscriptionsPage` + tabs + Sheet chi tiết + modal sync.
- [ ] `AdminSubscriptionInvoicesPage` + tabs + filter houseId/landlordId + expand.
- [ ] Link chéo nhà/chủ trọ có permission gate.
- [ ] Invalidate keys sau sync.
- [ ] Typecheck/lint.

## 7. Acceptance criteria

- Danh sách subscription/invoice lọc đúng query backend, không tự bịa thêm filter.
- Modal sync gọi đúng `POST /admin/subscriptions/sync` (có/không `houseId`) và hiển thị số nhà đã đồng bộ.
- Sheet hiển thị hoá đơn từ endpoint chi tiết.
- Invoice hiển thị đúng `kind` và số tiền dạng chuỗi format.
