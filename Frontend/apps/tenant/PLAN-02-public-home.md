# PLAN-02 — Public Home (Landing `/`)

> Phase thuyết phục (Persuade). Mục tiêu: gây ấn tượng trong 5 giây đầu, cho phép tìm phòng ngay, và dẫn người mới tới đăng ký/đăng nhập.

---

## 1. Mục tiêu

- Thay `src/app/page.tsx` (đang `redirect("/login")`) bằng landing thật.
- Hero ảnh-led + ô tìm kiếm nhanh → điều hướng `/tim-phong` kèm query.
- Giới thiệu giá trị cốt lõi: minh bạch hợp đồng/hóa đơn, báo sự cố nhanh, tìm phòng theo ý.
- Showcase phòng/nhà mới (từ `/public/houses`).
- Quy trình 3–4 bước "thuê nhẹ nhàng".
- Social proof ngắn + CTA cuối.

**Phụ thuộc:** PLAN-01 (SiteHeader/Footer, PropertyCard, formatters).
**Không bao gồm:** trang kết quả (PLAN-03) và chi tiết (PLAN-04).

---

## 2. Route & dữ liệu

`src/app/(marketing)/page.tsx` — **Server Component**, fetch dữ liệu public.

| Khối | Nguồn |
|---|---|
| Tìm kiếm nhanh | form client → `/tim-phong?q=&provinceCode=&minPrice=&maxPrice=` |
| Nhà mới cập nhật | `GET /public/houses?limit=6` (server fetch) → `items` |
| Tiện ích phổ biến | `GET /public/amenities` (lấy 8 cái đầu) |
| Số liệu tin cậy | tĩnh/không bịa số liệu động; nếu hiển thị số nhà → lấy tổng từ API nếu có, ngược lại bỏ |

> Không bịa số "92%", "10.000+". Nếu cần social proof, dùng nội dung thật/được duyệt.

**Cache:** dùng `cacheComponents` + `fetch` với `revalidate` hợp lý (ví dụ 300s) cho danh sách nhà.

---

## 3. Wireframe

```
┌────────────────────────────────────────────────────────────────────────┐
│ SiteHeader (sticky)                                         [Đăng nhập]│
├────────────────────────────────────────────────────────────────────────┤
│  HERO (min-h-[100dvh] trên desktop, ảnh nền + scrim)                    │
│  ┌───────────────────────────────────────────┐   ┌────────────────────┐│
│  │ Dành cho người thuê (badge)                │   │                    ││
│  │ Thuê trọ nhẹ nhàng,                         │   │   Ảnh phòng thật   ││
│  │ sống an tâm.                                │   │   (API/Unsplash)   ││
│  │ Tìm phòng phù hợp, hợp đồng rõ ràng,       │   │   bo góc lớn       ││
│  │ hóa đơn minh bạch — tất cả một nơi.        │   └────────────────────┘│
│  │                                            │                        │
│  │ ┌─ Ô tìm nhanh ──────────────────────────┐ │                        │
│  │ │ [Địa bàn ▾] [Khoảng giá ▾] [ Tìm phòng ]│ │                        │
│  │ └────────────────────────────────────────┘ │                        │
│  └───────────────────────────────────────────┘                        │
├────────────────────────────────────────────────────────────────────────┤
│  NHÀ MỚI CẬP NHẬT                                   [Xem tất cả →]      │
│  [PropertyCard] [PropertyCard] [PropertyCard]                         │
│  (grid 1/2/3 cột; mobile carousel scroll-snap)                         │
├────────────────────────────────────────────────────────────────────────┤
│  VÌ SAO NHÀTRỌ                                                         │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐                         │
│  │ Hợp đồng   │ │ Hóa đơn    │ │ Báo sự cố  │                         │
│  │ số & bản ký│ │ minh bạch  │ │ trong 1 phút│                        │
│  └────────────┘ └────────────┘ └────────────┘                         │
│  (không dùng 3 card giống hệt — so le icon/layout, hoặc 2+1)          │
├────────────────────────────────────────────────────────────────────────┤
│  QUY TRÌNH THUÊ (thật sự là chuỗi → được phép đánh số)                 │
│  1 Tìm phòng → 2 Đặt lịch xem → 3 Đặt cọc → 4 Ký & nhận phòng          │
│  (timeline ngang desktop, dọc mobile)                                  │
├────────────────────────────────────────────────────────────────────────┤
│  TIỆN ÍCH PHỔ BIẾN                                                     │
│  [Wifi] [Máy lạnh] [Chỗ đậu xe] [Giặt phơi] [Bếp] [An ninh] ...        │
│  (pill chips, wrap; icon Lucide + label)                               │
├────────────────────────────────────────────────────────────────────────┤
│  CTA CUỐI (nền primary nhạt hoặc ảnh tối)                              │
│  "Sẵn sàng tìm tổ ấm mới?"           [Bắt đầu tìm phòng]              │
├────────────────────────────────────────────────────────────────────────┤
│ SiteFooter                                                             │
└────────────────────────────────────────────────────────────────────────┘
```

> Lưu ý anti-slop: hero **không** căn giữa mặc định — dùng split (trái nội dung, phải ảnh) trên `lg`; mobile xếp dọc. Chỉ **1 eyebrow** ở hero. Không đặt logo wall/trust strip trong hero.

---

## 4. Sections chi tiết

### 4.1 Hero
- Nền: ảnh phòng thật (ưu tiên `primaryImageUrl` của nhà nổi bật; fallback gradient + ảnh Unsplash phòng ở). Scrim tối đảm bảo contrast chữ.
- Trái: badge "Dành cho người thuê", H1 (≤ 8 từ/nhánh, max 2 dòng), subtext ≤ 20 từ, ô tìm kiếm.
- Ô tìm kiếm: `LocationSelect` (tỉnh/thành nếu có dữ liệu địa bàn; nếu chưa có API địa bàn thì input text `q`), `PriceRangeSelect` (dưới 2tr, 2–3.5tr, 3.5–5tr, trên 5tr), nút "Tìm phòng".
- Submit → `/tim-phong?<params>`.
- Mobile: ảnh nền phía sau, card tìm kiếm nổi phía dưới.

### 4.2 Nhà mới cập nhật
- Grid 1/2/3 (`sm:2 lg:3`), dùng `PropertyCard`.
- Nếu < 3 items, dùng layout so le (featured lớn + 2 nhỏ) hoặc carousel để không có ô trống.
- Nút "Xem tất cả" → `/tim-phong`.
- Empty: ẩn section hoặc hiện `EmptyState` "Chưa có tin mới — khám phá tất cả phòng" + CTA.

### 4.3 Vì sao NhàTrọ
- 3 giá trị: Hợp đồng & biên bản số; Hóa đơn minh bạch từng dòng; Báo sự cố 1 chạm.
- Layout **không** 3 card bằng nhau: dùng 2 cột so le (một ô lớn có minh hoạ/ảnh + hai ô nhỏ) hoặc danh sách icon + text có hairline.
- Copy ngắn, lợi ích người dùng, không marketing rỗng.

### 4.4 Quy trình thuê
- 4 bước thật sự tuần tự → được đánh số.
- Timeline ngang desktop (nối bằng đường), dọc mobile.

### 4.5 Tiện ích phổ biến
- Chips từ `/public/amenities` (8 đầu), icon mapping theo `amenity.icon` (fallback `Sparkles`).
- Bấm chip → `/tim-phong?amenities=<id>`.

### 4.6 CTA cuối
- Nền tối/primary nhạt + 1 câu + 1 CTA duy nhất "Bắt đầu tìm phòng" (không trùng intent với nút khác trên trang).

---

## 5. States

| State | Hiển thị |
|---|---|
| Loading | Skeleton cho grid nhà (3 `SkeletonCard`), hero render tĩnh ngay |
| Empty (không có nhà) | `EmptyState` + CTA `/tim-phong` |
| Error (fetch fail) | Hero + tìm kiếm vẫn render; section nhà hiện `Alert` nhẹ + nút thử lại |
| Auth | Header hiển thị `UserMenu` nếu đã đăng nhập (qua SessionProvider client nhỏ) |

---

## 6. Responsive

- `< md`: hero xếp dọc; ô tìm kiếm full-width, select xếp dọc hoặc 2 cột; grid nhà `grid-cols-1`; tiện ích wrap.
- `md`: grid nhà 2 cột; quy trình 2x2.
- `lg`: hero split; grid 3 cột; quy trình 1 hàng.
- `xl`: container 1280, hero có thể tăng scale H1 (tối đa ~56px, headline ngắn).

---

## 7. A11y

- H1 duy nhất; section dùng `<section aria-labelledby>`.
- Nút tìm kiếm là `<button type="submit">` trong `<form role="search">`.
- Ảnh có `alt` mô tả (tên nhà + khu vực), ảnh trang trí `alt=""`.
- Focus visible trên mọi input/nút; contrast chữ trên ảnh hero ≥ 4.5:1 (nhờ scrim).
- Tôn trọng reduced motion: tắt pan/float/parallax.

---

## 8. SEO

- `metadata` cho `/`: title "NhàTrọ — Thuê trọ nhẹ nhàng", description chuẩn.
- Open Graph + Twitter card (dùng ảnh hero).
- Nếu có nhiều nhà, thêm JSON-LD `WebSite` + `SearchAction` trỏ `/tim-phong?q={query}`.

---

## 9. Acceptance criteria

- [ ] `/` render landing, không còn redirect login.
- [ ] Ô tìm kiếm tạo đúng URL `/tim-phong` với params.
- [ ] Nhà mới lấy từ API; có skeleton/empty/error.
- [ ] Hero fit viewport, CTA thấy không cần scroll ở desktop.
- [ ] Có đủ 4 section sau hero; ≥ 2 layout family khác nhau.
- [ ] Responsive 360→1440, không tràn ngang.
- [ ] Dark mode đúng; reduced-motion tôn trọng.
- [ ] Lint + typecheck pass.
