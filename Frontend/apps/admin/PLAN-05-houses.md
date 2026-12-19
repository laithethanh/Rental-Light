# PLAN-05 — Duyệt nhà (House Review)

> Giai đoạn: 05
> Phụ thuộc: PLAN-00
> Quyền: `house:review`
> Route: `/houses`, `/houses/:houseId`

## 1. Mục tiêu

Kiểm duyệt nhà do chủ trọ gửi: xem thông tin + ảnh, duyệt/từ chối, ẩn/bỏ ẩn khi cần thiết.

## 2. Endpoint

| Method | Path | Dữ liệu |
|---|---|---|
| GET | `/admin/houses?page&limit&search&listingStatus&provinceName` | danh sách `House` |
| GET | `/admin/houses/pending-review?page&limit&search&provinceName` | danh sách chờ duyệt |
| GET | `/admin/houses/:houseId` | `{ house, images, summary: { roomsCount, servicesCount } }` |
| POST | `/admin/houses/:houseId/approve` | duyệt |
| POST | `/admin/houses/:houseId/reject` `{ rejectReason }` | từ chối |
| POST | `/admin/houses/:houseId/hide` `{ reason? }` | ẩn |
| POST | `/admin/houses/:houseId/restore` | bỏ ẩn |

`listingStatus`: `draft` \| `pending_review` \| `published` \| `hidden` \| `rejected`.
`rejectReason` bắt buộc 1–500 khi từ chối. `reason` khi ẩn có thể null.

## 3. Danh sách `/houses`

```
┌──────────────────────────────────────────────────────────────┐
│ Duyệt nhà                                                    │
│ Nhà do chủ trọ gửi lên trước khi hiển thị công khai.          │
├──────────────────────────────────────────────────────────────┤
│ [Tất cả][Chờ duyệt 18][Đã đăng][Đã ẩn][Bị từ chối][Nháp]      │
│ [🔍 Tên/Địa chỉ ] [Tỉnh/Thành ▾]                             │
├──────────────────────────────────────────────────────────────┤
│ Nhà                    │ Địa chỉ                │ Chủ trọ │ Trạng thái │ Gửi lúc │ ⋯ │
│ ───────────────────────┼────────────────────────┼─────────┼────────────┼─────────┼───┤
│ Nhà trọ Minh Anh       │ 12 Lê Lợi, Q.1, TP.HCM │ #1024   │ ● Chờ duyệt│ 12/03   │ → │
│ #88 · 8 phòng          │                        │         │            │         │   │
├──────────────────────────────────────────────────────────────┤
│ Hiển thị 1–20 / 640                     [‹ 1 2 3 … 32 ›]     │
└──────────────────────────────────────────────────────────────┘
```

- Tabs map `listingStatus`, mặc định `pending_review`.
- Search theo `name`/`address` (backend `LIKE`).
- `provinceName`: select tỉnh/thành. Nếu chưa có endpoint danh mục tỉnh, dùng `SearchInput` text khớp chính xác `provinceName`; ghi chú "future: select từ region catalog". Không bịa danh sách.
- Cột: Nhà (tên + `#id` + `roomsCount` nếu có), Địa chỉ (address + ward/district/province), Chủ trọ (`landlordId`), Trạng thái (`StatusBadge` domain `listing`), Gửi lúc (`createdAt`), action.
- Row click → detail. URL sync `?status=&q=&province=&page=`.

## 4. Chi tiết `/houses/:houseId`

```
┌──────────────────────────────────────────────────────────────┐
│ ← Duyệt nhà / Nhà trọ Minh Anh      [Ẩn nhà] [Từ chối] [Duyệt]│
│ #88 · ● Chờ duyệt · chủ trọ #1024 · gửi 12/03/2026           │
├──────────────────────────────────────────────────────────────┤
│ Ảnh nhà (5)                                                  │
│ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐          │
│ │  ảnh 1   │ │  ảnh 2   │ │  ảnh 3   │ │  ảnh 4   │  +1      │
│ └──────────┘ └──────────┘ └──────────┘ └──────────┘          │
├───────────────────────────────┬──────────────────────────────┤
│ Thông tin nhà                 │ Địa chỉ & vận hành           │
│ Tên          Nhà trọ Minh Anh │ Địa chỉ   12 Lê Lợi          │
│ Slug         nha-tro-minh-anh │ Phường/Q.  Bến Thành, Q.1     │
│ Loại         ...              │ Tỉnh/TP    TP. Hồ Chí Minh    │
│ Số phòng     8                │ Vĩ độ      ...                │
│ Dịch vụ      3                │ Kinh độ    ...                │
│ Trạng thái   ● Chờ duyệt      │                              │
│ Duyệt bởi    —                │ Lý do từ chối: —             │
│ Duyệt lúc    —                │ Ẩn bởi admin: Không          │
│ Tạo lúc      12/03/2026       │ Lý do ẩn: —                  │
├───────────────────────────────┴──────────────────────────────┤
│ Hành động khả dụng                                           │
│ • pending_review: Duyệt / Từ chối                            │
│ • published: Ẩn                                              │
│ • hidden + hiddenByAdmin: Bỏ ẩn                              │
└──────────────────────────────────────────────────────────────┘
```

- `adminPropertyApi.getHouse(houseId)` gọi `GET /admin/houses/:houseId` (service `getHouseDetail`) trả `HouseDetail = { house, images[], summary }`; `images` đã có `url` signed, `summary.roomsCount`, `summary.servicesCount`. Không tự gọi thêm endpoint rooms/services ở giai đoạn này.
- Gallery: ảnh chính trước (`isPrimary`), click mở lightbox; ảnh lỗi hiển thị placeholder.
- `KeyValueList` cho thông tin nhà + địa chỉ; field nào backend không trả thì ẩn, không hiển thị "—" tràn lan.
- Nút theo trạng thái:
  - `pending_review`: "Duyệt" (`ConfirmDialog`), "Từ chối" (modal lý do).
  - `published`: "Ẩn nhà" (modal lý do tuỳ chọn).
  - `hidden` + `hiddenByAdmin = true`: "Bỏ ẩn" (`ConfirmDialog`).
  - `draft`/`rejected`: chỉ xem.
- Cảnh báo khi duyệt: backend yêu cầu chủ trọ `kycStatus = approved` và nhà đủ điều kiện; nếu lỗi hiển thị toast.

## 5. Modal hành động

- **Từ chối**: `Textarea` lý do bắt buộc 1–500; nút destructive.
- **Ẩn**: `Textarea` lý do tuỳ chọn (tối đa 500); cảnh báo "Nhà sẽ biến mất khỏi trang công khai".
- **Duyệt**: `ConfirmDialog`; hiển thị tên nhà + chủ trọ.
- **Bỏ ẩn**: `ConfirmDialog`; ghi chú "Nếu KYC chưa duyệt, nhà sẽ quay về chờ duyệt".

## 6. Lỗi nghiệp vụ

| Mã | UI |
|---|---|
| `LANDLORD_KYC_REQUIRED` | Toast "Chủ trọ chưa được duyệt KYC" + link tới hồ sơ |
| `LISTING_INVALID_STATE` | Toast "Trạng thái đã thay đổi" + refetch |
| `REASON_REQUIRED` | Lỗi field lý do |
| `HOUSE_NOT_FOUND` | `NotFoundState` |
| 403 | `ForbiddenState` |

## 7. Trạng thái

- List: skeleton 8 dòng; empty theo tab; error retry.
- Detail: skeleton gallery + 2 card; ảnh lazy-load.
- Mutation: disable nút + spinner; invalidate list/detail/dashboard.

## 8. Checklist implement

- [ ] `HousesPage` + tabs + search + province filter + pagination.
- [ ] `HouseDetailPage` + gallery lightbox + `KeyValueList`.
- [ ] Modal reject/hide; confirm approve/restore.
- [ ] Permission gate `house:review`.
- [ ] Invalidate `adminKeys.houses`, `adminKeys.house`, `adminKeys.dashboard`.
- [ ] Typecheck/lint.

## 9. Acceptance criteria

- Duyệt/từ chối/ẩn/bỏ ẩn đúng trạng thái, lỗi backend hiển thị rõ.
- Gallery dùng signed URL, ảnh lỗi không vỡ layout.
- Bỏ ẩn nhà khi KYC chưa duyệt quay về `pending_review` (theo backend) và UI phản ánh đúng.
- Không gọi endpoint rooms/services ngoài phạm vi.
