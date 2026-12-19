# PLAN-03 — Vai trò & Quyền

> Giai đoạn: 03
> Phụ thuộc: PLAN-00
> Quyền: `role:view`
> Route: `/roles`

## 1. Mục tiêu

Cho admin xem các vai trò hiện có và ma trận quyền từng vai trò đang nắm. Giai đoạn này **chỉ đọc** vì backend chưa có endpoint tạo/sửa vai trò.

## 2. Endpoint

| Method | Path | Dữ liệu |
|---|---|---|
| GET | `/admin/roles` | `{ roles: RoleWithPermissions[] }` |

`RoleWithPermissions`: `id`, `name`, `displayName`, `description`, `isSystem`, `scopeType` (`platform` \| `self`), `permissions[]` (`id`, `code`, `module`, `action`, `description`, `isActive`).

Lưu ý: backend có thể trả roles kèm permissions; validate shape thực tế khi implement, không tự thêm field.

## 3. Bố cục

```
┌──────────────────────────────────────────────────────────────┐
│ Vai trò & quyền                                              │
│ Các vai trò đang được cấu hình trên nền tảng.                │
├──────────────────┬───────────────────────────────────────────┤
│ Vai trò (3)      │ Chủ trọ · landlord                        │
│ ┌──────────────┐ │ self · 22 quyền · vai trò hệ thống         │
│ │ Admin     •  │ │ "Chủ trọ quản lý nhà..."                  │
│ │ platform · 50│ │                                           │
│ ├──────────────┤ │ [Tìm quyền...]   [Tất cả module ▾]        │
│ │ Chủ trọ   •  │ │ ┌───────────────────────────────────────┐ │
│ │ self · 22    │ │ │ Nhà & phòng                           │ │
│ │              │ │ │ house:view    Xem nhà        ✓ active │ │
│ │ Người thuê   │ │ │ house:update  Sửa nhà        ✓ active │ │
│ │ self · 28    │ │ ├───────────────────────────────────────┤ │
│ │              │ │ │ Hoá đơn                               │ │
│ │              │ │ │ bill:view     Xem hoá đơn    ✓ active │ │
│ │              │ │ └───────────────────────────────────────┘ │
│ └──────────────┘ │                                           │
└──────────────────┴───────────────────────────────────────────┘
```

- Cột trái: danh sách vai trò dạng card chọn được; badge scope (`platform` = indigo, `self` = gray); số quyền active; nhãn "Hệ thống" nếu `isSystem`.
- Cột phải: chi tiết vai trò đang chọn:
  - Header: `displayName`, `name` (`font-mono`), scope, tổng quyền, mô tả.
  - `SearchInput` lọc client theo `code`/`description`.
  - `SegmentedControl` hoặc `Select` theo `module`.
  - Nhóm theo `module`: mỗi permission dòng `code` (`font-mono`), `description`, chip active/inactive.
- Mobile: dưới `md` chuyển thành accordion từng vai trò (không cần cột trái).
- Chọn vai trò lưu trên URL `?role=<name>` để share link.

## 4. Trạng thái

- Loading: skeleton 3 card trái + 1 card phải.
- Empty: "Chưa có vai trò" (hiếm).
- Error: `ErrorState` retry.
- 403: `ForbiddenState`.
- Không có mutation → không có toast.

## 5. Lưu ý nghiệp vụ

- Mỗi tài khoản chỉ giữ **một role đang hoạt động** (theo `AGENTS.md`), nhưng API trả danh sách roles; không suy diễn/thêm rule ở FE.
- Không có nút "Thêm/Sửa/Xoá vai trò" — ghi chú "Quản lý vai trò thực hiện ở cấu hình hệ thống (future)" nếu cần, không tạo UI giả.
- Liên kết nhanh: từ đây có thể nhảy sang `/users` để gán vai trò (nếu có `role:assign`).

## 6. Checklist implement

- [ ] `RolesPage` + query `adminKeys.roles()`.
- [ ] Chọn vai trò + URL sync.
- [ ] Nhóm quyền theo `module`, lọc client.
- [ ] Responsive accordion.
- [ ] Typecheck/lint.

## 7. Acceptance criteria

- Hiển thị đúng toàn bộ role + permission từ backend.
- Lọc theo module/từ khoá đúng, không gọi API thêm.
- Vai trò `platform`/`self` hiển thị rõ; dark mode đạt.
- Không có nút giả.
