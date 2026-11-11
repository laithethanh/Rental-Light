## Mã lỗi (Error Codes)

| HTTP Status | Ý nghĩa | Mô tả |
| --- | --- | --- |
| **200 OK** | Thành công | Yêu cầu đã được xử lý và trả về dữ liệu thành công. |
| **201 Created** | Tạo mới thành công | Dữ liệu (Người dùng, Phòng, Khách thuê, Hóa đơn) đã được tạo mới. |
| **400 Bad Request** | Dữ liệu không hợp lệ | Dữ liệu gửi lên thiếu hoặc sai định dạng. |
| **401 Unauthorized** | Chưa xác thực | Người dùng chưa đăng nhập hoặc token hết hạn/không hợp lệ. |
| **403 Forbidden** | Không có quyền | Đã đăng nhập nhưng không có quyền thực hiện hành động này. |
| **404 Not Found** | Không tìm thấy | Tài nguyên yêu cầu không tồn tại. |
| **409 Conflict** | Xung đột dữ liệu | Số điện thoại/email đã tồn tại hoặc tài nguyên bị trùng. |
| **422 Unprocessable Entity** | Dữ liệu không hợp lệ | Lỗi validation chi tiết theo từng trường. |
| **429 Too Many Requests** | Quá nhiều yêu cầu | Vượt quá giới hạn tần suất (rate limit). |
| **500 Internal Server Error** | Lỗi hệ thống | Lỗi xảy ra phía Server. |
| **502 Bad Gateway** | Lỗi dịch vụ ngoài | Không gửi được OTP qua SMS/email hoặc xác thực captcha thất bại. |

### Định dạng lỗi

```json
{
  "success": false,
  "message": "Số điện thoại đã được đăng ký.",
  "code": "PHONE_ALREADY_REGISTERED",
  "details": null
}
```

Một số lỗi có thêm header `Retry-After` (giây) khi bị giới hạn tần suất.

---

## Xác thực (Auth)

### 1. Gửi OTP đăng ký

`POST /api/auth/otp/request`

Gửi mã OTP 6 chữ số tới số điện thoại hoặc email. Mã có hiệu lực **5 phút**, được gửi lại sau **60 giây**, tối đa **5 lần thử** và **5 lần gửi/ngày/đích**.

**Body — kênh SMS**

```json
{
  "purpose": "register",
  "channel": "sms",
  "target": "0901234567",
  "turnstileToken": "0.xxxxx"
}
```

**Body — kênh Email**

```json
{
  "purpose": "register",
  "channel": "email",
  "target": "user@example.com",
  "turnstileToken": "0.xxxxx"
}
```

- `target` với SMS được chuẩn hóa về E.164 (`+84901234567`).
- `target` với email được chuẩn hóa về chữ thường.
- `turnstileToken` lấy từ Cloudflare Turnstile. Bắt buộc khi `TURNSTILE_ENABLED=true`.

**Thành công — 200**

```json
{
  "success": true,
  "message": "Mã OTP đã được gửi.",
  "data": {
    "channel": "sms",
    "targetMasked": "+8490***4567",
    "expiresIn": 300,
    "resendAfter": 60
  }
}
```

**Lỗi thường gặp**

| HTTP | code | Nguyên nhân |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Thiếu/sai dữ liệu đầu vào. |
| 409 | `PHONE_ALREADY_REGISTERED` | Số điện thoại đã có tài khoản. |
| 409 | `EMAIL_ALREADY_REGISTERED` | Email đã có tài khoản. |
| 429 | `OTP_RESEND_TOO_SOON` | Chưa đủ 60 giây kể từ lần gửi trước. |
| 429 | `OTP_SEND_LIMIT_EXCEEDED` | Đã đạt giới hạn gửi OTP trong ngày. |
| 429 | `RATE_LIMITED` | Vượt giới hạn số yêu cầu theo IP. |
| 400 | `CAPTCHA_REQUIRED` | Thiếu token Turnstile. |
| 400 | `CAPTCHA_FAILED` | Token Turnstile không hợp lệ/hết hạn. |
| 502 | `OTP_DELIVERY_FAILED` | Nhà cung cấp SMS/email gửi thất bại. |

---

### 2. Đăng ký tài khoản

`POST /api/auth/register`

Xác thực OTP và tạo tài khoản đang hoạt động (`status = active`). Tài khoản mới được gán role `tenant` (scope `self`).

**Body**

```json
{
  "fullName": "Nguyễn Văn A",
  "phone": "0901234567",
  "email": "user@example.com",
  "password": "matkhau123",
  "confirmPassword": "matkhau123",
  "otpChannel": "sms",
  "otpCode": "123456"
}
```

- `fullName` bắt buộc, từ 2 đến 255 ký tự.
- `phone` bắt buộc và được chuẩn hóa về E.164 (`+84901234567`).
- `email` bắt buộc, không quá 100 ký tự, được chuẩn hóa về chữ thường.
- `password` tối thiểu 8 ký tự (cấu hình qua `PASSWORD_MIN_LENGTH`).
- `otpChannel` là kênh đã dùng để nhận OTP: `sms` hoặc `email`.
- `otpCode` gồm đúng 6 chữ số.
- Chỉ kênh OTP được xác thực: `sms` cập nhật `phoneVerifiedAt`, `email` cập nhật `emailVerifiedAt`.

**Thành công — 201**

```json
{
  "success": true,
  "message": "Đăng ký thành công.",
  "data": {
    "user": {
      "id": 12,
      "fullName": "Nguyễn Văn A",
      "phone": "+84901234567",
      "email": "user@example.com",
      "status": "active",
      "phoneVerifiedAt": "2026-11-06T04:00:00.000Z",
      "emailVerifiedAt": null
    },
    "roles": ["tenant"]
  }
}
```

**Lỗi thường gặp**

| HTTP | code | Nguyên nhân |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Thiếu/sai dữ liệu hoặc mật khẩu xác nhận không khớp. |
| 422 | `OTP_INVALID` | OTP không đúng. |
| 422 | `OTP_EXPIRED` | OTP đã quá 5 phút. |
| 429 | `OTP_TOO_MANY_ATTEMPTS` | OTP đã bị nhập sai quá 5 lần. |
| 409 | `PHONE_ALREADY_REGISTERED` | Số điện thoại đã có tài khoản. |
| 409 | `EMAIL_ALREADY_REGISTERED` | Email đã có tài khoản. |
| 429 | `RATE_LIMITED` | Vượt giới hạn số yêu cầu theo IP. |
