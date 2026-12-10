# PLAN-04 — Property Detail (`/phong/[id]`, `/nha/[slug]`)

> Phase quyết định (Decide). Mục tiêu: trình bày nhà/phòng đủ tin cậy để người dùng đặt lịch xem hoặc đặt cọc.

---

## 1. Mục tiêu

- **Chi tiết nhà** (`/nha/[slug]`): ảnh, mô tả, nội quy, tiện ích dịch vụ, danh sách phòng, vị trí (gated), CTA liên hệ/đặt cọc.
- **Chi tiết phòng** (`/phong/[id]`): ảnh, thông số, tiện ích, bảng giá dịch vụ, vị trí (gated), CTA đặt lịch/đặt cọc.
- Xử lý đúng trạng thái **`locked`**: ẩn địa chỉ/SĐT/toạ độ khi chưa đủ quyền; hiển thị lời mời đăng nhập.
- Bản đồ **Leaflet lazy-load**.

**Phụ thuộc:** PLAN-01, PLAN-03 (điều hướng), PLAN-07 (action đặt lịch/cọc — nút ở đây mở flow của 07).
**Không bao gồm:** logic tạo yêu cầu/cọc chi tiết (PLAN-07).

---

## 2. Route & dữ liệu

### 2.1 `/nha/[slug]` — `GET /public/houses/:slug`
```ts
{
  house: { id, slug, name, description, rules, parkingInfo, curfewInfo,
           location: { provinceName, districtName, wardName, address|null, latitude|null, longitude|null },
           landlord: { name, phone|null },
           allowDirectPayment, allowPlatformPayment },
  images: { id, mediaId, url, isPrimary, sortOrder }[],
  rooms: { id, roomNumber, floor, priceRoom, depositAmount, area, maxPeople, currentPeople, status, description, primaryImageUrl }[],
  services: { ... }[],
  locked: boolean
}
```

### 2.2 `/phong/[id]` — `GET /public/rooms/:id`
```ts
{
  room: { id, roomNumber, floor, priceRoom, depositAmount, area, maxPeople, currentPeople, status, description },
  house: { id, slug, name, location{..., address|null, latitude|null, longitude|null}, landlord{ name, phone|null } },
  images: {...}[],
  amenities: { id, name, icon }[],
  services: { id, name, unit, price, calcType, quantity, customPrice }[],
  locked: boolean
}
```

**Gated:** `address`, `latitude`, `longitude`, `landlord.phone` = `null` khi `locked`.
**View tracking:** server tự ghi view (không cần client).

---

## 3. Wireframe — Chi tiết phòng

```
┌────────────────────────────────────────────────────────────────────────┐
│ SiteHeader                                                              │
├────────────────────────────────────────────────────────────────────────┤
│ Breadcrumb: Trang chủ / Tìm phòng / Nhà ABC / Phòng 203                 │
├────────────────────────────────────────────────────────────────────────┤
│ GALLERY (ảnh lớn trái 2/3, 2 ảnh nhỏ phải 1/3; mobile: ảnh + dots)      │
│ ┌──────────────────────────┐ ┌───────────┐                             │
│ │      Ảnh chính            │ │  Ảnh 2    │  [+ N ảnh]                  │
│ └──────────────────────────┘ ├───────────┤                             │
│                              │  Ảnh 3    │                             │
│                              └───────────┘                             │
├──────────────────────────────────────────┬─────────────────────────────┤
│ Phòng 203 · Tầng 2                        │ ┌─ CARD ĐẶT PHÒNG ──────────┐│
│ [Còn trống] 25 m² · 2 người · tối đa 3   │ │ 3.500.000 ₫/tháng         ││
│ Mô tả ................................... │ │ Cọc: 3.500.000 ₫          ││
│                                           │ │ [Đặt lịch xem phòng]      ││
│ TIỆN ÍCH                                  │ │ [Đặt cọc giữ phòng]       ││
│ [Wifi][Máy lạnh][Nóng lạnh][Chỗ đậu xe]   │ └───────────────────────────┘│
│                                           │ (sticky trên desktop)       │
│ DỊCH VỤ & GIÁ                             │                             │
│ Điện 3.500đ/kWh · Nước 100.000đ/người...  │                             │
│                                           │                             │
│ VỊ TRÍ                                    │                             │
│ ┌─────────── BẢN ĐỒ (Leaflet lazy) ─────┐ │                             │
│ │  [map] hoặc "Đăng nhập để xem vị trí" │ │                             │
│ └───────────────────────────────────────┘ │                             │
│ Nhà ABC · Quận 7, TP.HCM                  │                             │
│ [Xem nhà]  [Chia sẻ] [Lưu]                │                             │
├──────────────────────────────────────────┴─────────────────────────────┤
│ Nhà này còn phòng khác (RoomCard grid)                                 │
├────────────────────────────────────────────────────────────────────────┤
│ SiteFooter                                                             │
└────────────────────────────────────────────────────────────────────────┘
```

### Chi tiết nhà (`/nha/[slug]`)
- Hero gallery toàn chiều rộng (carousel) + tên nhà + khu vực + badge thanh toán.
- Grid 2 cột: trái = mô tả, nội quy (`rules`), giờ giấc (`curfewInfo`), đỗ xe (`parkingInfo`), dịch vụ; phải = card "Liên hệ" (sticky) + danh sách phòng.
- Danh sách phòng: `RoomCard` grid, mỗi phòng link `/phong/[id]`.
- Vị trí + bản đồ (gated).
- CTA: "Xem phòng còn trống" (scroll tới danh sách) + "Đặt lịch xem".

---

## 4. Components

- `Gallery` + `GalleryLightbox` (mở ảnh full, keyboard điều hướng, Esc đóng).
- `ImageWithFallback`: skeleton shimmer + fallback icon nhà khi `url=null`.
- `PriceTag`, `StatusBadge`, `InfoRow`, `AmenityChips`, `ServiceTable`.
- `LocationMap` (Leaflet): **dynamic import** `ssr:false`, chỉ render khi có `latitude && longitude`; nếu locked → `LockedLocationCard`.
- `BookingCard` (sticky): giá, cọc, nút hành động.
- `RoomCard` (phòng khác trong nhà).

---

## 5. Hành vi & gating

### 5.1 Guest (chưa đăng nhập)
- Nút "Đặt lịch xem" / "Đặt cọc" → điều hướng `/login?next=<current path>`.
- Vị trí: card "Đăng nhập để xem địa chỉ & liên hệ" + icon khoá; không hiện SĐT.
- Vẫn xem được ảnh, mô tả, tiện ích, giá, dịch vụ.

### 5.2 Authenticated
- Nút mở **BookingSheet** (thuộc PLAN-07): chọn "Đặt lịch xem" hoặc "Đặt cọc giữ phòng".
- Nếu phòng `status !== available` → disable nút đặt cọc, hiện badge trạng thái.

### 5.3 Bản đồ
- Chỉ render Leaflet khi `!locked`. Marker + popup tên nhà.
- Nếu không có toạ độ → hiển thị địa chỉ text + nút "Mở Google Maps" (dùng `address`).
- Lazy-load: `dynamic(() => import('./location-map'), { ssr: false })` + `IntersectionObserver` để chỉ tải khi cuộn tới.

### 5.4 Chia sẻ & lưu
- "Chia sẻ": copy link (Web Share API nếu có).
- "Lưu": chỉ áp dụng **phòng** (`/me/favorites/:roomId`); với nhà không có endpoint → ẩn nút lưu ở trang nhà.

---

## 6. States

| State | Hiển thị |
|---|---|
| Loading | Skeleton gallery + skeleton thông tin |
| 404 | Trang "Không tìm thấy nhà/phòng" + CTA về `/tim-phong` |
| Locked | Card vị trí bị khoá + lời mời đăng nhập |
| Error | `Alert` + "Thử lại" |
| Phòng không còn trống | Badge trạng thái + disable đặt cọc |

---

## 7. Responsive

- `< lg`: gallery 1 ảnh + dots; BookingCard chuyển thành **thanh sticky đáy** (giá + nút) hoặc card sau nội dung.
- `lg`: gallery mosaic; BookingCard sticky cột phải; map full-width trong cột nội dung.
- Bảng dịch vụ: `table` → card list trên mobile.

---

## 8. A11y

- Gallery lightbox: bẫy focus, `role="dialog"`, `aria-modal`, điều hướng phím ←/→, Esc.
- Ảnh có alt mô tả; map có `aria-label` + fallback text địa chỉ cho screen reader.
- Nút disable có `aria-disabled` + giải thích lý do.
- Link breadcrumb có `aria-current` ở mục cuối.

---

## 9. SEO

- `generateMetadata` theo nhà/phòng: title + description + Open Graph image (ảnh chính).
- JSON-LD: `Product`/`Residence`/`Apartment` (giá, khu vực, ảnh) — chỉ dữ liệu công khai, không lộ địa chỉ khi locked.
- Canonical `.../phong/[id]` / `.../nha/[slug]`.

---

## 10. Acceptance criteria

- [ ] Cả 2 route render đúng dữ liệu API, gallery + lightbox hoạt động.
- [ ] Gated address/SĐT/toạ độ ẩn khi `locked`; hiện lời mời đăng nhập.
- [ ] Leaflet lazy-load đúng, chỉ khi có toạ độ; fallback text địa chỉ.
- [ ] CTA guest → login với `next`; auth → mở BookingSheet (PLAN-07).
- [ ] Disable đặt cọc khi phòng không available.
- [ ] Đủ loading/404/error/locked states; responsive + dark + a11y.
- [ ] Lint + typecheck pass.
