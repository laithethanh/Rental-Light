# Giai đoạn 01 — Nền tảng thiết kế & vỏ ứng dụng Chủ trọ

## 1. Mục tiêu

- Thiết lập ngôn ngữ thị giác riêng cho app Chủ trọ dựa trên token hiện có, bổ sung token tài chính/vận hành và typography số liệu.
- Thay `LandlordLayout` dạng header đơn giản bằng **console shell**: sidebar nhóm chức năng, topbar có bộ chuyển nhà trọ, thông báo, chế độ sáng/tối, menu tài khoản; responsive thành drawer trên mobile/tablet.
- Đưa các primitive UI dùng chung vào `@repo/ui`; tạo các component miền (domain) riêng trong app landlord.
- Thiết lập nền tảng kỹ thuật: hook quyền theo `/me/permissions`, context nhà đang chọn, quy ước TanStack Query key, format tiền/ngày, xử lý 409, `Idempotency-Key`, trạng thái loading/empty/error.
- Tinh chỉnh nhẹ giao diện các trang auth hiện có theo ngôn ngữ mới, không đổi luồng.

## 2. Định hướng thị giác

- **Cảm giác:** bàn điều hành vận hành nhà trọ — điềm tĩnh, tin cậy, sắc nét, giàu thông tin nhưng có khoảng thở.
- **Font:** giữ `Be Vietnam Pro` (đã nạp trong `index.html`).
- **Số liệu:** thêm class `.metric-value` (weight 700/800, `letter-spacing: -0.02em`, `font-variant-numeric: tabular-nums`) và `.money` (tabular-nums, không rớt dòng) cho tiền, chỉ số, mã phòng, mã hóa đơn.
- **Chuyển động:** dùng `--ease-*`, `--duration-*` hiện có; chỉ hover/focus, panel trượt drawer, skeleton; tôn trọng `prefers-reduced-motion`.
- **Icon:** Lucide, size 16/18/20, stroke 1.75–2; không trộn icon set khác.

### 2.1 Token bổ sung

Thêm vào `Frontend/packages/ui/src/styles/theme.css` và `console.css` (khai báo light + `.dark`):

| Token | Light | Dark | Mục đích |
|---|---|---|---|
| `--finance-received` | `#059669` | `#34d399` | Đã thu / thành công |
| `--finance-outstanding` | `#d97706` | `#fbbf24` | Còn phải thu / chờ xác nhận |
| `--finance-overdue` | `#dc2626` | `#f87171` | Quá hạn |
| `--finance-deposit` | `#7c3aed` | `#a78bfa` | Tiền cọc / hoàn cọc |
| `--finance-neutral` | `#475569` | `#94a3b8` | Nháp / chưa phát hành |
| `--chart-1` … `--chart-5` | xanh dương, xanh lá, hổ phách, tím, hồng nhạt | tông sáng hơn | Biểu đồ |
| `--sidebar-width` | `264px` | `264px` | Sidebar desktop |
| `--topbar-height` | `64px` | `64px` | Topbar |
| `--content-max` | `1440px` | `1440px` | Giới hạn nội dung |

Alias trong `Frontend/apps/landlord/src/index.css` (hoặc file token riêng `src/styles/landlord.css` được import sau `console.css`): utility `.surface-panel`, `.data-row-hover`, `.metric-value`, `.money`, `.text-finance-*`.

### 2.2 Thành phần đưa vào `@repo/ui`

Tạo trong `Frontend/packages/ui/src/components/` và export qua `@repo/ui` (giữ các export hiện có):

- `Button` (variants: primary, secondary, outline, ghost, destructive; sizes sm/md/lg; `loading`, icon trái/phải).
- `IconButton`.
- `TextField`, `Textarea`, `Select`, `Field` (label, hint, error, required; id sinh tự động; `aria-invalid`/`aria-describedby`).
- `Tabs`, `SegmentedControl`.
- `Modal`, `Sheet` (drawer phải, dùng cho chi tiết/chi tiết nhanh trên mobile), `ConfirmDialog`.
- `EmptyState`, `Skeleton`, `Pagination`, `Toast`/`ToastProvider` hoặc cơ chế thông báo đơn giản có thể gọi từ ngoài component.
- `StatusBadge` hiện có được giữ nguyên; bổ sung mapping domain còn thiếu ở `@repo/formatters/src/status.ts` khi các giai đoạn sau cần.

Quy ước: primitive dùng chung đặt trong `@repo/ui`; component gắn với nghiệp vụ landlord đặt trong `Frontend/apps/landlord/src/components/`.

### 2.3 Thành phần miền landlord

- `HouseSwitcher`: combobox chọn nhà trọ đang làm việc (gọi `GET /landlord/houses?limit=100`); hiển thị tên nhà + tỉnh/thành; khi đổi nhà, điều hướng tới cùng section của nhà mới nếu đang ở route theo nhà; lưu `landlord-house-id` vào localStorage và đồng bộ URL.
- `PageHeader`: tiêu đề, mô tả, breadcrumb ngắn, actions.
- `MoneyText`: format theo `@repo/formatters`, prop `tone` (default/received/outstanding/overdue/deposit), hiển thị chuỗi tiền từ API, không tự cộng trừ bằng `Number` ở UI.
- `MetricCard`: nhãn, giá trị lớn, biểu tượng, xu hướng/phụ chú, tông màu.
- `StatusTabs`: tab trạng thái có badge đếm, scroll ngang trên mobile.
- `DetailDrawer`: wrapper `Sheet` có header + nội dung cuộn + sticky footer hành động.
- `ActivityTimeline`: dòng thời gian trạng thái/sự kiện.
- `ImageViewer`: lightbox xem ảnh chứng từ/ảnh phòng, hỗ trợ Esc/click nền.
- `FileUploadField`: chọn ảnh/tệp, upload theo purpose bằng `/uploads/presign` → `/uploads/complete` (hoặc proxy nếu phù hợp), xem trước, xóa, trạng thái lỗi; gắn `mediaId` vào form.
- `LoadingBlock`, `ErrorBlock`, `PageSkeleton`.

### 2.4 App shell & điều hướng

- Sidebar desktop cố định (`bg-sidebar`, token hiện có), logo “Trọ Tốt” + nhãn “Chủ trọ”.
- Nhóm menu:
  1. **Tổng quan:** `/dashboard`
  2. **Kinh doanh:** `/requests`, `/deposits`, `/contracts`, `/bills`, `/receivables`, `/payments`, `/maintenance`, `/move-outs`, `/settlements`
  3. **Tài sản:** `/houses`
  4. **Tiếp thị:** `/listings`, `/listing-orders`, `/listing-packages`
  5. **Tài khoản:** `/subscription`, `/profile`, `/bank-accounts`, `/settings`
- Các mục Kinh doanh/Tài sản khi đang ở context nhà sẽ điều hướng tới `/houses/:houseId/...` nếu phù hợp; nếu chưa chọn nhà thì điều hướng tới danh sách nhà hoặc hiển thị trạng thái chọn nhà. Ở giai đoạn 01 chỉ dựng route placeholder/redirect, nội dung trang chi tiết nằm ở các giai đoạn sau.
- Topbar sticky: nút hamburger (mobile), tiêu đề trang hiện tại, `HouseSwitcher`, nút hành động nhanh (menu: Thêm nhà, Thêm phòng, Tạo hợp đồng, Tạo hóa đơn — chỉ enable khi có quyền và nhà), chuông thông báo (placeholder, nối API ở giai đoạn 03), nút sáng/tối, avatar dropdown (Hồ sơ, Cài đặt, Đăng xuất).
- Mobile/tablet nhỏ: sidebar là drawer mở bằng hamburger; topbar gọn; menu nhóm trong drawer; giữ `LogoutConfirmDialog`.
- Giữ nguyên kiểm tra role: chỉ role `landlord`; tài khoản platform admin bị chặn với thông báo như hiện tại; tài khoản không có vai trò chủ trọ bị chặn.
- Nếu người dùng có nhiều hơn một nhà: `HouseSwitcher` bắt buộc trước khi thao tác nhóm vận hành. Nếu chưa có nhà nào: màn hình rỗng hướng dẫn tạo nhà.

### 2.5 Nền tảng dữ liệu & lỗi

- Quy ước query key trong `src/lib/query-keys.ts`: `["landlord","houses"]`, `["landlord","house",houseId,"rooms"]`, ...; invalidate theo tiền tố nhà khi mutation.
- Hook `usePermissions`: gọi `GET /me/permissions`, trả `has(code)`, cache theo session; component `Can`/`PermissionGate` để ẩn nút và hiển thị thông báo nếu cần.
- Hook `useLandlordProfile`: gọi `GET /landlord/profile` cho trạng thái KYC (dùng ở giai đoạn 02+).
- `src/lib/format.ts`: format tiền VND từ chuỗi API, ngày `dd/MM/yyyy`, ngày giờ, số chỉ số, hiển thị `—` cho null.
- `src/lib/idempotency.ts`: sinh key UUID (`crypto.randomUUID()`); `api-client` nhận option header; mọi POST tạo giao dịch tiền (payment, cash payment, refund transfer, pay invoice) phải gửi `Idempotency-Key`.
- Error handling: helper đọc lỗi API (message, details theo field, status 409/403/404); 409 hiển thị toast/dialog “Trạng thái đã thay đổi, dữ liệu được làm mới” và invalidate query liên quan.
- `ErrorBlock` cho query lỗi; `retry` giới hạn; `QueryProvider` giữ cấu hình hiện có.
- Form pattern: React Hook Form + Zod; schema khớp validator backend; convert tiền sang chuỗi trước khi gửi.

### 2.6 Tinh chỉnh auth pages

- Giữ nguyên hành vi các trang `login`, `register`, `register/verify`, `forgot-password`, `reset-password`.
- Thống nhất logo, màu nền, card, nút bấm theo token mới; thêm panel giới thiệu ngắn (ẩn trên mobile) nếu không ảnh hưởng layout hiện tại; đảm bảo focus state và keyboard.

## 3. File dự kiến chạm

- `Frontend/packages/ui/src/styles/theme.css`, `console.css`
- `Frontend/packages/ui/src/components/*`, `Frontend/packages/ui/src/index.ts`
- `Frontend/apps/landlord/src/index.css`, `src/App.tsx`, `src/main.tsx` (nếu cần)
- `Frontend/apps/landlord/src/components/landlord-layout.tsx` (viết lại), các component shell mới trong `src/components/layout/`
- `Frontend/apps/landlord/src/components/ui/*` (domain components)
- `Frontend/apps/landlord/src/lib/*` (`query-keys.ts`, `format.ts`, `idempotency.ts`, `permissions.ts`, `house-context.tsx`, `errors.ts`)
- `Frontend/apps/landlord/src/hooks/*`
- Các trang auth hiện có (tinh chỉnh nhẹ)

## 4. Tiêu chí nghiệm thu

- Chuyển desktop/mobile/tablet mượt; sidebar không vỡ ở 360px; drawer đóng bằng Esc và click nền, focus được giữ đúng.
- Chế độ sáng/tối hiển thị đúng toàn bộ shell, token tài chính và primitive.
- `HouseSwitcher` nhớ nhà đã chọn, đổi nhà cập nhật URL/context, có trạng thái loading/empty/lỗi rõ.
- Không còn header `max-w-5xl` cũ; auth pages vẫn hoạt động y như trước.
- `@repo/ui` build/typecheck sạch; landlord app build/typecheck sạch.
- Các thành phần mới có trạng thái loading, disabled, focus-visible, lỗi; không dùng float/Number để cộng tiền.
