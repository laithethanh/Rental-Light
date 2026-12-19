# PLAN-01 — Tổng quan (Dashboard)

> Giai đoạn: 01
> Phụ thuộc: PLAN-00
> Quyền: `system:report_view`
> Route: `/`

## 1. Mục tiêu

Trang đầu tiên sau đăng nhập: cho admin thấy sức khỏe nền tảng trong 5 giây và biết việc gì cần xử lý ngay.

- KPI tổng quan theo người dùng, chủ trọ, nhà, tin đăng, hợp đồng, hoá đơn, báo cáo, đánh giá, phí quản lý.
- Bộ lọc kỳ (7/30/90 ngày hoặc tuỳ chọn) cho các số liệu phát sinh.
- "Hàng đợi cần xử lý" deep-link tới danh sách đã lọc sẵn.
- Hoạt động gần đây (chỉ khi có quyền `system:log_view`).

## 2. Endpoint

| Method | Path | Dữ liệu |
|---|---|---|
| GET | `/admin/system-report?from&to` | `SystemReport` (overview + period) |
| GET | `/admin/activity-logs?page=1&limit=6` | 6 log mới nhất (optional, cần `system:log_view`) |

`from`/`to` là ISO date; backend validate `from <= to`.

## 3. Bố cục

```
┌──────────────────────────────────────────────────────────────┐
│ Tổng quan                                  [7 ngày][30][90] │
│ Sức khỏe nền tảng · cập nhật 10:24 19/12/2026   [Tuỳ chọn]   │
├──────────────────────────────────────────────────────────────┤
│ ┌────────────┐ ┌────────────┐ ┌────────────┐                │
│ │ Người dùng │ │ Chủ trọ    │ │ Nhà        │                │
│ │ 12.480     │ │ 3 chờ KYC  │ │ 18 chờ     │                │
│ │ 11.920 active│ │ 820 approved│ │ 640 đăng   │              │
│ └────────────┘ └────────────┘ └────────────┘                │
│ ┌────────────┐ ┌────────────┐ ┌────────────┐                │
│ │ Tin đăng   │ │ Hợp đồng   │ │ Hoá đơn    │                │
│ │ 42 chờ     │ │ 1.032 active│ │ 96 tồn     │                │
│ │ 1.204 đăng │ │            │ │ 3 quá hạn  │                │
│ └────────────┘ └────────────┘ └────────────┘                │
│ ┌────────────┐ ┌────────────┐ ┌────────────┐                │
│ │ Báo cáo    │ │ Đánh giá   │ │ Phí quản lý│                │
│ │ 7 chờ      │ │ 1.842 hiển thị│ │ 12 tồn   │                │
│ │            │ │            │ │ 24.000.000 │                │
│ └────────────┘ └────────────┘ └────────────┘                │
├──────────────────────────────────────────────────────────────┤
│ Hàng đợi cần xử lý                                           │
│ ┌──────────────────────────────┐ ┌──────────────────────────┐ │
│ │ Nhà chờ duyệt          18 →  │ │ Tin đăng chờ duyệt   42 →│ │
│ ├──────────────────────────────┤ ├──────────────────────────┤ │
│ │ Hồ sơ chủ trọ chờ      3 →   │ │ Báo cáo chờ xử lý    7 → │ │
│ └──────────────────────────────┘ └──────────────────────────┘ │
├──────────────────────────────────────────────────────────────┤
│ Phát sinh trong kỳ (30 ngày)                                 │
│ Thanh toán 128 giao dịch · 1.240.000.000                      │
│ Phí quản lý 36 giao dịch · 72.000.000                        │
│ Người dùng mới 214                                           │
├──────────────────────────────────────────────────────────────┤
│ Hoạt động gần đây                              [Xem tất cả]  │
│ • 10:21 Duyệt nhà "Nhà trọ Minh Anh" — admin                 │
│ • 10:18 Từ chối tin đăng #482 — admin                        │
│ • 10:02 Khoá tài khoản #991 — admin                          │
└──────────────────────────────────────────────────────────────┘
```

## 4. Thành phần

- `PageHeader` + `PeriodFilter` (SegmentedControl: 7/30/90 ngày + popover ngày tuỳ chọn).
- `StatCard` grid `sm:grid-cols-2 xl:grid-cols-3` (9 card, chia đều 3×3).
- `QueueCard`: tiêu đề, số đếm, mô tả ngắn, link.
- `CompositionBar`: thanh tỉ lệ CSS cho các cặp số (active/locked, published/pending, outstanding/overdue).
- `ActivityList`: 6 dòng, icon theo `actionType`, thời gian tương đối, link tới entity nếu có.
- Không dùng chart library; chỉ CSS bar + số.

## 5. Mapping dữ liệu

| KPI | Nguồn |
|---|---|
| Người dùng | `overview.users.total`, `active`, `locked` |
| Chủ trọ | `overview.landlords.pendingApplications`, `approved`, `suspended` |
| Nhà | `overview.houses.total`, `published`, `pendingReview` |
| Tin đăng | `overview.listings.published`, `pendingReview` |
| Hợp đồng | `overview.contracts.active` |
| Hoá đơn | `overview.bills.outstanding`, `overdue`, `outstandingAmount` |
| Báo cáo | `overview.reports.pending` |
| Đánh giá | `overview.reviews.visible` |
| Phí quản lý | `overview.subscriptionInvoices.outstanding`, `outstandingAmount` |
| Kỳ | `period.paymentCount/Amount`, `subscriptionPaymentCount/Amount`, `newUsers` |

Tiền dùng `MoneyText` (chuỗi từ API, không parse float).

## 6. Hàng đợi deep-link

| Card | Link |
|---|---|
| Nhà chờ duyệt | `/houses?status=pending_review` |
| Tin đăng chờ duyệt | `/listings?status=pending_review` |
| Hồ sơ chủ trọ chờ | `/landlord-applications?kycStatus=pending` |
| Báo cáo chờ xử lý | `/reports?status=open` |

Số đếm lấy từ `overview`; nếu 0 thì card vẫn hiển thị nhưng mờ + không nhấp nháy.

## 7. Trạng thái

- **Loading**: skeleton 9 stat card + 4 queue card + 3 dòng activity.
- **Empty**: hiếm; nếu mọi số = 0 hiển thị `EmptyState` "Chưa có dữ liệu vận hành" kèm nút "Tải lại".
- **Error**: `ErrorState` + retry; nếu chỉ activity lỗi thì ẩn section đó, không chặn phần còn lại.
- **403**: `ForbiddenState` (thiếu `system:report_view`).

## 8. Hành động

- Chọn kỳ → refetch `system-report` với `from/to`.
- "Tuỳ chọn" mở popover 2 date input; validate `from <= to` trước khi gọi.
- "Xem tất cả" activity → `/activity-logs`.
- Click activity → điều hướng tới entity tương ứng nếu `entityType` map được (`house` → `/houses/:id`, `listing` → `/listings/:id`, `user` → `/users/:id`, `report` → `/reports/:id`); không map được thì chỉ hiển thị.

## 9. Checklist implement

- [ ] `DashboardPage` + `PeriodFilter`.
- [ ] Query `system-report` theo `from/to`, `keepPreviousData` khi đổi kỳ.
- [ ] `StatCard` + `CompositionBar` + `QueueCard`.
- [ ] Activity query có điều kiện `usePermissions().has("system:log_view")`.
- [ ] Skeleton/empty/error.
- [ ] Deep-link đúng query param.
- [ ] Typecheck/lint.

## 10. Acceptance criteria

- 9 KPI hiển thị đúng field, tiền đúng định dạng.
- Đổi kỳ cập nhật số liệu phát sinh, không reload trang.
- Queue card dẫn đúng danh sách đã lọc.
- Không có chart giả; không gọi endpoint ngoài danh sách trên.
- Mobile: card xếp 1–2 cột, không tràn ngang.
