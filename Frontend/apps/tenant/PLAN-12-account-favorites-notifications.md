# PLAN-12 — Account, Favorites & Notifications

> Phase cá nhân. Mục tiêu: quản lý hồ sơ, phòng đã lưu, thông báo và bảo mật tài khoản.

---

## 1. Mục tiêu

- **Yêu thích** (`/tai-khoan/yeu-thich`): danh sách phòng đã lưu, bỏ lưu, mở chi tiết.
- **Thông báo** (`/tai-khoan/thong-bao`): danh sách cursor, đọc/đọc tất cả, deep-link theo loại.
- **Cài đặt** (`/tai-khoan/cai-dat`): hồ sơ, avatar, đổi SĐT/email qua OTP, phiên đăng nhập, xoá tài khoản, theme.

**Phụ thuộc:** PLAN-01, PLAN-06.

---

## 2. API & shape

### 2.1 Hồ sơ
- `GET /me` → `{ user: PublicUser, roles: RoleSummary[] }`
- `PATCH /me` `{ fullName }`
- `POST /auth/password/change` `{ currentPassword, newPassword, confirmNewPassword }` (giữ phiên hiện tại, thu hồi các phiên khác)
- `PUT /me/avatar` `{ mediaId }` · `DELETE /me/avatar`
- `POST /me/contact/change/request-otp` `{ channel:'sms'|'email', target, currentPassword }`
- `POST /me/contact/change/confirm` `{ channel, target, otpCode }`
- `GET /me/sessions` · `DELETE /me/sessions/:sessionId`
- `DELETE /me` `{ currentPassword }`

**PublicUser** = `{ id, fullName, phone, email|null, avatar|null, status, phoneVerifiedAt, emailVerifiedAt, lastLoginAt, createdAt, updatedAt }`
**RoleSummary** = `{ name, displayName, scopeType, houseId|null }`

### 2.2 Yêu thích
- `GET /me/favorites` → `{ rooms: FavoriteRoom[] }`
- `POST /me/favorites/:roomId` · `DELETE /me/favorites/:roomId`

**FavoriteRoom** = `{ id, roomNumber, floor, priceRoom, depositAmount, area, maxPeople, currentPeople, status, description, primaryImageUrl|null, house: { id, slug, name, location: { provinceCode, provinceName, districtCode, districtName, wardCode, wardName } } }`

### 2.3 Thông báo
- `GET /me/notifications?cursor&limit(≤50/20)&isRead&type` → `{ items: Notification[], nextCursor|null }`
- `GET /me/notifications/unread-count` → `{ unreadCount }`
- `POST /me/notifications/:id/read` · `POST /me/notifications/read-all`

**Notification** = `{ id, userId, title, message|null, type, relatedType|null, relatedId|null, channels[], isRead, readAt|null, createdAt }`
`type ∈ ['bill','payment','contract','deposit','request','maintenance','payout','system']`

---

## 3. Deep-link theo `relatedType`

| relatedType | Route |
|---|---|
| `rental_request` | `/tai-khoan/yeu-cau-thue` |
| `deposit` | `/tai-khoan/coc` |
| `contract` | `/tai-khoan/hop-dong/[relatedId]` |
| `bill` | `/tai-khoan/hoa-don/[relatedId]` |
| `payment` | `/tai-khoan/thanh-toan/[relatedId]` |
| `maintenance_request` | `/tai-khoan/su-co/[relatedId]` |
| `move_out_request` | `/tai-khoan/tra-phong` |
| khác / null | Không điều hướng (mark read) |

---

## 4. Wireframe

### 4.1 Yêu thích
```
┌────────────────────────────────────────────────────────┐
│ Phòng đã lưu (3)                                        │
├────────────────────────────────────────────────────────┤
│ [img] Phòng 203 — Nhà ABC                              │
│       25 m² · 2 người · Quận 1, TP.HCM                 │
│       3.500.000 ₫/tháng                    [♥ Bỏ lưu]  │
│ ─────────────────────────────────────────────────────  │
│ [img] Phòng 101 — Nhà XYZ ...                          │
└────────────────────────────────────────────────────────┘
```

### 4.2 Thông báo
```
┌────────────────────────────────────────────────────────┐
│ Thông báo                       [Đọc tất cả]  [Lọc ▾]  │
├────────────────────────────────────────────────────────┤
│ ● Hóa đơn tháng 12 đã phát hành        [bill]          │
│   Hạn thanh toán 05/01/2027 · 2 giờ trước              │
│ ○ Yêu cầu bảo trì đã được phân công    [maintenance]   │
│   Hôm qua                                               │
└────────────────────────────────────────────────────────┘
```

### 4.3 Cài đặt
```
┌────────────────────────────────────────────────────────┐
│ Cài đặt tài khoản                                      │
├────────────────────────────────────────────────────────┤
│ HỒ SƠ                                                  │
│  (avatar)  [Đổi ảnh]  [Xoá ảnh]                        │
│  Họ tên: [............]                    [Lưu]       │
│  SĐT: 0901 234 567 (đã xác minh)   [Đổi SĐT]           │
│  Email: a@b.com                    [Đổi email]         │
│                                                        │
│ BẢO MẬT                                                │
│  Mật khẩu                              [Đổi mật khẩu]  │
│  Phiên đăng nhập                       [Quản lý]       │
│  Xoá tài khoản                          [Xoá]          │
│                                                        │
│ GIAO DIỆN                                              │
│  Chế độ: ( ) Sáng (•) Tối ( ) Hệ thống                 │
└──────────────────────────────────────────────────���─────┘
```

---

## 5. Hành vi

### 5.1 Yêu thích
- Bỏ lưu optimistic (bỏ khỏi list ngay, rollback nếu lỗi).
- Card dùng lại `RoomCardCompact` (PLAN-03/04) + link detail.
- Empty: "Chưa có phòng nào được lưu" + CTA tìm phòng.

### 5.2 Thông báo
- Infinite scroll hoặc "Tải thêm" theo `nextCursor`.
- Badge chưa đọc ở nav (PLAN-06): lấy `unread-count`, poll 60s hoặc refetch khi focus.
- Click item: mark read → deep-link (nếu có).
- "Đọc tất cả" cập nhật local + badge về 0.
- Icon + màu theo `type`; nền khác cho chưa đọc.

### 5.3 Hồ sơ
- `PATCH /me` chỉ gửi `fullName`; cập nhật cache `["me"]`.
- Avatar: upload `POST /uploads/proxy/avatar` → `mediaId` → `PUT /me/avatar`.

### 5.4 Đổi SĐT/email (2 bước)
- Bước 1: form `target + currentPassword` → nhận OTP. Bước 2: nhập `otpCode` → confirm. Hiển thị đếm ngược gửi lại.
- Sau confirm: refetch `/me`, toast.

### 5.5 Phiên & xoá tài khoản
- Sessions: bảng thiết bị/IP/thời gian (shape theo controller `getMySessions`), thu hồi từng phiên.
- Xoá tài khoản: `ConfirmDialog` nguy hiểm, nhập mật khẩu; thành công → logout + về `/`.

### 5.6 Theme
- `next-themes` (đã có ThemeProvider ở layout) — `light|dark|system`.

### 5.7 Đổi mật khẩu
- Hộp thoại 3 trường: mật khẩu hiện tại, mật khẩu mới, xác nhận; validate độ mạnh/khớp.
- Gọi `POST /auth/password/change`; thành công giữ phiên hiện tại, thu hồi các phiên khác (refetch danh sách phiên) + toast.
- Lỗi `PASSWORD_INCORRECT` gắn vào ô mật khẩu hiện tại; `PASSWORD_UNCHANGED` gắn vào ô mật khẩu mới.

---

## 6. States

| State | Hiển thị |
|---|---|
| Favorites empty | EmptyState + CTA |
| Notifications empty | "Bạn chưa có thông báo" |
| Đang tải | Skeleton list |
| Lỗi | Alert + thử lại |
| OTP hết hạn | Thông báo + cho gửi lại |

---

## 7. Responsive & A11y

- Mobile: list dọc, settings dạng section xếp chồng, tab bar vẫn hiển thị.
- Desktop: settings 2 cột (nav con | nội dung).
- Item thông báo là `<button>`/link có `aria-label`; trạng thái chưa đọc có chấm + text ẩn cho screen reader.
- ConfirmDialog cho hành động nguy hiểm; focus trap.

---

## 8. Acceptance criteria

- [ ] Yêu thích: list, bỏ lưu optimistic, deep-link chi tiết.
- [ ] Thông báo: cursor load-more, mark read/all, badge chưa đọc, deep-link đúng.
- [ ] Cập nhật hồ sơ/avatar; đổi SĐT/email qua OTP 2 bước.
- [ ] Quản lý phiên; xoá tài khoản an toàn.
- [ ] Theme hoạt động; đủ states, responsive, a11y, lint + typecheck pass.
