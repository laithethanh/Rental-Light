# PLAN-01 — Foundation & Design System

> Phase nền tảng. **Bắt buộc hoàn thành trước mọi phase UI.**
> Mục tiêu: dựng token bổ sung, layout shell (header/footer/portal), bộ component tái dùng, và lớp dữ liệu dùng chung.

---

## 1. Mục tiêu

1. Bổ sung design token còn thiếu (surface, elevation, motion, layout, type scale) — đặt đúng nơi (shared vs tenant).
2. Dựng **SiteHeader**, **SiteFooter**, **PortalHeader**, **MobileTabBar**, `Container`, `PageHeader`, `Breadcrumb`.
3. Dựng bộ primitive hiển thị dữ liệu: `PropertyCard`, `RoomCard`, `PriceTag`, `StatusBadge`, `Gallery`, `EmptyState`, `SkeletonCard`, `Money`, `InfoRow`, `Alert`, `Toast`, `ConfirmDialog`, `LoadMore`.
4. Dựng lớp data dùng chung trong `Frontend/packages` (api-client, types, formatters, contracts) + `SessionProvider`.
5. Thiết lập quy ước responsive, z-index, motion.

**Không bao gồm:** nội dung từng trang (thuộc PLAN-02+).

---

## 2. Design token

### 2.1 Nơi đặt
- Dùng chung 3 app → `Frontend/packages/ui/src/styles/theme.css` (chỉ token giống nhau mọi app: surface shadows, motion, status).
- Riêng tenant → `Frontend/apps/tenant/src/app/globals.css` (semantic mapping + `@theme inline`).

### 2.2 Token bổ sung

**Surface & elevation (shared theme.css)**
```css
:root {
  --surface: #f8fafc;
  --surface-raised: #ffffff;
  --surface-sunken: #eef2f7;
  --surface-overlay: rgba(15, 23, 42, 0.48);

  --shadow-card: 0 1px 2px rgba(15,23,42,.04), 0 8px 24px -12px rgba(15,23,42,.12);
  --shadow-pop:  0 12px 40px -12px rgba(15,23,42,.22);
  --shadow-header: 0 1px 0 rgba(15,23,42,.06);
}
.dark {
  --surface: #0b1220;
  --surface-raised: #111b2e;
  --surface-sunken: #0f1729;
  --surface-overlay: rgba(2, 6, 23, 0.64);
  --shadow-card: 0 1px 2px rgba(0,0,0,.4), 0 10px 28px -14px rgba(0,0,0,.6);
  --shadow-pop:  0 16px 48px -16px rgba(0,0,0,.7);
  --shadow-header: 0 1px 0 rgba(226,232,240,.06);
}
```

**Motion + layout + type (tenant globals.css hoặc shared)**
```css
:root {
  --ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
  --dur-fast: 140ms;
  --dur-base: 240ms;
  --dur-slow: 420ms;
  --container-max: 1280px;
  --section-y: clamp(3rem, 6vw, 6rem);
  --gutter: clamp(1rem, 4vw, 2rem);
}
```

**Type scale (map vào `@theme inline` để dùng Tailwind)**
| Token | Size / line | Weight | Dùng cho |
|---|---|---|---|
| `--text-display` | 40/44 → 56/60 | 800 | Hero public |
| `--text-h1` | 30/36 | 800 | Tiêu đề trang |
| `--text-h2` | 22/30 | 700 | Section heading |
| `--text-h3` | 18/26 | 700 | Card title |
| `--text-body` | 15/24 | 400 | Nội dung |
| `--text-sm` | 13/20 | 500 | Meta |
| `--text-caption` | 12/16 | 500 | Nhãn nhỏ |

**Data accent (documented, KHÔNG phải brand accent)**
| Token | Map | Dùng cho |
|---|---|---|
| `--accent-price` | `--status-yellow-fg` | Giá thuê nhấn mạnh, trạng thái chờ |
| `--accent-available` | `--status-green-fg` | "Còn phòng", "Thành công" |
| `--accent-danger` | `--status-red-fg` | Quá hạn, khẩn cấp |
| `--accent-info` | `--status-indigo-fg` | Thông tin, hợp đồng sắp hết |

> Quy tắc: blue chỉ cho **action/link**. Amber chỉ cho **giá / chờ xử lý**. Không đổi accent giữa các section.

---

## 3. Z-index scale (ghi hằng số dùng chung)

```
--z-base: 0
--z-sticky-header: 40
--z-dropdown: 50
--z-sheet: 60
--z-dialog: 70
--z-toast: 80
```
Đặt trong `globals.css`; không rải `z-50` tuỳ tiện.

---

## 4. Layout shells

### 4.1 SiteHeader (public)

```
┌──────────────────────────────────────────────────────────────┐
│ [Logo]   Tìm phòng   Về chúng tôi   Liên hệ        [🌙] [Đăng nhập] │  ← sticky, 72px, viền dưới hairline
└──────────────────────────────────────────────────────────────┘
```
- Sticky top, `bg-surface/85 backdrop-blur`, viền `border-b`, cao 64–72px.
- Desktop: nav 1 hàng. `< lg`: logo + nút menu → mở `Sheet` chứa nav + CTA đăng nhập/đăng ký.
- Đã đăng nhập: thay 2 nút bằng `UserMenu` (avatar + dropdown: Tài khoản, Thông báo, Đăng xuất).
- Active link theo pathname, gạch chân primary.
- A11y: `<nav aria-label="Chính">`, `aria-current="page"`.

**File:** `src/components/layout/site-header.tsx` (+ `site-header-sheet.tsx`, `user-menu.tsx`).

### 4.2 SiteFooter

```
┌──────────────────────────────────────────────────────────────┐
│ Logo + tagline        Khám phá        Hỗ trợ        Kết nối   │
│ Mô tả ngắn            - Tìm phòng      - Trợ giúp     [icon]  │
│                       - Về chúng tôi   - Điều khoản           │
│                       - Liên hệ       - Bảo mật               │
│ ─────────────────────────────────────────────────────────────│
│ © 2026 NhàTrọ · Made in Vietnam                               │
└──────────────────────────────────────────────────────────────┘
```
- 4 cột desktop, 2 cột tablet, 1 cột mobile. Nền `--surface-sunken` hoặc `bg-card`.
- Không dùng card cho từng cột; nhóm bằng khoảng trắng.

### 4.3 Portal shell (`(portal)/layout.tsx`)

```
DESKTOP
┌──────────────────────────────────────────────────────────────┐
│ [Logo]  [Nguyễn Văn A ▾]                        [🔔 3] [🌙]    │  PortalHeader gọn
├──────────────────────────────────────────────────────────────┤
│ Tổng quan · Yêu cầu thuê · Cọc · Hợp đồng · Hóa đơn · Sự cố  │  Tab nav (pill, active = primary soft)
├──────────────────────────────────────────────────────────────┤
│                                                              │
│   <main> nội dung trang </main>                              │
│                                                              │
└──────────────────────────────────────────────────────────────┘

MOBILE
┌──────────────────────┐
│ [Logo]      [🔔] [👤]│
│ (tab nav ẩn)         │
│                      │
│   <main>             │
│                      │
├──────────────────────┤
│ 🏠     🧾     🔧   👤 │  MobileTabBar: Tổng quan · Hóa đơn · Sự cố · Tài khoản (fixed)
└──────────────────────┘
```
- **Không sidebar.** Tab nav ngang, cuộn được trên mobile nếu tràn (chỉ hiện từ `md`; mobile dùng bottom bar).
- `PortalHeader`: logo + greeting ngắn + `NotificationBell` (badge unread) + `UserMenu`.
- `MobileTabBar`: 4 mục chính; active = primary; `pb-[env(safe-area-inset-bottom)]`.
- `<main>` có `pb-24 md:pb-12` để không bị bottom bar che.
- Bọc `SessionGate` + `SessionProvider`.

**File:** `src/components/layout/portal-header.tsx`, `portal-tab-nav.tsx`, `mobile-tab-bar.tsx`, `notification-bell.tsx`, `session-gate.tsx`.

### 4.4 Container & PageHeader
- `Container`: `mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8`.
- `PageHeader`: title + description + actions (dùng cho portal list/detail).

---

## 5. Component inventory (chi tiết)

| Component | Mô tả | Props chính |
|---|---|---|
| `PropertyCard` | Thẻ nhà trong kết quả tìm kiếm | `house` (card DTO), `href`, `saved?` |
| `RoomCard` | Thẻ phòng (chi tiết nhà / yêu thích) | `room`, `houseName?`, `href`, `onSave?` |
| `PriceTag` | "3.500.000 ₫/tháng" | `amount` (string), `unit?`, `size` |
| `StatusBadge` | Nhãn trạng thái theo domain | `status`, `domain` (`bill`/`contract`/...) |
| `Gallery` | Ảnh lớn + thumbnails + lightbox | `images[]`, `alt` |
| `ImageWithFallback` | Ảnh có skeleton + fallback | `src`, `alt`, `ratio` |
| `Money` | Format tiền từ string | `value`, `suffix?` |
| `InfoRow` | Cặp label/value | `label`, `value`, `icon?` |
| `Timeline` | Lịch sử trạng thái | `items[]` |
| `EmptyState` | Trạng thái rỗng | `icon`, `title`, `description`, `action?` |
| `SkeletonCard` | Skeleton đúng hình card | `variant` |
| `Alert` | Thông báo inline | `variant`, `title`, `children` |
| `Toast` | Thông báo tạm thời | dùng provider |
| `ConfirmDialog` | Xác nhận hành động nguy hiểm | `title`, `description`, `confirmLabel`, `onConfirm` |
| `LoadMore` | Nút tải thêm cursor | `hasMore`, `loading`, `onLoadMore` |
| `Rating` (tuỳ chọn) | Hiển thị đánh giá | `value` |

**Quy ước:** mọi component nhận dữ liệu đã map sẵn, không tự gọi API. Icon-only phải có `aria-label`.

---

## 6. Lớp dữ liệu dùng chung

### 6.1 `@repo/types` — DTO
Tạo module theo domain, ví dụ `public.ts`:
```ts
export type HouseCard = {
  id: number; slug: string; name: string;
  location: { provinceCode: string; provinceName: string; districtCode: string; districtName: string; wardCode: string; wardName: string };
  minPrice: string; availableRoomCount: number; primaryImageUrl: string | null;
  allowDirectPayment: boolean; allowPlatformPayment: boolean;
};
export type HouseSearchResult = { items: HouseCard[]; nextCursor: string | null };
// + HouseDetail, RoomDetail, Amenity, RoomSummary, ServiceSummary
```
Và `portal.ts`: `MyRentalRequest`, `MyDeposit`, `ContractSummary`, `ContractDetail`, `Bill`, `BillDetail`, `Payment`, `MaintenanceRequest`, `MoveOutRequest`, `Settlement`, `Notification`, `SessionInfo`.

### 6.2 `@repo/api-client` — module theo domain
Mỗi module export factory nhận `ApiClient`:
```ts
export const createPublicApi = (api: ApiClient) => ({
  searchHouses: (q) => api.get<HouseSearchResult>('/public/houses', { params: q }),
  getHouse: (slug) => api.get<HouseDetail>(`/public/houses/${slug}`),
  getRoom: (id) => api.get<RoomDetail>(`/public/rooms/${id}`),
  listAmenities: () => api.get<{ amenities: Amenity[] }>('/public/amenities'),
});
```
Tương tự: `me`, `favorite`, `rentalRequest`, `deposit`, `contract`, `billing`, `payment` (hỗ trợ `idempotencyKey`), `maintenance`, `moveOut`, `notification`, `upload`.
- Danh sách `/me/*` dùng `api.paginated(...)`.
- `payment.create` bắt buộc nhận `idempotencyKey`.

### 6.3 `@repo/formatters`
```ts
formatMoney("1500000.00") → "1.500.000 ₫"
formatMoney("1500000.00", { unit: "/tháng" }) → "1.500.000 ₫/tháng"
formatArea("25.5") → "25,5 m²"
formatDate(iso) → "10/12/2026"
formatMonthYear(y,m) → "Tháng 12/2026"
formatRelativeTime(iso) → "2 giờ trước"
formatStatusLabel(domain, status) → tiếng Việt
```
Dùng `Intl.NumberFormat('vi-VN')`; **không** parse sang float để cộng.

### 6.4 `@repo/contracts` — schema form
- Filter public (giá/diện tích khoảng hợp lệ).
- Tạo yêu cầu thuê, báo sự cố, cập nhật hồ sơ, đổi liên hệ.
- Validate dùng lại được ở server & client.

### 6.5 React Query
- Tạo `QueryClientProvider` (client) trong `(marketing)` và `(portal)` nếu dùng React Query cho tương tác.
- Helper: `useApiQuery(key, fn)`, `useApiMutation(fn)`.
- Trang public ưu tiên **Server Components** fetch trực tiếp (SEO); React Query cho filter/load-more phía client.

---

## 7. SessionProvider & SessionGate

```ts
type SessionStatus = "loading" | "guest" | "authenticated";
// mount: gọi api.refresh() → setAccessToken; thất bại → guest
// expose: { status, user, refetch, logout }
```
- `SessionGate` cho `(portal)`: loading → skeleton toàn trang; guest → `redirect('/login?next=' + pathname)`.
- `useSession()` hook cho header/portal.
- Logout: `api.post('/auth/logout')` → `clearAuth()` → `router.push('/')`.

---

## 8. Responsive & motion rules

- Breakpoints: `sm 640 / md 768 / lg 1024 / xl 1280 / 2xl 1536`.
- Mobile-first; grid dùng `grid`, không flex-math.
- Hero dùng `min-h-[100dvh]` (không `h-screen`).
- Motion: chỉ `transform`/`opacity`; gate bằng `prefers-reduced-motion`.
- 1 reveal orchestrated mỗi trang public; hover card `translateY(-2px)` + shadow.

---

## 9. Cấu trúc thư mục đề xuất

```
src/
├─ components/
│  ├─ layout/      (site-header, site-footer, portal-header, portal-tab-nav, mobile-tab-bar, user-menu, notification-bell, container, page-header, breadcrumb, session-gate)
│  ├─ property/    (property-card, room-card, price-tag, gallery, image-with-fallback)
│  ├─ data/        (status-badge, money, info-row, timeline, empty-state, skeleton-card, load-more)
│  ├─ feedback/    (alert, toast, confirm-dialog)
│  └─ providers/   (session-provider, query-provider, toast-provider)
├─ lib/
│  ├─ api/         (public-api, me-api, ... wrappers gọi @repo/api-client)
│  ├─ format.ts    (re-export @repo/formatters)
│  └─ status.ts    (map status → label/variant theo domain)
└─ hooks/          (use-session, use-media-query)
```

---

## 10. Acceptance criteria

- [ ] Token mới khai báo đúng nơi; `@theme inline` map đủ để dùng class Tailwind.
- [ ] SiteHeader/Footer render đúng desktop + mobile; nav 1 hàng ở `lg`; drawer hoạt động + bẫy focus.
- [ ] PortalHeader + MobileTabBar hoạt động; active state theo route; safe-area mobile.
- [ ] Bộ component hiển thị có story/usage rõ ràng, nhận dữ liệu thuần.
- [ ] `formatMoney` trả đúng định dạng vi-VN từ chuỗi decimal.
- [ ] `SessionProvider` xử lý loading/guest/authenticated; refresh khi reload.
- [ ] Dark mode + light mode của header/footer/card đúng.
- [ ] Lint + typecheck pass.
```
