# PLAN-00 — Master Plan: Giao diện Tenant (NhàTrọ)

> File tổng quan. Đọc file này trước, sau đó đọc từng `PLAN-XX` theo thứ tự thực thi.
> Mỗi file phase là một đơn vị công việc độc lập, có thể giao cho agent triển khai riêng.

---

## 1. Mục tiêu

Thiết kế & triển khai toàn diện giao diện **tenant** cho nền tảng thuê trọ NhàTrọ, gồm 2 vùng:

1. **Public (khách chưa đăng nhập):** khám phá, tìm phòng, xem chi tiết nhà/phòng → thuyết phục đăng ký.
2. **Portal (người thuê đã đăng nhập):** theo dõi hành trình thuê — yêu cầu thuê, cọc, hợp đồng, hóa đơn, thanh toán, sự cố, trả phòng, tài khoản.

**Tính chất:** giao diện **tiêu dùng** (consumer), không phải trang quản trị. Có header/footer như website bình thường, responsive đầy đủ, hỗ trợ dark mode, SEO cho vùng public.

**Đối tượng:** người thuê 18–40 tuổi tại Việt Nam.

---

## 2. Design Read

> **Consumer rental marketplace** cho người thuê Việt trẻ, ngôn ngữ thị giác **airy, đáng tin, lạc quan, ảnh dẫn dắt**, nền tảng xanh dương + slate trung tính. Hành trình: *Khám phá → Quyết định → Dọn vào → Ở → Trả phòng*.

**Ba dials**

| Khu vực | DESIGN_VARIANCE | MOTION | DENSITY |
|---|---|---|---|
| Public (Persuade / Experience) | 6–7 | 4–5 | 3 (thoáng) |
| Portal (Operate, consumer-style) | 4–5 | 3–4 | 4 |

**Quyết định đã chốt với khách**
- Bảng màu: **blue `#2563EB` + slate**, thêm **amber** chỉ làm *data-accent* cho giá / trạng thái chờ (không phải accent thương hiệu thứ hai).
- Điều hướng portal: **top nav + bottom tab bar trên mobile** (không sidebar).
- Bản đồ: **Leaflet lazy-load**, chỉ render khi đã unlock `lat/lng`; ảnh thật từ API, có skeleton.

---

## 3. Nguyên tắc thiết kế

1. **Một accent thương hiệu duy nhất = blue.** Amber/green/red/indigo chỉ mang nghĩa dữ liệu/trạng thái (dùng `--status-*` sẵn có).
2. **Ảnh dẫn dắt vùng public**, chữ dẫn dắt vùng portal. Public được phép táo bạo ở hero; portal kỷ luật, dễ scan.
3. **Không dùng thẻ (card) tràn lan.** Chỉ dùng elevation khi thể hiện phân cấp thật; còn lại nhóm bằng khoảng trắng, `divide-y`, `border-t`.
4. **Một ngôn ngữ chuyển động.** 1 khoảnh khắc orchestrated ở hero; hover/active phản hồi hành động; reveal theo viewport. Luôn tôn trọng `prefers-reduced-motion`.
5. **Trạng thái nghiệp vụ hiển thị bằng ngôn ngữ người dùng**, không phải mã hệ thống (`held` → "Đã giữ phòng", `overdue` → "Quá hạn").
6. **Tiền là chuỗi decimal** từ API; hiển thị qua formatter, **không** tính bằng float ở client.
7. **Gated data:** địa chỉ, SĐT chủ nhà, toạ độ bị khóa khi chưa đăng nhập → UI hiển thị "Đăng nhập để xem", không lộ dữ liệu.
8. **A11y là mặc định:** focus thấy rõ, contrast AA, form label trên input, error dưới input, keyboard đầy đủ.

---

## 4. Information Architecture & Route Map

```
src/app/
├─ layout.tsx                     # root: font, ThemeProvider (giữ nguyên)
├─ globals.css                    # tokens tenant (mở rộng)
├─ page.tsx                       # LANDING (thay redirect /login hiện tại)
│
├─ (marketing)/                   # Public shell: SiteHeader + SiteFooter
│  ├─ layout.tsx
│  ├─ page.tsx                    # [PLAN-02] Landing
│  ├─ tim-phong/page.tsx          # [PLAN-03] Kết quả tìm kiếm + bộ lọc
│  ├─ nha/[slug]/page.tsx         # [PLAN-04] Chi tiết nhà
│  ├─ phong/[id]/page.tsx         # [PLAN-04] Chi tiết phòng
│  ├─ ve-chung-toi/page.tsx       # Giới thiệu (tĩnh)
│  ├─ lien-he/page.tsx            # Liên hệ (tĩnh)
│  ├─ dieu-khoan/page.tsx         # Điều khoản (tĩnh)
│  └─ chinh-sach-bao-mat/page.tsx # Bảo mật (tĩnh)
│
├─ (auth)/                        # Giữ nguyên khung, tinh chỉnh [PLAN-05]
│  ├─ layout.tsx
│  ├─ login, register, register/verify, forgot-password, reset-password
│
├─ (portal)/                      # [PLAN-06] Portal shell
│  ├─ layout.tsx                  # PortalHeader + MobileTabBar + footer + SessionGate
│  └─ tai-khoan/
│     ├─ page.tsx                 # Tổng quan người thuê
│     ├─ yeu-cau-thue/            # [PLAN-07]
│     ├─ coc/                     # [PLAN-07]
│     ├─ hop-dong/                # [PLAN-08]
│     ├─ hoa-don/                 # [PLAN-09]
│     ├─ thanh-toan/[id]/         # [PLAN-09]
│     ├─ su-co/                   # [PLAN-10]
│     ├─ tra-phong/               # [PLAN-11]
│     ├─ yeu-thich/               # [PLAN-12]
│     ├─ thong-bao/               # [PLAN-12]
│     └─ cai-dat/                 # [PLAN-12]
│
└─ sitemap.ts / robots.ts         # [PLAN-13] SEO từ /public/sitemap
```

> `/` hiện đang `redirect("/login")` — sẽ thay bằng landing ở PLAN-02.

---

## 5. Design System (tóm tắt — chi tiết ở PLAN-01)

- **Font:** Be Vietnam Pro (đã cấu hình trong `layout.tsx`), weights 400–800.
- **Primary:** `--primary #2563EB` (light) / `#60A5FA` (dark). Chỉ cho hành động & liên kết.
- **Status/data:** `--status-green|indigo|yellow|red|gray` (định nghĩa ở `@repo/ui/styles/theme.css`).
- **Radius:** giữ `--radius: 0.5rem` + scale `sm→4xl` đã khai báo.
- **Token bổ sung (nơi đặt):**
  - Dùng chung 3 app → `Frontend/packages/ui/src/styles/theme.css`.
  - Riêng tenant → `Frontend/apps/tenant/src/app/globals.css`.
  - Gồm: `--surface*`, `--shadow-card/pop/header`, `--ease-out-expo`, `--dur-*`, `--container-max`, `--section-y`, `--text-*`.
- **Icon:** Lucide (đã cấu hình `components.json`), `strokeWidth` thống nhất 1.9.
- **shadcn/ui:** style `base-nova`, thêm component qua `npx shadcn@latest add ...` khi cần.

---

## 6. Lớp dữ liệu dùng chung (Frontend/packages)

Theo `Frontend/AGENTS.md`: phần dùng chung cho admin/landlord/tenant phải nằm ở `packages`, không lặp trong app.

| Package | Bổ sung trong PLAN-01 |
|---|---|
| `@repo/api-client` | `public-api`, `me-api`, `favorite-api`, `rental-request-api`, `deposit-api`, `contract-api`, `billing-api`, `payment-api`, `maintenance-api`, `move-out-api`, `notification-api`, `upload-api`; hook React Query helpers (`useApiQuery`, `useApiMutation`) |
| `@repo/types` | DTO cho house/room card, house/room detail, bill, payment, contract, deposit, maintenance, notification, pagination |
| `@repo/formatters` | `formatMoney` (chuỗi decimal → "1.500.000 ₫"), `formatArea`, `formatDate`, `formatRelativeTime`, `formatStatusLabel` |
| `@repo/contracts` | Zod validate cho form public (filter), request thuê, báo sự cố, thông tin cá nhân |

> Mọi request tiền (`POST /payments`, cọc, refund) phải gửi header **`Idempotency-Key`** (đã hỗ trợ qua `ApiRequestConfig.idempotencyKey`).

---

## 7. Session & Auth flow

- Access token lưu in-memory qua `authStore` (zustand vanilla), refresh cookie httpOnly.
- `SessionProvider` (client, đặt trong `(portal)/layout.tsx`): khi mount gọi `/auth/refresh`; expose `status: "loading" | "guest" | "authenticated"` + `user`.
- Route portal bọc `SessionGate`: `loading` → skeleton; `guest` → `redirect('/login?next=<path>')`.
- Login/register thành công → điều hướng `next` hợp lệ, mặc định `/tai-khoan`.
- Logout: gọi `/auth/logout`, `clearAuth()`, về `/`.

---

## 8. Quy ước chung khi triển khai

- **Tiền:** luôn là chuỗi từ API (`"1500000.00"`). Hiển thị bằng `formatMoney`; không cộng/so sánh bằng số thực. Nếu cần tính, dùng `decimal.js`.
- **Ngày:** ISO string → `formatDate` (vi-VN, dd/MM/yyyy), `formatRelativeTime` cho thông báo.
- **Pagination:** public dùng **cursor** (`nextCursor` + load-more); các `/me/*` dùng `page/limit` + `pagination`.
- **Error envelope:** dùng `ApiError.code`, `details[]` để map lỗi về field; message người dùng thân thiện.
- **Upload:** ảnh sự cố/CCCD/chứng từ qua `POST /uploads/proxy/:purpose` (hoặc presign nếu `directEnabled`); hiển thị file private qua URL ký `/files/signed-url`.
- **API base:** `process.env.NEXT_PUBLIC_API_URL` (đã có `src/lib/api.ts`).
- **Next 16:** dùng Server Components cho trang public (fetch trực tiếp hoặc qua server helper), Client Components cho tương tác. Đọc guide trong `node_modules/next/dist/docs/` trước khi dùng API mới.

---

## 9. Thứ tự thực thi & phụ thuộc

```
PLAN-00
  └─ PLAN-01 (Foundation + data layer)   ← bắt buộc trước mọi phase UI
       ├─ PLAN-02 Home
       ├─ PLAN-03 Search
       ├─ PLAN-04 Property detail  (02,03,04 có thể song song)
       └─ PLAN-05 Auth onboarding
            └─ PLAN-06 Portal overview
                 ├─ PLAN-07 Requests & Deposits
                 ├─ PLAN-08 Contract & Handover
                 ├─ PLAN-09 Bills & Payments
                 ├─ PLAN-10 Maintenance
                 ├─ PLAN-11 Move-out & Settlement
                 └─ PLAN-12 Account / Favorites / Notifications
                      └─ PLAN-13 Quality & Launch
```

**Dependencies kỹ thuật:** 06 phụ thuộc 01 (SessionProvider) + 05 (login redirect). 07/09 phụ thuộc shared `payment-api`/`deposit-api`. 04 dùng chung `PropertyCard`/`RoomCard` từ 03.

---

## 10. Checklist tiến độ

- [ ] PLAN-01 Foundation & Design System
- [ ] PLAN-02 Public Home
- [ ] PLAN-03 Search Results
- [ ] PLAN-04 Property Detail
- [ ] PLAN-05 Auth Onboarding
- [ ] PLAN-06 Portal Overview
- [ ] PLAN-07 Rental Requests & Deposits
- [ ] PLAN-08 Contract & Handover
- [ ] PLAN-09 Bills & Payments
- [ ] PLAN-10 Maintenance
- [ ] PLAN-11 Move-out & Settlement
- [ ] PLAN-12 Account / Favorites / Notifications
- [ ] PLAN-13 Quality & Launch

---

## 11. Definition of Done (áp dụng mọi phase)

- [ ] Responsive 360 / 768 / 1024 / 1280, không tràn ngang.
- [ ] Đủ 4 trạng thái: loading (skeleton đúng hình), empty, error, success.
- [ ] Dark mode hiển thị đúng, contrast AA.
- [ ] Keyboard điều hướng được, focus ring rõ, aria-label cho icon-only.
- [ ] `prefers-reduced-motion` tắt animation không thiết yếu.
- [ ] Không hard-code tiền/ngày; dùng formatter.
- [ ] Lint + typecheck pass (`pnpm lint`, `pnpm typecheck` trong `apps/tenant`).
- [ ] Copy tiếng Việt tự nhiên, không lặp, không placeholder kiểu "Lorem".
