# PLAN-00 — Foundation: Design System, Shell & Permission

> Giai đoạn: 00 (bắt buộc trước mọi giai đoạn khác)
> Phụ thuộc: không
> Phạm vi: token, layout shell, navigation, routing, permission, shared components, types, API client

## 1. Mục tiêu

Dựng nền tảng dùng chung cho toàn bộ admin console để 13 giai đoạn sau chỉ việc lắp màn hình:

- Bộ token bổ sung theo hướng "Navy Control Room", không phá token hiện có.
- Shell mới: sidebar nhóm, topbar breadcrumb, mobile drawer.
- Route map đầy đủ 14 module + permission gate.
- Bộ component dùng chung (DataTable, PageHeader, StatCard, FilterBar...).
- Types + API client cho toàn bộ endpoint admin hiện có.
- Cơ chế `usePermissions` + `<Can>` dùng chung cho cả 3 app.

## 2. Nguyên tắc thiết kế

- **Navy Control Room**: giữ sidebar `#0b1220`, primary `#2563eb`, font "Be Vietnam Pro"; tăng độ tương phản bằng accent cyan `#38bdf8` cho tín hiệu "live/healthy".
- **Data-dense nhưng thoáng**: row 48px, sticky header, `tabular-nums` cho tiền/số, `font-mono` cho mã.
- **Phân cấp rõ**: mỗi trang theo nhịp `PageHeader → KPI (nếu có) → FilterBar → DataTable → Pagination`.
- **Không thêm thư viện chart**: dashboard dùng stat card + thanh tỉ lệ CSS từ dữ liệu `system-report`.
- **Không bịa API**: mọi nút phải map tới endpoint thật; tính năng thiếu ghi chú "future".
- **Tái sử dụng**: generic component đặt trong `@repo/ui`; composition riêng admin đặt trong `apps/admin/src/components`.

## 3. Token bổ sung

Tạo file mới `Frontend/apps/admin/src/styles/admin.css` và import sau `console.css` trong `Frontend/apps/admin/src/index.css`:

```css
@import "tailwindcss";
@import "@repo/ui/styles.css";
@import "@repo/ui/console.css";
@import "@repo/ui/auth.css";
@import "./styles/admin.css";
```

Nội dung `admin.css`:

```css
:root {
  --admin-accent: #38bdf8;
  --admin-accent-soft: #e0f2fe;
  --admin-accent-strong: #0284c7;

  --data-row-height: 48px;
  --table-stripe: #f8fafc;
  --table-header-bg: #f1f5f9;

  --focus-ring: 0 0 0 3px color-mix(in srgb, var(--ring) 35%, transparent);
  --sidebar-active-bar: #38bdf8;
  --surface-glass: color-mix(in srgb, var(--card) 82%, transparent);

  --admin-grid-line: #e8eef6;
}

.dark {
  --admin-accent: #38bdf8;
  --admin-accent-soft: #082f49;
  --admin-accent-strong: #7dd3fc;

  --table-stripe: #0f1a2e;
  --table-header-bg: #111b2e;

  --sidebar-active-bar: #38bdf8;
  --surface-glass: color-mix(in srgb, var(--card) 72%, transparent);

  --admin-grid-line: #1e293b;
}

@theme inline {
  --color-admin-accent: var(--admin-accent);
  --color-admin-accent-soft: var(--admin-accent-soft);
  --color-admin-accent-strong: var(--admin-accent-strong);
  --color-table-stripe: var(--table-stripe);
  --color-table-header: var(--table-header-bg);
  --color-admin-grid: var(--admin-grid-line);
}
```

Quy ước dùng:

- Tiền: class `tabular-nums`, component `MoneyText`.
- Mã đơn/mã thanh toán/id: `font-mono text-xs`.
- Focus: dùng `--focus-ring` cho mọi control tương tác.
- Active sidebar: thanh dọc 3px `--sidebar-active-bar` + nền `--sidebar-accent`.

## 4. Layout shell

Thay `AdminLayout` bằng `AdminShell` tại `Frontend/apps/admin/src/components/admin-shell.tsx`.

```
┌──────────────────────────────────────────────────────────────┐
│ Sidebar 264px           │ Topbar 64px (sticky)                │
│ ┌─────────────────────┐ │ ┌─────────────────────────────────┐ │
│ │ BrandMark + title   │ │ │ Breadcrumb · Page title          │ │
│ │                     │ │ │                 theme  user menu │ │
│ │ TỔNG QUAN           │ │ └─────────────────────────────────┘ │
│ │  • Tổng quan        │ │                                     │
│ │ KIỂM DUYỆT          │ │  <main max-w-[1440px] px-6 py-6>    │
│ │  • Nhà              │ │   <Outlet />                        │
│ │  • Tin đăng         │ │                                     │
│ │  • Hồ sơ chủ trọ    │ │                                     │
│ │ KINH DOANH          │ │                                     │
│ │  • Đơn đăng tin     │ │                                     │
│ │  • Gói & giá        │ │                                     │
│ │  • Phí quản lý      │ │                                     │
│ │  • Hoá đơn phí      │ │                                     │
│ │ CỘNG ĐỒNG           │ │                                     │
│ │  • Báo cáo          │ │                                     │
│ │  • Đánh giá         │ │                                     │
│ │ HỆ THỐNG            │ │                                     │
│ │  • Người dùng       │ │                                     │
│ │  • Vai trò          │ │                                     │
│ │  • Nhật ký          │ │                                     │
│ │  • Cấu hình         │ │                                     │
│ │ ─────────────────── │ │                                     │
│ │ User card + logout  │ │                                     │
│ └─────────────────────┘ │                                     │
└──────────────────────────────────────────────────────────────┘
```

Chi tiết:

- Desktop `md:grid md:grid-cols-[264px_1fr]`.
- Mobile: sidebar ẩn, mở bằng `Sheet` từ trái; topbar có nút menu.
- Sidebar sticky `h-screen`, chỉ vùng nav scroll.
- Topbar sticky `top-0 z-30`, nền `bg-background/85 backdrop-blur`.
- Breadcrumb: `Tổng quan / <Nhóm> / <Trang>`; trang index chỉ 1 cấp.
- User menu: tên, role hiển thị, theme toggle, đăng xuất (dùng `LogoutConfirmDialog`).
- Guard: `status=loading` → skeleton shell; `guest` → `/login`; `!hasPlatformAccess` → màn 403 hiện có.

## 5. Navigation & route map

### 5.1 Nhóm nav

| Nhóm | Item | Route | Permission |
|---|---|---|---|
| Tổng quan | Tổng quan | `/` | `system:report_view` |
| Kiểm duyệt | Nhà | `/houses` | `house:review` |
| Kiểm duyệt | Tin đăng | `/listings` | `listing:moderate` |
| Kiểm duyệt | Hồ sơ chủ trọ | `/landlord-applications` | `accounts:kyc_approve` |
| Kinh doanh | Đơn đăng tin | `/orders` | `listing:moderate` |
| Kinh doanh | Gói & giá | `/packages` | `listing:price_manage` |
| Kinh doanh | Phí quản lý | `/subscriptions` | `subscription:manage` |
| Kinh doanh | Hoá đơn phí | `/subscription-invoices` | `subscription:manage` |
| Cộng đồng | Báo cáo | `/reports` | `report:moderate` |
| Cộng đồng | Đánh giá | `/reviews` | `review:moderate` |
| Hệ thống | Người dùng | `/users` | `accounts:view` |
| Hệ thống | Vai trò | `/roles` | `role:view` |
| Hệ thống | Nhật ký | `/activity-logs` | `system:log_view` |
| Hệ thống | Cấu hình | `/settings` | `system:settings` |

Quy tắc: item không có quyền thì ẩn; nhóm rỗng thì ẩn cả nhóm. `firstAllowedPath(has)` (tính từ danh sách nav theo đúng thứ tự bảng trên) là đường dẫn mặc định sau đăng nhập và CTA của `ForbiddenState`: thường là `/` nếu có `system:report_view`. Nếu user có platform access nhưng không có quyền của bất kỳ item nào → shell hiển thị màn "Chưa được phân quyền" + nút Đăng xuất (không render dashboard).

### 5.2 Route chi tiết

| Route | Component | Permission |
|---|---|---|
| `/` | `DashboardPage` | `system:report_view` |
| `/users` | `UsersPage` | `accounts:view` |
| `/users/:userId` | `UserDetailPage` | `accounts:view` |
| `/roles` | `RolesPage` | `role:view` |
| `/landlord-applications` | `LandlordApplicationsPage` | `accounts:kyc_approve` |
| `/landlord-applications/:userId` | `LandlordApplicationDetailPage` | `accounts:kyc_approve` |
| `/houses` | `HousesPage` | `house:review` |
| `/houses/:houseId` | `HouseDetailPage` | `house:review` |
| `/listings` | `ListingsPage` | `listing:moderate` |
| `/listings/:listingId` | `ListingDetailPage` | `listing:moderate` |
| `/orders` | `OrdersPage` | `listing:moderate` |
| `/packages` | `PackagesPage` | `listing:price_manage` |
| `/subscriptions` | `SubscriptionsPage` | `subscription:manage` |
| `/subscription-invoices` | `SubscriptionInvoicesPage` | `subscription:manage` |
| `/reports` | `ReportsPage` | `report:moderate` |
| `/reports/:reportId` | `ReportDetailPage` | `report:moderate` |
| `/reviews` | `ReviewsPage` | `review:moderate` |
| `/activity-logs` | `ActivityLogsPage` | `system:log_view` |
| `/settings` | `SettingsPage` | `system:settings` |
| `/login` | `LoginPage` | public |
| `*` | `NotFoundPage` | public |

`App.tsx` mới:

```tsx
<Routes>
  <Route path="/login" element={<LoginPage />} />
  <Route element={<AdminShell />}>
    <Route index element={<DashboardPage />} />
    <Route path="users" element={<UsersPage />} />
    <Route path="users/:userId" element={<UserDetailPage />} />
    <Route path="roles" element={<RolesPage />} />
    <Route path="landlord-applications" element={<LandlordApplicationsPage />} />
    <Route path="landlord-applications/:userId" element={<LandlordApplicationDetailPage />} />
    <Route path="houses" element={<HousesPage />} />
    <Route path="houses/:houseId" element={<HouseDetailPage />} />
    <Route path="listings" element={<ListingsPage />} />
    <Route path="listings/:listingId" element={<ListingDetailPage />} />
    <Route path="orders" element={<OrdersPage />} />
    <Route path="packages" element={<PackagesPage />} />
    <Route path="subscriptions" element={<SubscriptionsPage />} />
    <Route path="subscription-invoices" element={<SubscriptionInvoicesPage />} />
    <Route path="reports" element={<ReportsPage />} />
    <Route path="reports/:reportId" element={<ReportDetailPage />} />
    <Route path="reviews" element={<ReviewsPage />} />
    <Route path="activity-logs" element={<ActivityLogsPage />} />
    <Route path="settings" element={<SettingsPage />} />
    <Route path="*" element={<NotFoundPage />} />
  </Route>
</Routes>
```

Bọc mỗi route bằng `<RequirePermission code="...">` (component trong `apps/admin/src/components/require-permission.tsx`) để chặn truy cập trực tiếp URL.

## 6. Permission dùng chung

### 6.1 Nguồn dữ liệu

`GET /me/permissions` trả:

```ts
{ permissions: Array<{ code: string; module: string; action: string; scopeType: "platform" | "self" }> }
```

### 6.2 Trích xuất shared (theo `Frontend/AGENTS.md`)

Hiện landlord đã có `use-permissions.ts`, `permissions.ts`, `fetchMyPermissions` — chuyển thành shared:

- `@repo/types/src/rbac.ts`: `EffectivePermission` (hiện định nghĩa trùng ở `apps/landlord/src/lib/landlord-api.ts`), `PERMISSION_CODES` (mirror `Backend/src/constants/rbac.ts`), `hasPermissionCode`, `hasAnyPermissionCode`, `hasAllPermissionCodes`.
- `@repo/api-client/src/account.ts`: `MeApi.getPermissions` đã tồn tại nhưng trả `api.get<unknown>("/me/permissions")` — đổi thành `api.get<{ permissions: EffectivePermission[] }>("/me/permissions")`; thêm helper `fetchMyPermissions(api): Promise<EffectivePermission[]>` (unwrap `.permissions`, giống bản trong `apps/landlord/src/lib/landlord-api.ts`).
- `@repo/ui/src/vite/use-permissions.ts`: hook `usePermissions()` dùng `useQuery(["me","permissions",userId])`, `staleTime: 5 * 60_000` (chuyển từ `apps/landlord/src/hooks/use-permissions.ts`).
- `@repo/ui/src/vite/can.tsx`: `<Can code="house:review">` và `<Can anyOf={[...]}>`.
- Cập nhật landlord app dùng shared, xóa bản sao để tránh lệch.

### 6.3 Hành vi

- `usePermissions().has(code)` trả `false` khi đang tải (an toàn).
- Nút ghi: `disabled` + tooltip "Bạn không có quyền" khi thiếu; hoặc ẩn hẳn nếu hành động không cần hiển thị.
- Trang thiếu quyền đọc: render `ForbiddenState` thay vì redirect (giữ URL để user biết). CTA "Về trang mặc định" dùng `firstAllowedPath(has)`; nếu user không có quyền item nào thì CTA chỉ còn Đăng xuất.
- Backend vẫn là chốt cuối; UI chỉ hỗ trợ.

## 7. Shared components

Đặt generic trong `Frontend/packages/ui/src/components/`, export qua `@repo/ui`.

| Component | Props chính | Ghi chú |
|---|---|---|
| `PageHeader` | `title, description?, breadcrumb?, actions?, backTo?` | Sticky optional |
| `FilterBar` | `children, onReset?, sticky?` | Wrap search + tabs + select |
| `SearchInput` | `value, onChange, placeholder, debounceMs=300` | Có icon search, nút xoá |
| `StatCard` | `label, value, hint?, icon, tone?, trend?` | `tabular-nums` |
| `DataTable<T>` | `columns, rows, rowKey, loading, empty, onRowClick?, stickyHeader?` | Generic; mobile render card |
| `DetailSection` | `title, description?, actions?, children` | Card section |
| `KeyValueList` | `items: {label, value, mono?}[]` | 2 cột responsive |
| `Timeline` | `items: {title, time, description?, tone?}[]` | Dùng cho KYC/report |
| `RatingStars` | `value, max=5, size?` | Read-only |
| `JsonDiff` | `before, after` | Pretty JSON, highlight key đổi |
| `Avatar` | `src?, name, size?` | Fallback initials |
| `MoneyText` | `value: string, currency?` | Dùng `formatMoney` |
| `DateTimeText` | `value, mode?` | Tuyệt đối/tương đối |
| `TableSkeleton` | `rows, columns` | Loading |
| `ErrorState` | `error, onRetry` | Map `ApiError` |
| `ForbiddenState` | `permission?` | 403 |
| `NotFoundState` | `message?` | 404 |

Quy ước `DataTable`:

```ts
interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  align?: "left" | "right" | "center";
  width?: string;
  hideBelow?: "sm" | "md" | "lg";
}
```

- Desktop: `<table>` sticky header, hover row, zebra nhẹ.
- Mobile `< md`: mỗi row thành card `label: value`; cột `hideBelow` bị ẩn.
- Không sort phía client trừ khi cột đánh dấu `sortable`; ưu tiên sort server nếu endpoint hỗ trợ (hiện chưa có → không hiển thị sort giả).

## 8. Types bổ sung

Tạo `Frontend/packages/types/src/admin.ts` và export qua `index.ts`:

```ts
export interface AdminUserListItem {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
  avatar: string | null;
  status: "active" | "locked" | string;
  phoneVerifiedAt: string | null;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  roles: RoleAssignmentSummary[];
}

export interface RoleAssignmentSummary {
  id: number;
  roleId: number;
  roleName: string;
  roleDisplayName: string;
  scopeType: "platform" | "self";
  grantedBy: number | null;
  grantedAt: string;
  expiresAt: string | null;
}

export interface AdminUserDetail {
  user: AdminUserListItem;
  sessions: SessionInfo[];
}

export interface RoleWithPermissions {
  id: number;
  name: string;
  displayName: string;
  description: string | null;
  isSystem: boolean;
  scopeType: "platform" | "self";
  permissions: Array<{
    id: number;
    code: string;
    module: string;
    action: string;
    description: string | null;
    isActive: boolean;
  }>;
}

export interface AdminLandlordListItem {
  userId: number;
  fullName: string;
  phone: string;
  email: string | null;
  status: string;
  phoneVerifiedAt: string | null;
  kycStatus: "pending" | "approved" | "rejected" | "suspended";
  displayName: string | null;
  taxCode: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  rejectReason: string | null;
  identity: {
    idCardNumberMasked: string | null;
    idCardNumberLast3: string | null;
    isComplete: boolean;
    idCardIssuedDate: string | null;
    idCardIssuedPlace: string | null;
    dateOfBirth: string | null;
    gender: string | null;
    hometown: string | null;
    permanentAddress: string | null;
  };
}

export interface AdminLandlordDetail {
  profile: {
    userId: number;
    displayName: string | null;
    taxCode: string | null;
    kycStatus: "pending" | "approved" | "rejected" | "suspended";
    rejectReason: string | null;
    reviewedBy: number | null;
    reviewedAt: string | null;
    commissionPercent: string | null;
    createdAt: string;
    updatedAt: string;
  };
  user: {
    id: number;
    fullName: string;
    phone: string;
    email: string | null;
    status: string;
    phoneVerifiedAt: string | null;
    createdAt: string;
  };
  identity: {
    idCardNumberMasked: string | null;
    idCardNumberLast3: string | null;
    idCardIssuedDate: string | null;
    idCardIssuedPlace: string | null;
    dateOfBirth: string | null;
    gender: string | null;
    hometown: string | null;
    permanentAddress: string | null;
    isComplete: boolean;
    media: {
      front: { mediaId: number | null; url: string | null; expiresAt: string | null };
      back: { mediaId: number | null; url: string | null; expiresAt: string | null };
    };
  };
}

export type AdminHouseListItem = House; // từ @repo/types: đúng các cột House backend trả
export type AdminHouseDetail = HouseDetail; // { house, images, summary: { roomsCount, servicesCount } }

export interface AdminReport {
  id: number;
  reporterId: number;
  targetType: "house" | "room" | "review" | "user" | "listing";
  targetId: number;
  reason: "fraud" | "wrong_info" | "inappropriate" | "spam" | "other";
  description: string | null;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  handledBy: number | null;
  handledAt: string | null;
  createdAt: string;
  reporter: { id: number; fullName: string; phone: string; email: string | null } | null;
  handler: { id: number; fullName: string; phone: string; email: string | null } | null;
}

export interface AdminReview {
  id: number;
  houseId: number;
  userId: number;
  contractId: number | null;
  rating: number;
  comment: string | null;
  status: "visible" | "hidden";
  landlordReply: string | null;
  repliedAt: string | null;
  createdAt: string;
  updatedAt: string;
  user: { id: number; fullName: string; phone: string; email: string | null } | null;
  house: { id: number; name: string; slug: string } | null;
}

export interface AdminActivityLog {
  id: number;
  userId: number | null;
  actionType: string;
  entityType: string | null;
  entityId: number | null;
  description: string | null;
  oldData: unknown;
  newData: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  user: { id: number; fullName: string; phone: string; email: string | null } | null;
}

export interface SystemReport {
  generatedAt: string;
  range: { from: string | null; to: string | null };
  overview: {
    users: { total: number; active: number; locked: number };
    landlords: { pendingApplications: number; approved: number; suspended: number };
    houses: { total: number; published: number; pendingReview: number };
    listings: { published: number; pendingReview: number };
    contracts: { active: number };
    bills: { outstanding: number; overdue: number; outstandingAmount: string };
    reports: { pending: number };
    reviews: { visible: number };
    subscriptionInvoices: { outstanding: number; outstandingAmount: string };
  };
  period: {
    paymentCount: number;
    paymentAmount: string;
    subscriptionPaymentCount: number;
    subscriptionPaymentAmount: string;
    newUsers: number;
  };
}
```

`House` và `HouseDetail` đã có sẵn trong `@repo/types` (`src/landlord.ts`), không cần định nghĩa lại shape. Response `GET /admin/houses/:houseId` (`property.service.getHouseDetail`) trả đúng `HouseDetail = { house, images, summary: { roomsCount, servicesCount } }` (ảnh đã hydrate `url` signed). `GET /admin/houses` và `/admin/houses/pending-review` trả mảng `House` (raw columns). Không gọi thêm endpoint rooms/services/amenities ở phạm vi admin này.

## 9. API client

Tạo module mới, export qua `@repo/api-client/src/index.ts`:

### `admin.ts`

```ts
export const createAdminApi = (api: ApiClient) => ({
  listUsers: (query: { page?: number; limit?: number; search?: string; status?: string }) =>
    api.paginated<AdminUserListItem>({ method: "GET", url: "/admin/users", params: query }),
  getUser: async (userId: number): Promise<AdminUserDetail> => {
    const response = await api.get<AdminUserDetail>(`/admin/users/${userId}`);
    return response;
  },
  updateUserStatus: async (userId: number, status: "active" | "locked"): Promise<AdminUserDetail> => {
    const response = await api.patch<AdminUserDetail>(`/admin/users/${userId}/status`, { status });
    return response;
  },
  listRoles: async (): Promise<RoleWithPermissions[]> => {
    const response = await api.get<{ roles: RoleWithPermissions[] }>("/admin/roles");
    return response.roles;
  },
  assignRole: (userId: number, input: { roleId: number; expiresAt?: string | null }) =>
    api.post<{ assignment: RoleAssignmentSummary }>(`/admin/users/${userId}/roles`, input),
  revokeRole: (userId: number, assignmentId: number) =>
    api.delete<{ assignment: RoleAssignmentSummary }>(`/admin/users/${userId}/roles/${assignmentId}`),

  listLandlordApplications: (query: { page?: number; limit?: number; kycStatus?: string; search?: string }) =>
    api.paginated<AdminLandlordListItem>({ method: "GET", url: "/admin/landlord-applications", params: query }),
  getLandlordApplication: async (userId: number): Promise<AdminLandlordDetail> => {
    const response = await api.get<AdminLandlordDetail>(`/admin/landlord-applications/${userId}`);
    return response;
  },
  approveLandlord: async (userId: number): Promise<AdminLandlordDetail> => {
    const response = await api.post<AdminLandlordDetail>(`/admin/landlord-applications/${userId}/approve`);
    return response;
  },
  rejectLandlord: async (userId: number, reason: string): Promise<AdminLandlordDetail> => {
    const response = await api.post<AdminLandlordDetail>(`/admin/landlord-applications/${userId}/reject`, { reason });
    return response;
  },
  suspendLandlord: async (userId: number, reason: string): Promise<AdminLandlordDetail> => {
    const response = await api.post<AdminLandlordDetail>(`/admin/landlords/${userId}/suspend`, { reason });
    return response;
  },
  reinstateLandlord: async (userId: number): Promise<AdminLandlordDetail> => {
    const response = await api.post<AdminLandlordDetail>(`/admin/landlords/${userId}/reinstate`);
    return response;
  },
  updateLandlordCommission: async (userId: number, commissionPercent: string | null): Promise<AdminLandlordDetail> => {
    const response = await api.patch<AdminLandlordDetail>(`/admin/landlords/${userId}/commission`, { commissionPercent });
    return response;
  },
});
```

Lưu ý response (đã đối chiếu controller): `GET /admin/users/:userId` và `PATCH /admin/users/:userId/status` trả `data = { user, sessions }` (khớp `AdminUserDetail`); `GET /admin/roles` trả `{ roles }`; assign/revoke trả `{ assignment }`; landlord detail + approve/reject/suspend/reinstate/commission trả `data = AdminLandlordDetail` trực tiếp; list landlord trả `data = items[]` + pagination. `api.request` đã bóc envelope `data`, nên các kiểu trên dùng đúng trực tiếp.

### `adminProperty.ts`

```ts
export const createAdminPropertyApi = (api: ApiClient) => ({
  listHouses: (query: { page?: number; limit?: number; search?: string; listingStatus?: string; provinceName?: string }) =>
    api.paginated<House>({ method: "GET", url: "/admin/houses", params: query }),
  listPendingHouses: (query: { page?: number; limit?: number; search?: string; provinceName?: string }) =>
    api.paginated<House>({ method: "GET", url: "/admin/houses/pending-review", params: query }),
  getHouse: (houseId: number): Promise<HouseDetail> =>
    api.get<HouseDetail>(`/admin/houses/${houseId}`),
  approveHouse: async (houseId: number): Promise<House> => {
    const response = await api.post<{ house: House }>(`/admin/houses/${houseId}/approve`);
    return response.house;
  },
  rejectHouse: async (houseId: number, rejectReason: string): Promise<House> => {
    const response = await api.post<{ house: House }>(`/admin/houses/${houseId}/reject`, { rejectReason });
    return response.house;
  },
  hideHouse: async (houseId: number, reason?: string | null): Promise<House> => {
    const response = await api.post<{ house: House }>(`/admin/houses/${houseId}/hide`, { reason: reason ?? null });
    return response.house;
  },
  restoreHouse: async (houseId: number): Promise<House> => {
    const response = await api.post<{ house: House }>(`/admin/houses/${houseId}/restore`);
    return response.house;
  },
});
```

Ghi chú: `GET /admin/houses/:houseId` trả `data = { house, images, summary }` (chính là `HouseDetail`) nên `getHouse` trả nguyên object, không bóc `.house`. Backend còn `POST /admin/houses/:houseId/review` (body `{ decision: 'approve' | 'reject', rejectReason? }`, gộp) nhưng UI dùng approve/reject riêng; không bắt buộc thêm client method. Mọi action trên đều cần `house:review`.

### `support.ts`

```ts
export const createSupportApi = (api: ApiClient) => ({
  listReports: (query: { page?: number; limit?: number; status?: string; targetType?: string; reason?: string; search?: string }) =>
    api.paginated<AdminReport>({ method: "GET", url: "/admin/reports", params: query }),
  getReport: async (reportId: number): Promise<AdminReport> => {
    const response = await api.get<{ report: AdminReport }>(`/admin/reports/${reportId}`);
    return response.report;
  },
  updateReportStatus: async (reportId: number, status: "reviewing" | "resolved" | "dismissed"): Promise<AdminReport> => {
    const response = await api.patch<{ report: AdminReport }>(`/admin/reports/${reportId}/status`, { status });
    return response.report;
  },
  listReviews: (query: { page?: number; limit?: number; status?: string; houseId?: number; rating?: number; search?: string }) =>
    api.paginated<AdminReview>({ method: "GET", url: "/admin/reviews", params: query }),
  moderateReview: async (reviewId: number, status: "visible" | "hidden"): Promise<AdminReview> => {
    const response = await api.patch<{ review: AdminReview }>(`/admin/reviews/${reviewId}/status`, { status });
    return response.review;
  },
  listActivityLogs: (query: { page?: number; limit?: number; userId?: number; actionType?: string; entityType?: string; entityId?: number; search?: string; from?: string; to?: string }) =>
    api.paginated<AdminActivityLog>({ method: "GET", url: "/admin/activity-logs", params: query }),
  getSystemReport: async (query: { from?: string; to?: string } = {}): Promise<SystemReport> => {
    const response = await api.get<{ report: SystemReport }>("/admin/system-report", { params: query });
    return response.report;
  },
});
```

Lưu ý wrapper (đã đối chiếu `support.controller.ts`): `getReport`/`updateReportStatus` trả `data = { report }`, `moderateReview` trả `data = { review }`, `getSystemReport` trả `data = { report }` → phải unwrap như trên. Danh sách trả `data` là mảng + pagination nên dùng `api.paginated`.

### Bổ sung `listing.ts`

```ts
adminRestore: async (listingId: number): Promise<MyListing> => {
  const response = await api.post<{ listing: MyListing }>(`/admin/listings/${listingId}/restore`);
  return response.listing;
},
```

### Wrapper trong app

- `apps/admin/src/lib/admin-api.ts`
- `apps/admin/src/lib/admin-property-api.ts`
- `apps/admin/src/lib/support-api.ts`
- Giữ `listing-api.ts`, `settings-api.ts`, `subscription-api.ts`.

## 10. Query keys

Tạo `apps/admin/src/lib/query-keys.ts`:

```ts
export const adminKeys = {
  dashboard: (params: Record<string, unknown>) => ["admin", "dashboard", params] as const,
  users: (params: Record<string, unknown>) => ["admin", "users", params] as const,
  user: (id: number) => ["admin", "user", id] as const,
  roles: () => ["admin", "roles"] as const,
  landlordApplications: (params: Record<string, unknown>) => ["admin", "landlord-applications", params] as const,
  landlordApplication: (id: number) => ["admin", "landlord-application", id] as const,
  houses: (params: Record<string, unknown>) => ["admin", "houses", params] as const,
  house: (id: number) => ["admin", "house", id] as const,
  listings: (params: Record<string, unknown>) => ["admin", "listings", params] as const,
  listing: (id: number) => ["admin", "listing", id] as const,
  orders: (params: Record<string, unknown>) => ["admin", "orders", params] as const,
  packages: () => ["admin", "packages"] as const,
  boostPrices: () => ["admin", "boost-prices"] as const,
  subscriptions: (params: Record<string, unknown>) => ["admin", "subscriptions", params] as const,
  subscription: (id: number) => ["admin", "subscription", id] as const,
  subscriptionInvoices: (params: Record<string, unknown>) => ["admin", "subscription-invoices", params] as const,
  reports: (params: Record<string, unknown>) => ["admin", "reports", params] as const,
  report: (id: number) => ["admin", "report", id] as const,
  reviews: (params: Record<string, unknown>) => ["admin", "reviews", params] as const,
  activityLogs: (params: Record<string, unknown>) => ["admin", "activity-logs", params] as const,
  settings: () => ["admin", "settings"] as const,
  permissions: (userId: number | null) => ["admin", "me", "permissions", userId] as const,
};
```

Sau mutation: invalidate list + detail liên quan, và `dashboard` nếu số liệu tổng bị ảnh hưởng.

## 11. Trạng thái & lỗi dùng chung

- **Loading**: `TableSkeleton` cho bảng; skeleton card cho detail; nút action có spinner + disable.
- **Empty**: `EmptyState` với icon lucide, tiêu đề, mô tả, CTA (nếu có).
- **Error**: `ErrorState` map `ApiError`:
  - `401` → `session.refetch()`; nếu vẫn lỗi → logout.
  - `403` → `ForbiddenState` (không redirect).
  - `404` → `NotFoundState`.
  - `409` → toast "Dữ liệu đã thay đổi. Tải lại trang để tiếp tục." + nút reload.
  - `422` → map field errors vào form.
  - `429` → hiển thị `Retry-After`.
- **Success**: toast ngắn, invalidate query.

## 12. Responsive, a11y, dark mode

- Breakpoints: `< md` mobile, `md–lg` tablet, `≥ lg` desktop.
- Bảng → card dưới `md`; filter bar wrap; action menu dạng `...`.
- Sidebar mobile: `Sheet` + focus trap, đóng khi chọn route.
- Mọi control có `aria-label`; dialog `role="dialog" aria-modal`; `Esc` đóng; focus trả về trigger.
- Dark mode: kiểm tra mọi token mới có biến `.dark`.
- `prefers-reduced-motion`: tắt animation (đã có trong `console.css`).
- Contrast: chữ trên nền `--muted` đạt AA; không dùng màu làm tín hiệu duy nhất (kèm icon/text).

## 13. Checklist implement

- [ ] Tạo `admin.css`, import vào `index.css`.
- [ ] Tạo `AdminShell`, thay `AdminLayout`; nav nhóm + lọc quyền.
- [ ] Tạo `RequirePermission`, `ForbiddenState`, `NotFoundState`.
- [ ] Cập nhật `App.tsx` route map.
- [ ] Trích xuất `usePermissions`, `Can`, `PERMISSION_CODES` vào shared; cập nhật landlord.
- [ ] Thêm types `admin.ts` vào `@repo/types`.
- [ ] Thêm `admin.ts`, `adminProperty.ts`, `support.ts` vào `@repo/api-client`; bổ sung `adminRestore`.
- [ ] Tạo wrapper API + query keys trong admin app.
- [ ] Tạo shared components: `PageHeader`, `FilterBar`, `SearchInput`, `StatCard`, `DataTable`, `DetailSection`, `KeyValueList`, `Timeline`, `RatingStars`, `JsonDiff`, `Avatar`, `MoneyText`, `DateTimeText`, `TableSkeleton`, `ErrorState`.
- [ ] Kiểm tra dark mode, mobile, keyboard.
- [ ] `pnpm --filter @repo/admin typecheck` + `lint` pass.

## 14. Acceptance criteria

- Shell hiển thị đúng 5 nhóm nav; item thiếu quyền bị ẩn.
- Truy cập URL không đủ quyền → `ForbiddenState`, không crash.
- `usePermissions` hoạt động ở cả admin và landlord (shared).
- `DataTable` render đúng desktop + mobile card.
- Tất cả type/API mới compile, không `any` không cần thiết.
- Không có endpoint nào bị bịa; mọi hàm map đúng route backend.
