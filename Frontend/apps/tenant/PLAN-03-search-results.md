# PLAN-03 — Search Results (`/tim-phong`)

> Phase khám phá (Explore). Mục tiêu: giúp người dùng lọc nhanh theo địa bàn, giá, diện tích, tiện ích và duyệt kết quả mượt.

---

## 1. Mục tiêu

- Trang kết quả tìm kiếm dạng **list + sidebar bộ lọc** (desktop), **filter sheet** (mobile).
- Đồng bộ filter với URL query để share/bookmark/back-forward.
- Phân trang bằng **cursor** (`nextCursor` + "Tải thêm").
- Hiển thị `PropertyCard` (nhà) theo đúng shape API.

**Phụ thuộc:** PLAN-01, PLAN-02 (điều hướng từ hero/chips).
**Không bao gồm:** chi tiết nhà/phòng (PLAN-04).

---

## 2. Route & dữ liệu

`src/app/(marketing)/tim-phong/page.tsx` — Server Component render khung + đọc `searchParams`; phần list/filter là Client (React Query / `useInfiniteQuery`).

**API:** `GET /public/houses`

| Param | Kiểu | Ghi chú |
|---|---|---|
| `cursor` | string | phân trang |
| `limit` | number 1–50 (mặc định 20) | |
| `q` | string ≤ 200 | tìm theo tên/mô tả |
| `provinceCode` / `districtCode` / `wardCode` | string số | địa bàn |
| `minPrice` / `maxPrice` | string decimal | |
| `minArea` / `maxArea` | string decimal | |
| `amenities` | number[] | id tiện ích |

**Nguồn phụ:** `GET /public/amenities` cho danh sách tiện ích.
**Response:** `{ items: HouseCard[], nextCursor: string | null }`.

> API **không** hỗ trợ sort param → ẩn control "Sắp xếp" thay vì giả lập. Thứ tự mặc định = mới cập nhật.

---

## 3. Wireframe

```
DESKTOP (lg+)
┌────────────────────────────────────────────────────────────────────────┐
│ SiteHeader                                                              │
├────────────────────────────────────────────────────────────────────────┤
│ Thanh tìm kiếm: [🔍 q ....................] [Địa bàn ▾] [Giá ▾] [Tìm]   │
├──────────────┬─────────────────────────────────────────────────────────┤
│ BỘ LỌC (aside)│  "Tìm thấy N nhà"                        (chip filter)   │
│ Địa bàn      │  ┌───────────────────────────────┐                      │
│  Tỉnh ▾      │  │ PropertyCard                  │                      │
│  Huyện ▾     │  └───────────────────────────────┘                      │
│  Xã ▾        │  ┌───────────────────────────────┐                      │
│ Giá          │  │ PropertyCard                  │                      │
│  min — max   │  └───────────────────────────────┘                      │
│ Diện tích    │  ┌───────────────────────────────┐                      │
│  min — max   │  │ PropertyCard                  │                      │
│ Tiện ích     │  └───────────────────────────────┘                      │
│  [ ] Wifi    │                                                         │
│  [ ] Lạnh    │                 [ Tải thêm ]                           │
│ [Xoá lọc]    │                                                         │
└──────────────┴─────────────────────────────────────────────────────────┘

MOBILE
┌──────────────────────┐
│ [🔍 q ............]  │
│ [Lọc (2)] [Sắp xếp ẩn]│  ← nút mở FilterSheet
│ Kết quả: 24 nhà      │
│ ┌──────────────────┐ │
│ │ PropertyCard     │ │
│ └──────────────────┘ │
│ ...                  │
│ [ Tải thêm ]         │
└──────────────────────┘
```

---

## 4. Components

- `SearchToolbar`: input `q` + nút mở filter (mobile) + tổng kết filter đang áp (chips, có nút xoá từng chip).
- `FilterSidebar` (desktop) / `FilterSheet` (mobile): địa bàn (cascade select), giá (min/max), diện tích, tiện ích (checkbox).
- `ActiveFilterChips`: hiển thị filter đang bật, xoá nhanh.
- `PropertyCard` (từ PLAN-01): ảnh, tên nhà, khu vực, giá từ, số phòng trống, badge thanh toán.
- `LoadMore`, `SkeletonCard`, `EmptyState`.

**Địa bàn:** nếu chưa có API danh mục địa bàn, dùng 3 input/combobox text số (`provinceCode`...) ở mức tối giản, hoặc ẩn cấp xã/huyện cho tới khi có nguồn dữ liệu. Không gọi API không tồn tại.

---

## 5. Hành vi

### 5.1 Đồng bộ URL
- Filter là source of truth trên URL (`useSearchParams`). Thay đổi filter → `router.replace`/`push` với query mới (debounce input `q` 300ms).
- Khi mở trang từ URL có sẵn filter → hiển thị đúng state.

### 5.2 Fetch & phân trang
- `useInfiniteQuery` key theo toàn bộ filter; `getNextPageParam` = `nextCursor`.
- "Tải thêm" gọi trang kế với `cursor`.
- Đổi filter → reset list.

### 5.3 Validate
- Dùng schema `@repo/contracts` (minPrice ≤ maxPrice, minArea ≤ maxArea); lỗi hiển thị dưới input tương ứng.
- Giá gửi dạng chuỗi decimal.

### 5.4 Lưu yêu thích (tuỳ chọn nhẹ)
- Nếu đã đăng nhập, `PropertyCard` có nút tim → `PUT/DELETE /me/favorites/:roomId` chỉ áp dụng cho **room**; với **house card** không có endpoint favorite → **không** hiện tim ở đây (tránh sai). Tim chỉ xuất hiện ở `RoomCard`/chi tiết phòng.

---

## 6. States

| State | Hiển thị |
|---|---|
| Initial loading | Skeleton 6 `SkeletonCard` + skeleton filter |
| Loading thêm | Nút "Tải thêm" → spinner inline, giữ list cũ |
| Empty (0 kết quả) | `EmptyState`: "Chưa có nhà phù hợp" + gợi ý xoá bớt filter + nút "Xoá lọc" |
| Error | `Alert` + nút "Thử lại" (refetch) |
| Không còn trang | Ẩn nút "Tải thêm" |

---

## 7. Responsive

- `< lg`: 1 cột list, filter trong `Sheet` (nút "Lọc (n)").
- `lg`: sidebar 280px cố định + list co giãn; `sticky top-20` cho sidebar.
- Card ngang trên `md` (ảnh trái, nội dung phải) hoặc grid 2 cột nếu đủ rộng — chọn 1 kiểu và nhất quán.

---

## 8. A11y

- `role="search"` cho toolbar; label rõ cho từng filter (không placeholder-as-label).
- `Sheet` bẫy focus, đóng bằng Esc, trả focus về nút mở.
- Thông báo số kết quả qua `aria-live="polite"`.
- Checkbox tiện ích có label liên kết; tap target ≥ 44px.

---

## 9. SEO

- `metadata` động theo filter chính (vd "Phòng trọ tại Quận 7").
- Canonical trỏ URL không chứa `cursor`.
- Kết quả render server cho lần tải đầu (SSR) để index được; infinite scroll bổ sung phía client.

---

## 10. Acceptance criteria

- [ ] Filter đồng bộ URL; refresh giữ nguyên kết quả.
- [ ] Load-more bằng cursor hoạt động, không trùng lặp item.
- [ ] Validate min/max giá & diện tích đúng.
- [ ] Đủ loading/empty/error/end states.
- [ ] Mobile dùng FilterSheet; desktop dùng sidebar sticky.
- [ ] Không hiển thị nút yêu thích cho house card.
- [ ] Responsive, dark mode, a11y, lint + typecheck pass.
