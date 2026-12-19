# PLAN-09 — Báo cáo vi phạm

> Giai đoạn: 09
> Phụ thuộc: PLAN-00
> Quyền: `report:moderate`
> Route: `/reports`, `/reports/:reportId`

## 1. Mục tiêu

Tiếp nhận và xử lý báo cáo vi phạm: nhận xử lý → giải quyết / bỏ qua.

## 2. Endpoint

| Method | Path | Dữ liệu |
|---|---|---|
| GET | `/admin/reports` | `page, limit≤100, status, targetType, reason, search≤100` |
| GET | `/admin/reports/:reportId` | `{ report }` |
| PATCH | `/admin/reports/:reportId/status` | body `{ status: 'reviewing' \| 'resolved' \| 'dismissed' }` |

- `status` ∈ `open` \| `reviewing` \| `resolved` \| `dismissed`.
- `targetType` ∈ `house` \| `room` \| `review` \| `user` \| `listing`.
- `reason` ∈ `fraud` \| `wrong_info` \| `inappropriate` \| `spam` \| `other`.
- `search` chỉ khớp `description` (backend).
- `report`: `id, reporterId, targetType, targetId, reason, description, status, handledBy, handledAt, createdAt, reporter: {id, fullName, phone, email}|null, handler: {...}|null`.
- Chuyển trạng thái hợp lệ: `open → reviewing`; `reviewing → resolved | dismissed`. Khác → `STATE_CONFLICT`. Không có lưu ghi chú xử lý (API chỉ nhận `status`).

## 3. Danh sách `/reports`

```
┌──────────────────────────────────────────────────────────────┐
│ Báo cáo vi phạm                                              │
│ Xử lý báo cáo từ người dùng về nhà, tin đăng, đánh giá...     │
├──────────────────────────────────────────────────────────────┤
│ [Tất cả][Mới 7][Đang xử lý][Đã giải quyết][Đã bỏ qua]         │
│ [🔍 Mô tả] [Đối tượng ▾] [Lý do ▾]                            │
├──────────────────────────────────────────────────────────────┤
│ ID   │ Người báo cáo     │ Đối tượng       │ Lý do    │ Mô tả              │ Trạng thái │ Tạo lúc │ ⋯ │
│ ─────┼───────────────────┼─────────────────┼──────────┼────────────────────┼────────────┼─────────┼───┤
│ #301 │ Nguyễn Văn A      │ Nhà #88         │ fraud    │ "Nhà không đúng..."│ ● open     │ 12/03   │ → │
├──────────────────────────────────────────────────────────────┤
│ Hiển thị 1–20 / 42                       [‹ 1 2 3 ›]          │
└──────────────────────────────────────────────────────────────┘
```

- Tabs trạng thái (mặc định `open`); `Select` targetType/reason; search debounce 300ms; URL sync.
- Cột: ID (`font-mono`), Người báo cáo (tên + `#id`; fallback `reporterId`), Đối tượng (`targetType` badge + `#targetId`), Lý do (badge label tiếng Việt), Mô tả (line-clamp 2), Trạng thái (`StatusBadge` domain `report`), Tạo lúc (`createdAt`), Handler (`handledAt`).
- Nhãn tiếng Việt: `fraud` "Gian lận", `wrong_info` "Thông tin sai", `inappropriate` "Nội dung không phù hợp", `spam` "Spam", `other` "Khác"; target `house` "Nhà", `room` "Phòng", `review` "Đánh giá", `user` "Người dùng", `listing` "Tin đăng".
- Row click → `/reports/:reportId`.

## 4. Chi tiết `/reports/:reportId`

```
┌──────────────────────────────────────────────────────────────┐
│ ← Báo cáo / #301             [Đã giải quyết] [Bỏ qua]        │
│ ● Đang xử lý · gửi 12/03/2026 10:20                           │
├───────────────────────────────┬──────────────────────────────┤
│ Nội dung báo cáo              │ Người xử lý                  │
│ Người báo cáo  Nguyễn Văn A ↗ │ Admin                        │
│                #1024 · 0901.. │ Bắt đầu xử lý 12/03 10:40    │
│ Loại đối tượng Nhà            │ Giải quyết lúc —             │
│ Đối tượng      #88 ↗          │                              │
│ Lý do          ● Gian lận    │                              │
│ Mô tả          "Nhà không     │                              │
│                đúng thông..." │                              │
├───────────────────────────────┴──────────────────────────────┤
│ Hành động xử lý                                              │
│ open → [Nhận xử lý]                                          │
│ reviewing → [Giải quyết] [Bỏ qua]                            │
│ resolved/dismissed → (đã đóng)                               │
└──────────────────────────────────────────────────────────────┘
```

- `open`: nút primary **Nhận xử lý** → `PATCH { status: 'reviewing' }` (confirm).
- `reviewing`: **Đã giải quyết** (`resolved`, primary) và **Bỏ qua** (`dismissed`, neutral/destructive nhẹ) — mỗi nút confirm riêng.
- `resolved` / `dismissed`: ẩn action, hiển thị chip "Đã đóng".
- Link đối tượng (chỉ khi có quyền tương ứng, dùng `getHouseIdOf` không cần vì đi thẳng ID):
  - `house` → `/houses/:targetId` (`house:review`).
  - `listing` → `/listings/:targetId` (`listing:moderate`).
  - `user` → `/users/:targetId` (`accounts:view`).
  - `review` → `/reviews` (ghi chú `#targetId`, không tự lọc vì API không có filter id).
  - `room` → không có trang admin phòng; chỉ hiện `#targetId`.
- Link người báo cáo → `/users/:reporterId` (`accounts:view`).
- Không có ghi chú xử lý; không thêm textarea giả.

## 5. Lỗi & trạng thái

- `STATE_CONFLICT` → toast "Báo cáo đã được xử lý bởi người khác" + refetch detail/list.
- `REPORT_NOT_FOUND` → `NotFoundState`.
- Skeleton list 8 dòng; detail skeleton 2 card.
- Mutation disable nút + spinner; invalidate `adminKeys.reports`, `adminKeys.report(id)`, `adminKeys.dashboard`; toast từ backend.

## 6. Checklist implement

- [ ] `AdminReportsPage` + tabs/targetType/reason/search/pagination.
- [ ] `AdminReportDetailPage` + action theo trạng thái + confirm.
- [ ] Link đối tượng/người báo cáo có permission gate.
- [ ] Invalidate query keys.
- [ ] Typecheck/lint.

## 7. Acceptance criteria

- Chỉ hiện đúng action theo trạng thái hiện tại.
- Chuyển trạng thái sai được backend chặn → UI báo và refetch.
- Bộ lọc đúng 4 tham số backend hỗ trợ (không có filter theo người báo cáo).
- Không bịa ghi chú xử lý.
