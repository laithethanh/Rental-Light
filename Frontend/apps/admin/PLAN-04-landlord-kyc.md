# PLAN-04 — Hồ sơ chủ trọ (KYC)

> Giai đoạn: 04
> Phụ thuộc: PLAN-00
> Quyền: `accounts:kyc_approve` (xem, duyệt, phục hồi), `accounts:kyc_reject` (từ chối, đình chỉ), `system:settings` (hoa hồng)
> Route: `/landlord-applications`, `/landlord-applications/:userId`

## 1. Mục tiêu

Kiểm duyệt hồ sơ chủ trọ: xem thông tin định danh + ảnh CCCD, duyệt/từ chối, đình chỉ/phục hồi, chỉnh hoa hồng.

## 2. Endpoint

| Method | Path | Quyền |
|---|---|---|
| GET | `/admin/landlord-applications?page&limit&kycStatus&search` | `accounts:kyc_approve` |
| GET | `/admin/landlord-applications/:userId` | `accounts:kyc_approve` |
| POST | `/admin/landlord-applications/:userId/approve` | `accounts:kyc_approve` |
| POST | `/admin/landlord-applications/:userId/reject` `{ reason }` | `accounts:kyc_reject` |
| POST | `/admin/landlords/:userId/suspend` `{ reason }` | `accounts:kyc_reject` |
| POST | `/admin/landlords/:userId/reinstate` | `accounts:kyc_approve` |
| PATCH | `/admin/landlords/:userId/commission` `{ commissionPercent }` | `system:settings` |

`kycStatus`: `pending` \| `approved` \| `rejected` \| `suspended`. `reason` 1–500 ký tự. `commissionPercent`: chuỗi số 0–100 (backend chuẩn hoá `toFixed(2)`), hoặc `null`.

## 3. Danh sách `/landlord-applications`

```
┌──────────────────────────────────────────────────────────────┐
│ Hồ sơ chủ trọ                                                │
│ Duyệt hồ sơ định danh trước khi chủ trọ đăng nhà.             │
├──────────────────────────────────────────────────────────────┤
│ [Tất cả][Chờ duyệt 3][Đã duyệt][Bị từ chối][Tạm ngưng]        │
│ [🔍 Tên/SĐT/Email ]                                          │
├──────────────────────────────────────────────────────────────┤
│ Người dùng        │ Liên hệ        │ KYC        │ Gửi lúc   │ Xử lý lúc │ ⋯ │
│ ──────────────────┼────────────────┼────────────┼───────────┼───────────┼───┤
│ (A) Nguyễn Văn A  │ 0901 · a@x.vn  │ ● Chờ duyệt│ 12/03     │ —         │ → │
│ (B) Trần Thị B    │ 0902 · b@x.vn  │ ● Đã duyệt │ 10/03     │ 11/03     │ → │
│ (C) Lê Văn C      │ 0903 · c@x.vn  │ ● Từ chối  │ 08/03     │ 09/03     │ → │
├──────────────────────────────────────────────────────────────┤
│ Hiển thị 1–20 / 86                     [‹ 1 2 3 … 5 ›]       │
└──────────────────────────────────────────────────────────────┘
```

- Tabs theo `kycStatus`, mặc định `pending` (ưu tiên việc cần làm).
- Search theo `fullName`/`phone`/`email`.
- Cột: Người dùng (`Avatar` + tên + `#userId`), Liên hệ + xác minh, KYC (`StatusBadge` domain `landlord_kyc`), Gửi lúc (`submittedAt`), Xử lý lúc (`reviewedAt`), lý do từ chối (tooltip nếu dài).
- Row click → detail.
- URL sync: `?kycStatus=&q=&page=`.

## 4. Chi tiết `/landlord-applications/:userId`

```
┌──────────────────────────────────────────────────────────────┐
│ ← Hồ sơ chủ trọ / Nguyễn Văn A        [Từ chối] [Duyệt hồ sơ]│
│ #1024 · ● Chờ duyệt · gửi 12/03/2026                         │
├───────────────────────────────┬──────────────────────────────┤
│ Thông tin định danh           │ Ảnh CCCD                     │
│ Họ tên        Nguyễn Văn A    │ ┌──────────┐ ┌──────────┐    │
│ CCCD          **** **** 123   │ │  Mặt trước│ │  Mặt sau │    │
│ Ngày sinh     01/01/1990      │ │  [ảnh]    │ │  [ảnh]   │    │
│ Giới tính     Nam             │ └──────────┘ └──────────┘    │
│ Quê quán      ...             │ (bấm để phóng to)            │
│ Địa chỉ       ...             │                              │
│ Ngày cấp      01/01/2020      │ Hồ sơ định danh: Đầy đủ      │
│ Nơi cấp       ...             │                              │
├───────────────────────────────┴──────────────────────────────┤
│ Trạng thái & hoa hồng                                        │
│ Trạng thái KYC   ● Chờ duyệt                                 │
│ Người xử lý      —                                           │
│ Xử lý lúc        —                                           │
│ Lý do từ chối    —                                           │
│ Hoa hồng         [ 5.00 % ]  [Cập nhật]                      │
├──────────────────────────────────────────────────────────────┤
│ Dòng thời gian                                               │
│ • 12/03 09:12  Gửi hồ sơ                                     │
│ • 12/03 09:12  Định danh đã đầy đủ                           │
└──────────────────────────────────────────────────────────────┘
```

- Header actions theo trạng thái + quyền:
  - `pending`: "Duyệt hồ sơ" (`accounts:kyc_approve`), "Từ chối" (`accounts:kyc_reject`).
  - `approved`: "Đình chỉ" (`accounts:kyc_reject`), sửa hoa hồng (`system:settings`).
  - `suspended`: "Phục hồi" (`accounts:kyc_approve`), sửa hoa hồng.
  - `rejected`: không có action backend; hiển thị lý do + ghi chú "Chủ trọ cần nộp lại hồ sơ".
- Ảnh CCCD: `identity.media.front/back` có `url` (signed) + `expiresAt`. Nếu `url = null` → placeholder "Không tải được ảnh" + nút "Tải lại hồ sơ". Lightbox dùng `Modal` lớn, `Esc` đóng.
- `KeyValueList` cho định danh; che bớt số CCCD (backend đã mask, không tự hiển thị full).
- Hoa hồng: input số `0–100`, step `0.01`, suffix `%`; hiển thị `commissionPercent ?? "Chưa đặt"`. Nút "Cập nhật" chỉ khi có `system:settings`; gửi chuỗi (không dùng float cộng trừ).
- Timeline: dựng từ `createdAt`, `reviewedAt`, `rejectReason`, trạng thái hiện tại. Không bịa event không có dữ liệu.

## 5. Modal hành động

- **Từ chối**: `Textarea` lý do (bắt buộc, 1–500), đếm ký tự; nút "Từ chối hồ sơ" destructive.
- **Đình chỉ**: `Textarea` lý do (bắt buộc, 1–500); cảnh báo "Toàn bộ nhà đang published sẽ bị ẩn và phiên đăng nhập bị thu hồi".
- **Duyệt**: `ConfirmDialog` xác nhận; cảnh báo nếu định danh chưa đầy đủ (backend sẽ trả `IDENTITY_INCOMPLETE`).
- **Phục hồi**: `ConfirmDialog`; ghi chú "Nhà đã ẩn sẽ không tự đăng lại".
- **Hoa hồng**: inline form, validate 0–100, hiển thị `%`.

## 6. Lỗi nghiệp vụ

| Mã | UI |
|---|---|
| `IDENTITY_INCOMPLETE` | Toast + chỉ ra mục còn thiếu (dựa `identity.isComplete`, `media`) |
| `LANDLORD_KYC_INVALID_STATE` | Toast "Trạng thái đã thay đổi" + refetch |
| `REASON_REQUIRED` | Lỗi field lý do |
| `COMMISSION_OUT_OF_RANGE` | Lỗi field hoa hồng |
| `USER_NOT_FOUND` / `LANDLORD_APPLICATION_NOT_FOUND` | `NotFoundState` |
| 403 | Ẩn action tương ứng + `ForbiddenState` nếu thiếu quyền đọc |

## 7. Trạng thái

- List: skeleton 8 dòng; empty theo tab ("Không có hồ sơ chờ duyệt") + nút "Xem tất cả".
- Detail: skeleton 3 section; ảnh có skeleton riêng.
- Mutation: disable nút + spinner; đóng modal khi thành công; invalidate list + detail + dashboard.

## 8. Checklist implement

- [ ] `LandlordApplicationsPage` + tabs + search + pagination.
- [ ] `LandlordApplicationDetailPage` + `KeyValueList` + media lightbox + timeline.
- [ ] Modal reject/suspend, confirm approve/reinstate.
- [ ] Form hoa hồng inline.
- [ ] Permission gate từng action.
- [ ] Invalidate query keys.
- [ ] Typecheck/lint.

## 9. Acceptance criteria

- Duyệt chỉ thành công khi định danh đầy đủ; lỗi hiển thị rõ.
- Từ chối/đình chỉ bắt buộc lý do 1–500 và cập nhật UI ngay.
- Ảnh CCCD tải qua signed URL; hết hạn có cách tải lại.
- Hoa hồng lưu đúng 2 chữ số thập phân, không dùng float.
- Không có action sai trạng thái.
