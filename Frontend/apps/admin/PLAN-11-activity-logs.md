# PLAN-11 — Nhật ký hoạt động

> Giai đoạn: 11
> Phụ thuộc: PLAN-00
> Quyền: `system:log_view`
> Route: `/activity-logs`

## 1. Mục tiêu

Tra cứu nhật ký hoạt động của quản trị viên/hệ thống: ai làm gì, khi nào, trên thực thể nào, dữ liệu trước/sau.

## 2. Endpoint

| Method | Path | Query |
|---|---|---|
| GET | `/admin/activity-logs` | `page, limit≤100, userId, actionType≤50, entityType≤50, entityId, search≤100, from, to` |

- `search` khớp `description`. `from`/`to` là ngày giờ ISO; `from > to` bị từ chối 422.
- `log`: `id, userId|null, actionType, entityType|null, entityId|null, description|null, oldData, newData, ipAddress|null, userAgent|null, createdAt, user: {id, fullName, phone, email}|null`.
- Không có mutation, không có endpoint chi tiết riêng.

## 3. Bố cục

```
┌──────────────────────────────────────────────────────────────┐
│ Nhật ký hoạt động                                            │
│ Toàn bộ thao tác quản trị và hệ thống.                        │
├──────────────────────────────────────────────────────────────┤
│ [Hôm nay][7 ngày][30 ngày][Tùy chọn ⌄]   [↻ Làm mới]          │
│ [🔍 Mô tả] [Người dùng ID] [Hành động] [Thực thể] [ID]        │
├──────────────────────────────────────────────────────────────┤
│ Thời gian        │ Người thực hiện │ Hành động          │ Thực thể   │ Mô tả            │ IP        │ ⋯ │
│ ─────────────────┼─────────────────┼────────────────────┼────────────┼──────────────────┼───────────┼───┤
│ 12/03 10:20:31   │ Nguyễn Văn A    │ [listing.approve]  │ listing#501│ Duyệt tin đăng...│ 203.0...  │ ▾ │
│                  │ #1              │                    │            │                  │           │   │
│ ├─ Mô tả đầy đủ                                                                              │
│    oldData { ... }                          newData { ... }                                 │
│    User-Agent: Mozilla/5.0 ...               [Sao chép JSON]                                │
└──────────────────────────────────────────────────────────────┘
```

- **Bộ lọc thời gian**: segmented presets Hôm nay / 7 ngày / 30 ngày / Tùy chọn; Tùy chọn mở 2 input `datetime-local` (from, to). Preset tính theo giờ Việt Nam, gửi ISO UTC; validate `from <= to` trước khi gọi (lỗi inline).
- **Bộ lọc khác**: `search` (debounce 300ms), `userId` (input số), `actionType`, `entityType` (input text, kèm `<datalist>` gợi ý các giá trị thường gặp — không chặn giá trị khác), `entityId` (input số). Nút "Xoá bộ lọc".
- Nút "Làm mới" refetch; URL sync toàn bộ filter + `page`.
- Cột: Thời gian (`createdAt`, format `dd/MM/yyyy HH:mm:ss`, `tabular-nums`), Người thực hiện (tên + `#userId`; `userId=null` → "Hệ thống"; link `/users/:userId` nếu `accounts:view`), Hành động (`actionType` mono chip), Thực thể (`entityType` + `#entityId` hoặc "—"), Mô tả (line-clamp 1), IP (`ipAddress` mono).
- Expand row: mô tả đầy đủ; 2 khối JSON `oldData` / `newData` (side-by-side từ `lg`, xếp dọc mobile) trong `<pre>` scroll, nút "Sao chép"; `userAgent` (wrap); `id` log.
- JSON viewer: `JSON.stringify(value, null, 2)`; nếu null hiển thị "Không có dữ liệu". **Che dữ liệu nhạy cảm** phòng thủ: thay giá trị của key khớp `/password|token|secret|otp|codeHash|cccd|identityNumber|bankAccountNumber/i` bằng `"••••"` trước khi render/sao chép.
- Link thực thể khi xác định được và có quyền: `listing` → `/listings/:entityId` (`listing:moderate`), `house` → `/houses/:entityId` (`house:review`), `report` → `/reports/:entityId` (`report:moderate`), `user` → `/users/:entityId` (`accounts:view`). Loại khác chỉ hiển thị.

## 4. Trạng thái

- Skeleton 10 dòng; empty "Không có nhật ký phù hợp" + nút xoá bộ lọc; error retry.
- 422 do khoảng thời gian sai → highlight field `from`.
- 403 → `ForbiddenState`.
- Không có ô tìm kiếm quá dài (>100) — chặn bằng `maxLength`.

## 5. Checklist implement

- [ ] `AdminActivityLogsPage` + filter thời gian preset/custom + các filter còn lại.
- [ ] Expand JSON viewer + redaction + copy.
- [ ] URL sync + debounce search + reset page.
- [ ] Link thực thể/người dùng theo permission.
- [ ] Typecheck/lint.

## 6. Acceptance criteria

- Mọi filter truyền đúng tên tham số backend; `from > to` không gửi request.
- JSON `oldData`/`newData` xem được, sao chép được, không lộ key nhạy cảm.
- `userId=null` hiển thị "Hệ thống"; ngày giờ hiển thị `tabular-nums`.
- Không có nút sửa/xoá log.
