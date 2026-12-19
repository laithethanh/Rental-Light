# PLAN-12 — Cấu hình hệ thống

> Giai đoạn: 12
> Phụ thuộc: PLAN-00
> Quyền: `system:settings`
> Route: `/settings`

## 1. Mục tiêu

Chỉnh các tham số toàn hệ thống: VAT hoá đơn tin đăng, phí quản lý mỗi phòng/tháng, số ngày cảnh báo trước và số ngày ân hạn.

## 2. Endpoint

| Method | Path | Body |
|---|---|---|
| GET | `/admin/settings` | — |
| PATCH | `/admin/settings` | `{ vatPercent?, subscriptionPricePerRoom?, subscriptionGraceDays?, subscriptionWarnDaysBefore? }` (ít nhất 1 trường) |

- Backend nhận **number**:
  - `vatPercent`: 0–100 (bước 0.01).
  - `subscriptionPricePerRoom`: 0–1.000.000.000.000 (VND, số nguyên).
  - `subscriptionGraceDays`: int 0–30.
  - `subscriptionWarnDaysBefore`: int 0–30.
- GET trả `settings` dạng chuỗi tiền: `{ vatPercent, subscriptionPricePerRoom, subscriptionGraceDays, subscriptionWarnDaysBefore, updatedAt }`.
- PATCH trả `{ settings, synced }`: `synced = number` nếu có thay đổi nhóm phí quản lý và đồng bộ thành công, `null` nếu không đổi nhóm đó hoặc đồng bộ lỗi.
- API client `settingsApi.get()` / `settingsApi.update(input)` đã có đúng.

## 3. Bố cục

```
┌──────────────────────────────────────────────────────────────┐
│ Cấu hình hệ thống                                            │
│ Áp dụng toàn sàn. Cập nhật lần cuối 12/03/2026 10:20.         │
├──────────────────────────────────────────────────────────────┤
│ ┌─ Thuế giá trị gia tăng ──────────────────────────────────┐ │
│ │ VAT trên đơn tin đăng & hoá đơn phí quản lý              │ │
│ │ [ 10.00 ] %                                              │ │
│ │ Áp dụng khi tạo đơn mới; đơn đã chốt giữ VAT cũ.          │ │
│ └──────────────────────────────────────────────────────────┘ │
│ ┌─ Phí quản lý ────────────────────────────────────────────┐ │
│ │ Phí mỗi phòng / tháng  [ 100.000 ] đ                    │ │
│ │ Cảnh báo trước hạn     [ 3 ] ngày                        │ │
│ │ Ân hạn sau hạn         [ 5 ] ngày                        │ │
│ │ ⚠ Thay đổi nhóm này sẽ đồng bộ lại kỳ phí các nhà.        │ │
│ └──────────────────────────────────────────────────────────┘ │
│ [Hoàn tác]                                   [Lưu cấu hình]  │
└──────────────────────────────────────────────────────────────┘
```

- `PageHeader` + thời điểm cập nhật (`updatedAt`).
- 2 card section: "Thuế giá trị gia tăng" và "Phí quản lý"; mỗi field có label, mô tả nghiệp vụ, suffix đơn vị (% / đ / ngày).
- Hiển thị chú thích tác động: VAT áp dụng cho đơn mới; warning/grace dùng cho vòng đời phí quản lý.
- Footer sticky trong card cuối: nút "Hoàn tác" (reset về giá trị server) và "Lưu cấu hình"; disable khi không có thay đổi hoặc form lỗi.
- Nếu `saved.synced !== null`: banner thành công "Đã lưu và đồng bộ ${synced} nhà."; nếu `synced === null` do chỉ đổi VAT: "Đã lưu cấu hình."

## 4. Form & validation

- RHF + zod resolver:
  - `vatPercent`: chuỗi số, tối đa 2 số thập phân, 0–100.
  - `subscriptionPricePerRoom`: chuỗi số nguyên, 0–1e12 (hiển thị phân tách nghìn, lưu số nguyên).
  - `subscriptionGraceDays`, `subscriptionWarnDaysBefore`: số nguyên 0–30.
- Tại submit chỉ gửi các trường **đã thay đổi** (PATCH refine yêu cầu ít nhất 1 trường; gửi thừa trường không đổi cũng không cần). Parse sang number đúng schema backend; không cộng/trừ tiền ở FE ngoài hiển thị.
- Nếu nhóm phí quản lý thay đổi: `ConfirmDialog` trước khi lưu, ghi rõ "Hệ thống sẽ đồng bộ lại kỳ phí cho tất cả nhà."; nếu chỉ đổi VAT thì lưu trực tiếp.
- So sánh dirty theo chuẩn hoá số (so sánh `Number(value)` với giá trị server đã parse) để tránh coi `10` khác `10.00`.

## 5. Lỗi & trạng thái

- Loading: skeleton 2 card; error: `ErrorState` retry; 403: `ForbiddenState`.
- 422 → gắn lỗi vào từng field; lỗi "Cần ít nhất một trường cần cập nhật." → banner.
- 409/other → toast `getErrorMessage`.
- Mutation pending: disable input + nút + spinner; thành công cập nhật cache `adminKeys.settings` bằng `result.settings` và invalidate `adminKeys.dashboard`.

## 6. Checklist implement

- [ ] `SettingsPage` mới (thay trang cũ) với 2 section, dirty tracking, reset, confirm khi đổi phí quản lý.
- [ ] Money inputs dùng chuỗi + parse đúng số nguyên/thập phân, không float cho tổng tiền.
- [ ] Hiển thị `updatedAt` và kết quả `synced`.
- [ ] Invalidate/ghi cache query.
- [ ] Typecheck/lint.

## 7. Acceptance criteria

- Không thể lưu khi không thay đổi (PATCH refine) hoặc khi field ngoài miền.
- Chỉ gửi trường thay đổi; giá trị kiểu number đúng backend.
- Đổi nhóm phí quản lý có xác nhận cảnh báo đồng bộ; kết quả `synced` hiển thị chính xác.
- "Hoàn tác" khôi phục đúng giá trị server.
