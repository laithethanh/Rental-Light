# PLAN-13 — Đăng nhập, chặn truy cập & tinh chỉnh hoàn thiện

> Giai đoạn: 13 (cuối)
> Phụ thuộc: PLAN-00 → PLAN-12
> Quyền: công khai (login); có phiên + `hasPlatformAccess` (khu vực admin)
> Route: `/login`, `*`, trạng thái 403/404

## 1. Mục tiêu

Hoàn thiện trải nghiệm truy cập: màn đăng nhập, chặn khi chưa đăng nhập / không có platform access / thiếu quyền từng trang, 404, error boundary, và rà soát QA cuối cho toàn bộ 14 module.

## 2. Luồng xác thực

| Tình huống | Xử lý |
|---|---|
| Chưa đăng nhập vào route admin | `AdminShell` điều hướng `/login` với `state.from` (giữ pathname + search) |
| Đăng nhập thành công | Quay lại `state.from` nếu hợp lệ, mặc định `firstAllowedPath(has)` (với platform admin có `system:report_view` là `/`; thay vì `/listings` như hiện tại); nếu user không có quyền item nào → màn "Chưa được phân quyền" |
| Đang tải phiên | Splash "Đang kiểm tra phiên đăng nhập…" (brand + spinner) |
| Có phiên, không có `hasPlatformAccess` | Màn từ chối có brand: "Không có quyền truy cập", tên user, nút "Đăng xuất" (mở `LogoutConfirmDialog`) |
| Thiếu quyền trang cụ thể | `<RequirePermission code>` → `ForbiddenState` (không redirect) + nút "Về trang mặc định" (`firstAllowedPath`; nếu không có item nào thì chỉ còn "Đăng xuất") |
| 401 khi đang dùng app | `api-client` refresh; refresh lỗi → `onAuthFailure` xoá token → `/login` |
| 429 | Toast/banner chờ theo `Retry-After` |
| Route không tồn tại | `NotFoundPage` trong shell (nếu đã đăng nhập) hoặc trang 404 công khai |

- **Không** đổi logic backend, không thêm endpoint, không lưu token mới ngoài cơ chế `setAccessToken` hiện có.
- Giữ nguyên `TurnstileWidget`, `loginSchema`, `describeLoginError`, `AUTH_WRONG_PORTAL`, `AUTH_ACCOUNT_LOCKED`, `AUTH_INVALID_CREDENTIALS`, `CAPTCHA_REQUIRED`, `CAPTCHA_FAILED`.

## 3. `/login` — tinh chỉnh

```
┌───────────────────────────┬──────────────────────────────────┐
│  Brand panel (navy)       │  [Cổng quản trị]            [☾]  │
│  Rental Light             │                                  │
│  Trung tâm điều hành      │   ┌──────────────────────────┐  │
│  · Duyệt nhà & tin đăng   │   │  [khiên]  Khu vực bảo mật│  │
│  · Phí quản lý & hoá đơn  │   │  Đăng nhập quản trị      │  │
│  · Kiểm duyệt cộng đồng   │   │  [Tài khoản quản trị]    │  │
│                           │   │  [Mật khẩu]              │  │
│                           │   │  [Turnstile]             │  │
│                           │   │  [     Đăng nhập →     ] │  │
│                           │   └──────────────────────────┘  │
│                           │  © 2026 · Cổng chủ trọ · Cổng thuê│
└───────────────────────────┴──────────────────────────────────┘
```

- Giữ `AuthShell` (đã có brand panel responsive + theme toggle) nhưng đồng bộ ngôn ngữ "Trung tâm điều hành", `aria-live` cho banner lỗi, `autoComplete` đúng, focus ring, loading/success state hiện có.
- Trang `/login` áp dụng token nền từ `auth.css`/`admin.css`; không chuyển người đã có phiên admin khỏi `/login` thành vòng lặp.
- Copy ngắn gọn, không hứa hẹn tính năng không có.

## 4. Trạng thái dùng chung (trong `@repo/ui` hoặc local nếu chỉ admin dùng)

- `ForbiddenState`: icon `ShieldAlert`, tiêu đề "Không có quyền truy cập", mô tả "Tài khoản của bạn không được phép xem mục này.", nút "Về trang mặc định" (dùng `firstAllowedPath`) hoặc "Đăng xuất" nếu không có quyền item nào.
- `NotFoundState`: icon `FileQuestion`, tiêu đề "Không tìm thấy", nút "Về trang mặc định" / "Quay lại".
- `ErrorState`: icon `TriangleAlert`, message từ `getErrorMessage`, nút "Thử lại" (refetch).
- `EmptyState`: icon + tiêu đề + mô tả + action tuỳ chọn.
- `ErrorBoundary` bọc `<Outlet />` trong `AdminShell`: lỗi render → fallback "Có lỗi hiển thị" + nút "Tải lại trang"; log lỗi ra console (không dính dữ liệu nhạy cảm).
- `PageSkeleton` / `TableSkeleton` nhất quán chiều cao với nội dung thật để tránh nhảy layout.

## 5. QA chéo toàn hệ

- [ ] **Route**: 19 route khớp route map PLAN-00; mặc định `/` là dashboard với platform admin (user thiếu `system:report_view` dùng `firstAllowedPath`); `*` là NotFound; không còn redirect `/listings`.
- [ ] **Quyền**: mỗi route bọc `<RequirePermission>` đúng mã (`accounts:view`, `role:view`, `house:review`, `listing:moderate`, `listing:price_manage`, `subscription:manage`, `report:moderate`, `review:moderate`, `system:log_view`, `system:settings`); action trong trang ẩn khi thiếu mã tương ứng (`accounts:manage_others`, `accounts:kyc_approve`, `accounts:kyc_reject`, `role:assign`).
- [ ] **Menu**: nhóm sidebar ẩn mục không có quyền; route vẫn chặn trực tiếp nếu gõ URL.
- [ ] **Tiền**: mọi giá trị hiển thị bằng `formatMoney`; input tiền gửi chuỗi/number đúng schema; không dùng float để cộng tiền.
- [ ] **Ngày giờ**: `formatDate`/`formatDateTime` thống nhất; log dùng `tabular-nums`.
- [ ] **Dark mode**: kiểm mọi trang không có hard-code màu sáng; token `admin.css` + `console.css` phản ánh đủ.
- [ ] **Responsive**: ≥1280 desktop, 768–1279 tablet, <768 mobile; bảng → card hoặc scroll ngang có `aria-label`; sidebar → `Sheet`; filter wrap không tràn.
- [ ] **A11y**: skip-link "Bỏ qua tới nội dung"; focus ring thấy rõ; `Modal`/`Sheet` bẫy focus + `Esc`; `aria-current` cho nav; nút icon có `aria-label`; form có `label` + lỗi nối `aria-describedby`; màu trạng thái kèm chữ.
- [ ] **Đối tượng 18–40**: thuật ngữ quản trị rõ ràng, giọng điệu trung tính, không emoji.
- [ ] **Không UI giả**: không nút tạo/xoá role, gói, hoá đơn, payment/refund/payout, hợp đồng… khi backend chưa có.
- [ ] **Không gọi endpoint ngoài whitelist**: kiểm toàn bộ `lib/*-api.ts` trong admin.

## 6. Checklist implement

- [ ] `AdminShell` (từ PLAN-00) + redirect `/login` mặc định `firstAllowedPath` (platform admin: `/`).
- [ ] `NotFoundPage`, `ForbiddenPage`, route-level `errorElement`/boundary.
- [ ] Đồng bộ copy login; giữ nguyên logic auth/Turnstile.
- [ ] Shared `ErrorState`/`EmptyState` nếu PLAN-00 chưa tạo; kiểm tra export từ `@repo/ui`.
- [ ] Chạy QA chéo, sửa các lỗi nhất quán token/responsive/a11y.

## 7. Acceptance criteria

- Truy cập trực tiếp URL admin khi chưa đăng nhập → `/login`, sau khi đăng nhập quay lại đúng trang.
- Tài khoản không phải platform admin thấy màn từ chối, không thấy shell.
- Thiếu quyền 1 trang thấy `ForbiddenState` đúng trang đó, menu ẩn mục không phù hợp.
- URL lạ hiện `NotFoundPage`; lỗi render không làm trắng toàn app.
- Login hoạt động đầy đủ với Turnstile và các mã lỗi hiện có.
- Toàn bộ checklist QA chéo được tick hoặc ghi chú rõ "future" cho phần backend chưa hỗ trợ.
