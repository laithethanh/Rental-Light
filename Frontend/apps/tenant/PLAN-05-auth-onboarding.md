# PLAN-05 — Auth & Onboarding

> Phase nối public → portal. Tận dụng các form auth đã có, chỉ tinh chỉnh để khớp shell mới và điều hướng sau đăng nhập.

---

## 1. Mục tiêu

- Giữ phong cách auth hiện tại (BrandPanel + form) nhưng đảm bảo nhất quán token mới.
- Hỗ trợ `?next=` để sau đăng nhập/đăng ký quay lại đúng trang (vd đang ở chi tiết phòng).
- Đảm bảo `SessionProvider` nhận token sau khi login thành công.
- Cải thiện luồng đăng ký → xác thực OTP → vào portal.

**Phụ thuộc:** PLAN-01 (SessionProvider, tokens).
**Hiện trạng:** đã có `(auth)/login`, `register`, `register/verify`, `forgot-password`, `reset-password` + các form/gate.

---

## 2. Route & hành vi

| Route | Xử lý |
|---|---|
| `/login?next=/tai-khoan/hoa-don/12` | sau login → `next` nếu hợp lệ (nội bộ, bắt đầu `/`), ngược lại `/tai-khoan` |
| `/register` | tạo tài khoản tenant (OTP) → `/register/verify` |
| `/register/verify` | nhập OTP → tự đăng nhập (nếu backend trả token) hoặc về `/login` với thông báo |
| `/forgot-password`, `/reset-password` | giữ nguyên; sau reset → `/login` |

**Validate `next`:** chỉ chấp nhận path nội bộ (`next.startsWith("/") && !next.startsWith("//")`), tránh open redirect.

---

## 3. Thay đổi cần làm

### 3.1 `next` param
- `login-form.tsx` + `register-*-form.tsx`: đọc `useSearchParams().get("next")`, sau success `router.replace(safeNext)`.
- Hiển thị dòng nhắc khi có `next`: "Đăng nhập để tiếp tục đặt lịch xem phòng" (contextual).

### 3.2 Đồng bộ session
- Sau `setAccessToken(...)`, gọi `session.refetch()` (hoặc `setStatus('authenticated')`) để header/portal cập nhật tức thì.
- Login success hiện đang hiển thị màn "Đăng nhập thành công" + nút đổi tài khoản → thay bằng **tự chuyển trang** (giữ animation ~500ms rồi `router.replace(next)`), bỏ nút "đăng nhập tài khoản khác" gây kẹt.

### 3.3 Đăng ký
- Sau verify thành công → điều hướng `/tai-khoan` (hoặc `next`) + toast "Chào mừng bạn đến NhàTrọ".
- Nếu chưa có nhu cầu thuê ngay, vẫn vào portal overview (trạng thái chưa có phòng).

### 3.4 Auth shell
- Giữ `(auth)/layout.tsx` (BrandPanel ẩn mobile). Cập nhật:
  - Nền theo `--surface`, panel dùng ảnh thật.
  - Thêm link "← Về trang chủ" ở góc (desktop + mobile).
  - Footer auth trỏ tới `/dieu-khoan`, `/chinh-sach-bao-mat` (trang tĩnh PLAN-13 hoặc placeholder).

### 3.5 Quên/đổi mật khẩu
- Giữ luồng; đảm bảo thông báo lỗi map từ `ApiError.details` về field.
- Thêm trạng thái loading/success nhất quán.

---

## 4. Wireframe (điều chỉnh nhỏ)

```
┌───────────────────────────────┬──────────────────────────────────────┐
│ BrandPanel (ảnh + lợi ích)    │  ← Về trang chủ                       │
│                               │                                       │
│                               │  Chào mừng trở lại                    │
│                               │  Đăng nhập để tiếp tục đặt lịch xem    │
│                               │  [SĐT/Email]                          │
│                               │  [Mật khẩu]        Quên?              │
│                               │  [Turnstile]                          │
│                               │  [ Đăng nhập ]                        │
│                               │  ── hoặc ──                           │
│                               │  Chưa có tài khoản? Đăng ký ngay      │
└───────────────────────────────┴──────────────────────────────────────┘
```

---

## 5. States

| State | Hiển thị |
|---|---|
| Submitting | Nút loading, disable form, chống double submit |
| Field error | Message dưới đúng input (map `details.path`) |
| Form error | `FormErrorBanner` trên cùng |
| Success | Chuyển trang mượt + toast (portal) |
| Captcha lỗi | Thông báo tải lại, reset widget |

---

## 6. A11y

- Label trên input, `autoComplete` đúng (`username`, `current-password`, `new-password`, `tel`, `email`).
- Thông báo lỗi `aria-describedby` + `aria-live`.
- Focus vào banner lỗi khi submit fail.

---

## 7. Acceptance criteria

- [ ] `?next=` hoạt động an toàn cho login và register.
- [ ] Sau đăng nhập tự vào đúng trang, header/portal cập nhật session không cần reload.
- [ ] Không còn màn "thành công" gây kẹt.
- [ ] Auth shell có link về trang chủ + footer pháp lý.
- [ ] Đủ states, a11y, lint + typecheck pass.
