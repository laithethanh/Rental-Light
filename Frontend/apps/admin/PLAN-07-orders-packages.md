# PLAN-07 — Đơn đăng tin, Gói & Giá đẩy tin

> Giai đoạn: 07
> Phụ thuộc: PLAN-00
> Quyền: `listing:moderate` (đơn đăng tin), `listing:price_manage` (gói & giá đẩy tin)
> Route: `/orders`, `/packages`

## 1. Mục tiêu

- `/orders`: tra cứu đơn mua gói đăng tin / gia hạn / đẩy tin.
- `/packages`: cấu hình gói đăng tin và giá đẩy tin (chỉ đọc + sửa, không tạo/xoá vì backend không có endpoint).

## 2. Endpoint

### Đơn đăng tin
| Method | Path | Query |
|---|---|---|
| GET | `/admin/orders` | `page, limit≤100, status, orderType, listingId, userId, search` |

- `status` ∈ `pending` \| `success` \| `failed` \| `canceled`; `orderType` ∈ `new` \| `renew` \| `boost`.
- `search` ≤ 200: khớp `orderCode` hoặc `listing.title`.
- Dòng trả về `AdminListingOrder`: `id, orderCode, listingId, packageId, tier, durationDays, orderType, boostDays, amount, vatPercent, vatAmount, totalAmount, status, provider, paidAt, expiresAt, createdAt` + `userId`, `listing: {id,title,slug,status}|null`, `package: {id,code,name,tier}|null`.
- Không có endpoint chi tiết đơn và không có mutation đơn.

### Gói & giá đẩy tin
| Method | Path | Quyền |
|---|---|---|
| GET | `/admin/listing-packages` | `listing:price_manage` |
| PATCH | `/admin/listing-packages/:packageId` `{ name?, tier?, category?, durationDays?, price?, isActive?, sortOrder? }` | `listing:price_manage` |
| GET | `/admin/listing-boost-prices` | `listing:price_manage` |
| PATCH | `/admin/listing-boost-prices/:packageId` `{ price, durationDays?, isActive? }` | `listing:price_manage` |

- Package: `name` 2–100, `tier` `normal|vip`, `category` enum nullable, `durationDays` 1–365, `price` money string, `isActive` bool, `sortOrder` 0–1000.
- Boost price: `price` money (bắt buộc), `durationDays` 1–365 (mặc định 7), `isActive` bool.
- API client hiện có đủ: `listAdminPackages`, `updateAdminPackage`, `listAdminOrders`, `listAdminBoostPrices`, `updateAdminBoostPrice`.

## 3. `/orders` — bố cục

```
┌──────────────────────────────────────────────────────────────┐
│ Đơn đăng tin                                                 │
│ Lịch sử mua gói, gia hạn và đẩy tin.                          │
├──────────────────────────────────────────────────────────────┤
│ [Tất cả][Chờ trả][Thành công][Thất bại][Đã huỷ]               │
│ [🔍 Mã đơn / tiêu đề tin] [Loại ▾ new renew boost]            │
├──────────────────────────────────────────────────────────────┤
│ Mã đơn     │ Tin đăng        │ Người mua │ Loại  │ Gói  │ T.Tiền   │ Trạng thái │ Tạo lúc │ ⋯ │
│ ───────────┼─────────────────┼───────────┼───────┼──────┼──────────┼────────────┼─────────┼───┤
│ LSP-2026-1 │ Cho thuê 2PN... │ #1024     │ new   │ VIP  │ 5.550.000│ ● pending  │ 12/03   │ → │
├──────────────────────────────────────────────────────────────┤
│ Hiển thị 1–20 / 58                       [‹ 1 2 3 ›]          │
└──────────────────────────────────────────────────────────────┘
```

- Tabs trạng thái mặc định tất cả; đếm được thì gọi thêm? **Không** — backend không trả count theo trạng thái, nên tab chỉ hiển thị nhãn (không bịa số).
- Cột: Mã đơn (`font-mono`), Tin đăng (title + link `/listings/:listingId` nếu có quyền), Người mua (`userId` → `/users/:userId` nếu có `accounts:view`), Loại (`orderType` + `boostDays` nếu `boost`), Gói (code/name + `tier`), Tổng tiền (`formatMoney(totalAmount)`), Trạng thái (`StatusBadge` domain `listing_order`), Tạo lúc (`createdAt`), Hết hạn (`expiresAt`).
- Expand row (chevron) hiện chi tiết: `amount`, `vatPercent`, `vatAmount`, `totalAmount`, `durationDays`, `provider`, `paidAt`, `listingId`, `packageId`.
- Search debounce 300ms; reset page khi đổi filter. URL sync `?status=&orderType=&q=&page=`.

## 4. `/packages` — bố cục

```
┌──────────────────────────────────────────────────────────────┐
│ Gói đăng tin & giá đẩy tin                                   │
│ Cấu hình giá bán gói và giá đẩy tin.                          │
├──────────────────────────────────────────────────────────────┤
│ GÓI ĐĂNG TIN (6)                                             │
│ ┌──────────────────────────────────────────────────────────┐ │
│ │ Mã     │ Tên gói        │ Hạng  │ Danh mục │ Ngày │ Giá      │ Bật │ ⋯ │
│ │ NORMAL │ Tin thường     │ normal│ Tất cả   │ 30   │ 50.000 đ │ ●   │ ✎ │
│ │ VIP    │ Tin VIP        │ vip   │ Căn hộ   │ 30   │ 150.000đ │ ●   │ ✎ │
│ └──────────────────────────────────────────────────────────┘ │
│ GIÁ ĐẨY TIN (2)                                              │
│ ┌──────────────────────────────────────────────────────────┐ │
│ │ Gói             │ Hạng  │ Giá đẩy  │ Số ngày │ Bật │ ⋯     │ │
│ │ Tin VIP         │ vip   │ 80.000 đ │ 7       │ ●   │ ✎     │ │
│ └──────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

- Hai section dùng bảng data-dense; tier badge (`normal` neutral, `vip` amber/violet); trạng thái bật/tắt `StatusBadge`.
- Nút ✎ mở modal sửa:
  - **Gói**: `name`, `tier` select, `category` select (có "Tất cả" → `null`), `durationDays` number, `price` money input, `isActive` switch, `sortOrder` number.
  - **Giá đẩy**: `price` money input, `durationDays` number, `isActive` switch.
- Ghi chú dưới form: "Giá mới chỉ áp dụng cho đơn tạo sau; đơn cũ giữ giá đã chốt." (order lưu `amount`/`totalAmount`).
- Không có nút tạo/xoá gói (backend chưa hỗ trợ). Không sửa `code`.

## 5. Validation & xử lý tiền

- Dùng RHF + zod resolver; schema dùng lại hằng số: name 2–100, durationDays 1–365, sortOrder 0–1000.
- Tiền: input hiển thị số VND có phân tách nghìn; state lưu **chuỗi** decimal; trước khi gửi chuẩn hoá `price` thành chuỗi 2 chữ số thập phân (không dùng `Number` để tính). Không tự cộng VAT ở FE → chỉ hiển thị `vatPercent`/`vatAmount` backend trả.
- Lỗi 422 map về field; 409 → "Dữ liệu đã thay đổi, tải lại".

## 6. Trạng thái

- Orders: skeleton 8 dòng; empty "Chưa có đơn nào"; error retry.
- Packages: skeleton 2 section; empty từng section; lỗi tải riêng từng section để section còn lại vẫn dùng được.
- Mutation: disable nút lưu + spinner; đóng modal; toast message backend; invalidate `adminKeys.packages` / `adminKeys.boostPrices` + `adminKeys.dashboard`.

## 7. Checklist implement

- [ ] `AdminOrdersPage` (thay `orders-page.tsx` cũ) + tabs/orderType/search/expand.
- [ ] `AdminPackagesPage` (thay `packages-page.tsx` cũ) + 2 bảng + 2 modal sửa.
- [ ] Money input dùng chuỗi decimal, không float.
- [ ] Permission gate `listing:moderate` / `listing:price_manage`.
- [ ] Invalidate keys sau mutation.
- [ ] Typecheck/lint.

## 8. Acceptance criteria

- Lọc đơn theo status/orderType/search đúng backend; expand hiện đủ trường tiền.
- Sửa gói/giá đẩy cập nhật đúng, giá lưu chuỗi 2 chữ số.
- Không hiển thị số đếm tab bịa; không có nút tạo/xoá gói.
- Người thiếu `listing:price_manage` vào `/packages` thấy `ForbiddenState`.
