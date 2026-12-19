# PLAN-02 — Người dùng & Gán vai trò

> Giai đoạn: 02
> Phụ thuộc: PLAN-00, PLAN-03 (danh sách vai trò)
> Quyền: `accounts:view` (đọc), `accounts:manage_others` (khoá/mở), `role:view` + `role:assign` (gán/thu hồi)
> Route: `/users`, `/users/:userId`

## 1. Mục tiêu

Admin tra cứu người dùng, xem vai trò/phiên, khoá–mở tài khoản và gán–thu hồi vai trò đang hoạt động.

## 2. Endpoint

| Method | Path | Quyền | Dùng cho |
|---|---|---|---|
| GET | `/admin/users?page&limit&search&status` | `accounts:view` | Danh sách |
| GET | `/admin/users/:userId` | `accounts:view` | Chi tiết + sessions |
| PATCH | `/admin/users/:userId/status` `{ status }` | `accounts:manage_others` | Khoá/mở |
| GET | `/admin/roles` | `role:view` | Nguồn chọn vai trò |
| POST | `/admin/users/:userId/roles` `{ roleId, expiresAt? }` | `role:assign` | Gán vai trò |
| DELETE | `/admin/users/:userId/roles/:assignmentId` | `role:assign` | Thu hồi vai trò |

Giới hạn: `limit` tối đa 100, mặc định 20; `search` tìm theo `fullName`, `phone`, `email`.

## 3. Danh sách `/users`

```
┌──────────────────────────────────────────────────────────────┐
│ Người dùng                                                   │
│ Quản lý tài khoản và phân quyền truy cập.                     │
├──────────────────────────────────────────────────────────────┤
│ [ Tất cả ][ Đang hoạt động ][ Đã khoá ]   [🔍 Tên/SĐT/Email ]│
├──────────────────────────────────────────────────────────────┤
│ Người dùng       │ Liên hệ              │ Vai trò   │ Trạng thái │ Đăng nhập cuối │ ⋯ │
│ ─────────────────┼──────────────────────┼───────────┼────────────┼────────────────┼───┤
│ (A) Nguyễn Văn A │ 0901... · a@x.vn     │ landlord  │ ● Hoạt động│ 2 giờ trước    │ → │
│     #1024        │                      │ self      │            │                │   │
│ (B) Trần Thị B   │ 0902... · b@x.vn     │ admin     │ ● Đã khoá  │ 10 ngày trước  │ → │
├──────────────────────────────────────────────────────────────┤
│ Hiển thị 1–20 / 12.480               [‹ 1 2 3 … 624 ›]       │
└──────────────────────────────────────────────────────────────┘
```

- Cột: Người dùng (`Avatar` + `fullName` + `#id`, `font-mono`), Liên hệ (phone, email + icon xác minh nếu có), Vai trò (chip `roleDisplayName` + scope), Trạng thái (`StatusBadge` domain `user`), Đăng nhập cuối, nút mở chi tiết.
- Tabs trạng thái map `status`: `all` (bỏ), `active`, `locked`. Đổi tab reset `page=1`.
- Search debounce 300ms, reset `page=1`; giữ param trên URL (`?q=&status=&page=`).
- Row click → `/users/:userId`. Nút `⋯` có "Xem chi tiết", "Khoá/Mở" (nếu có quyền).
- Mobile: `DataTable` render card (tên, liên hệ, vai trò, trạng thái).

## 4. Chi tiết `/users/:userId`

```
┌──────────────────────────────────────────────────────────────┐
│ ← Người dùng / Nguyễn Văn A                   [Khoá tài khoản]│
│ #1024 · ● Hoạt động · Đăng ký 12/03/2026                     │
├───────────────────────────────┬──────────────────────────────┤
│ Thông tin tài khoản           │ Vai trò đang hoạt động      │
│ Điện thoại   0901 234 567 ✓   │ ┌──────────────────────────┐ │
│ Email        a@x.vn ✓         │ │ Chủ trọ · landlord       │ │
│ Xác minh SĐT 10/03/2026       │ │ self · cấp 10/03/2026    │ │
│ Xác minh email 10/03/2026     │ │ hết hạn: —     [Thu hồi] │ │
│ Đăng nhập cuối 2 giờ trước    │ └──────────────────────────┘ │
│ Tạo lúc      12/03/2026       │ [+ Gán vai trò]             │
│ Cập nhật     15/03/2026       │                              │
├───────────────────────────────┴──────────────────────────────┤
│ Phiên đăng nhập (3)                                          │
│ Thiết bị            │ IP          │ Dùng cuối   │ Hết hạn    │
│ Chrome · Windows    │ 113.x.x.x   │ 10:12       │ 20/12      │
│ Safari · iPhone     │ 27.x.x.x    │ 09:40       │ 18/12      │
│ Ghi chú: chỉ xem — chưa có endpoint admin thu hồi phiên khác.│
└──────────────────────────────────────────────────────────────┘
```

- `PageHeader` back về `/users`; tiêu đề tên user + `#id`.
- Nút trạng thái:
  - User `active`: nút "Khoá tài khoản" (destructive outline) → `ConfirmDialog` cảnh báo "Phiên của người dùng sẽ bị thu hồi".
  - User `locked`: nút "Mở khoá tài khoản" → `ConfirmDialog`.
  - Tự khoá chính mình: disable + tooltip (backend `CANNOT_MODIFY_SELF`).
- Vai trò: list assignment (`roleDisplayName`, `roleName`, `scopeType`, `grantedAt`, `expiresAt`, `grantedBy`). Nút "Thu hồi" chỉ hiện khi có `role:assign`; xác nhận trước khi gọi.
- "Gán vai trò" mở `Modal`: select vai trò (từ `/admin/roles`, nhóm theo scope), date-time `expiresAt` (tuỳ chọn, `nullable`). Validate: `roleId` bắt buộc; `expiresAt` nếu có phải > hiện tại.
- Sessions: bảng chỉ đọc. Ghi chú rõ "Chưa hỗ trợ thu hồi phiên từ admin (future)" — không tạo nút giả.
- Sau mutation: invalidate `adminKeys.user(id)`, `adminKeys.users(...)`; toast kết quả.

## 5. Validation & lỗi nghiệp vụ

| Trường hợp | Xử lý UI |
|---|---|
| `status` không hợp lệ | Chỉ gửi `active`/`locked` |
| `CANNOT_MODIFY_SELF` | Chặn trước ở UI + toast nếu backend trả |
| `LAST_ADMIN_PROTECTED` | Toast "Không thể khoá quản trị viên cuối cùng" |
| `ROLE_ALREADY_ASSIGNED` (409) | Toast + refetch detail |
| `STATE_CONFLICT` (409) | Toast "Dữ liệu đã thay đổi" + refetch |
| `expiresAt` quá khứ | Lỗi field trước khi gửi |
| Không có `role:view` | Ẩn nút "Gán vai trò" (không thể tải danh sách vai trò) |

## 6. Trạng thái

- Danh sách: skeleton 8 dòng; empty "Không tìm thấy người dùng" + nút xoá filter; error retry.
- Chi tiết: skeleton 2 card; 404 `NotFoundState`; 403 `ForbiddenState`.
- Mutation: spinner trên nút, disable khi pending; dialog đóng sau khi thành công.

## 7. Checklist implement

- [ ] `UsersPage` + filter URL sync + pagination.
- [ ] `UserDetailPage` + `KeyValueList` + assignment list + sessions table.
- [ ] `ConfirmDialog` khoá/mở; `Modal` gán vai trò.
- [ ] Quyền: ẩn/disable theo `accounts:manage_others`, `role:assign`, `role:view`.
- [ ] Invalidate đúng query keys.
- [ ] Mobile card + dark mode.
- [ ] Typecheck/lint.

## 8. Acceptance criteria

- Lọc theo trạng thái và tìm kiếm trả đúng dữ liệu backend.
- Khoá user thu hồi phiên (kiểm tra ở backend) và UI cập nhật trạng thái ngay.
- Không thể tự khoá mình; thông báo rõ khi là admin cuối cùng.
- Gán vai trò có `expiresAt` hoạt động, thu hồi biến mất khỏi danh sách active.
- Không có nút thu hồi phiên giả.
