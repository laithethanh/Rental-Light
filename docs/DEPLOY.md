# Triển khai Rental Light lên VPS bằng Docker Compose

Tài liệu này mô tả cách chạy toàn bộ hệ thống trên **một VPS** với Caddy làm reverse proxy/TLS, MySQL, Redis, backend API, tenant web (Next.js), admin và landlord (Vite static).

## 1. Kiến trúc triển khai

| Thành phần | Container | Cổng/domain | Ghi chú |
|---|---|---|---|
| Reverse proxy + TLS | `caddy` | `80`, `443` (TCP/UDP) | Tự động xin chứng chỉ Let's Encrypt |
| Tenant web | `tenant` | `rentallight.duckdns.org` | Next.js standalone, chỉ proxy nội bộ qua Caddy |
| Admin web | `caddy` (static `/srv/admin`) | `admin.rentallight.duckdns.org` | Vite build, SPA fallback |
| Landlord web | `caddy` (static `/srv/landlord`) | `landlord.rentallight.duckdns.org` | Vite build, SPA fallback |
| Backend API | `backend` | `api.rentallight.duckdns.org` (`/api`) | Express + Sequelize, health `/api/health` |
| Database | `mysql` | Nội bộ | MySQL 8.4, không mở cổng ra ngoài |
| Cache/queue | `redis` | Nội bộ | Redis 7.4, không mở cổng ra ngoài |
| Seed | `seed` | Profile `tools` | Chạy một lần để reset dữ liệu nghiệp vụ và tạo tài khoản admin/demo |

> Backend chỉ chạy **1 replica** vì các job nền dùng `setInterval` trong process. Không scale ngang backend nếu chưa tách worker/khóa phân tán.

## 2. Chuẩn bị VPS và DNS

1. VPS nên dùng Ubuntu 24.04, tối thiểu 2 GB RAM (khuyến nghị 4 GB hoặc thêm swap khi build Docker lần đầu).
2. Cài Docker Engine và Docker Compose plugin, sau đó kiểm tra:
   ```bash
   docker version
   docker compose version
   ```
3. Mở firewall (ví dụ UFW) các cổng:
   - `22/tcp` cho SSH
   - `80/tcp` cho ACME HTTP challenge và chuyển hướng HTTPS
   - `443/tcp` và `443/udp` cho HTTPS/HTTP3
   - **Không** mở `3306`, `6379`, `8000`, `3000` ra Internet.
4. Trỏ bản ghi DuckDNS về IP VPS:
   - `rentallight.duckdns.org`
   - `admin.rentallight.duckdns.org`
   - `landlord.rentallight.duckdns.org`
   - `api.rentallight.duckdns.org`

   DuckDNS hỗ trợ wildcard `*.rentallight.duckdns.org` trỏ cùng IP. Kiểm tra lại bằng `dig` từ máy ngoài trước khi build/chạy Caddy.
5. Nếu dùng Cloudflare DNS, nên để bản ghi ở chế độ **DNS only** (mây xám) để Caddy tự hoàn tất ACME và giữ `TRUST_PROXY=1` đúng một hop. Nếu bật proxy Cloudflare, phải cấu hình lại TLS/ACME (DNS challenge) và `TRUST_PROXY` cho phù hợp.

## 3. Lấy mã nguồn và cấu hình môi trường

```bash
git clone <repo-url> /opt/rental-light
cd /opt/rental-light
cp deploy/.env.example deploy/.env
chmod 600 deploy/.env
```

Mở `deploy/.env` và điền các giá trị thật. **Không commit `deploy/.env`.**

### 3.1. Sinh mật khẩu và khóa

```bash
openssl rand -hex 32          # OTP_HASH_PEPPER, JWT_ACCESS_SECRET
openssl rand -hex 24          # MYSQL_ROOT_PASSWORD, DB_PASSWORD
openssl rand -base64 32       # ID_CARD_HMAC_KEY, BANK_ACCOUNT_HMAC_KEY
printf 'v1:%s\n' "$(openssl rand -base64 32)"  # ID_CARD_ENCRYPTION_KEYS, BANK_ACCOUNT_ENCRYPTION_KEYS
```

Lưu ý:
- `ID_CARD_ENCRYPTION_KEYS` và `BANK_ACCOUNT_ENCRYPTION_KEYS` phải theo dạng `v1:<base64>`, mỗi key giải mã ra đúng **32 byte**.
- `DB_USER` không được là `root`; giữ `rental_app` và đặt `DB_PASSWORD` đủ mạnh.
- Sao lưu `deploy/.env` và các khóa mã hóa an toàn. Mất khóa sẽ không giải mã được dữ liệu CCCD/tài khoản ngân hàng đã lưu.

### 3.2. Gmail SMTP

Production dùng OTP email và thông báo qua Gmail SMTP:

1. Bật xác thực 2 bước cho tài khoản Google.
2. Tạo **App Password** 16 ký tự tại Google Account → Security → App passwords.
3. Điền:
   - `EMAIL_PROVIDER=smtp`
   - `SMTP_HOST=smtp.gmail.com`
   - `SMTP_PORT=465`
   - `SMTP_SECURE=true`
   - `SMTP_USER=<gmail>`
   - `SMTP_PASS=<app-password-không-khoảng-trắng>`
   - `MAIL_FROM_EMAIL=<gmail>` (nên trùng `SMTP_USER` để Gmail không thay From)
   - `MAIL_FROM_NAME=Rental Light`

Gmail có giới hạn số mail/ngày; nếu lượng OTP/thông báo lớn, cân nhắc chuyển sang nhà cung cấp email chuyên dụng sau này.

### 3.3. Cloudflare Turnstile

1. Tạo widget Turnstile trong Cloudflare dashboard.
2. Thêm đủ 3 hostname:
   - `rentallight.duckdns.org`
   - `admin.rentallight.duckdns.org`
   - `landlord.rentallight.duckdns.org`
3. Điền `TURNSTILE_SITE_KEY` và `TURNSTILE_SECRET_KEY`.

Compose tự sinh `TURNSTILE_EXPECTED_HOSTNAME` từ 3 domain trên.

### 3.4. Cloudinary

Điền `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER_PREFIX=rms/production`. Compose ép `UPLOAD_DIRECT_ENABLED=false` trong production.

### 3.5. SMS OTP

Hiện production **tắt SMS**, chỉ dùng OTP email:

- `SMS_OTP_ENABLED=false` trong `deploy/.env` dùng cho build FE.
- Compose ép `SMS_PROVIDER=disabled` cho backend.
- Các luồng gửi OTP SMS sẽ bị từ chối; FE tự chuyển sang email ở đăng ký, quên/đặt lại mật khẩu và ẩn hành động xác minh SĐT ở hồ sơ/cài đặt.
- Một số luồng chỉ hỗ trợ SMS như đổi số điện thoại/đổi tài khoản ngân hàng bằng OTP SMS sẽ không dùng được cho tới khi tích hợp nhà cung cấp SMS và cập nhật compose/FE.

### 3.6. VNPay (tùy chọn)

Mặc định `VNPAY_ENABLED=false`. Khi bật:

- Đặt `VNPAY_ENABLED=true`, điền `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`.
- Cập nhật `VNPAY_PAYMENT_URL`, `VNPAY_QUERY_URL` theo môi trường VNPay (sandbox hoặc production).
- Đăng ký IPN URL trên merchant portal: `https://api.rentallight.duckdns.org/api/public/payments/vnpay/ipn`.
- Return URL tenant được compose tự tính: `https://rentallight.duckdns.org/thanh-toan/ket-qua`.

## 4. Build và chạy lần đầu

Từ thư mục gốc repo:

```bash
# Build images ứng dụng
docker compose -f deploy/docker-compose.yml --env-file deploy/.env build backend tenant caddy

# Khởi động database và cache
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d mysql redis

# Build image seed (profile tools) rồi chạy seed một lần
docker compose -f deploy/docker-compose.yml --env-file deploy/.env --profile tools build seed
docker compose -f deploy/docker-compose.yml --env-file deploy/.env --profile tools run --rm seed

# Khởi động toàn bộ stack
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d
docker compose -f deploy/docker-compose.yml --env-file deploy/.env ps
```

Lưu ý về seed:
- Init SQL trong `/docker-entrypoint-initdb.d` **chỉ chạy khi volume `mysql_data` còn rỗng**. Nếu đổi file trong `Database/` và muốn nạp lại schema/seed, phải xóa volume rồi khởi động lại MySQL:
  ```bash
  docker compose -f deploy/docker-compose.yml --env-file deploy/.env down
  docker volume rm rental-light_mysql_data
  docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d mysql redis
  docker compose -f deploy/docker-compose.yml --env-file deploy/.env --profile tools run --rm seed
  docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d
  ```
- Các file `Database/{schema,seed,trigger}/*.sql` phải giữ `SET NAMES utf8mb4;` ở đầu; `deploy/mysql-charset.cnf` ép client `mysql` mặc định utf8mb4 để tránh lỗi font khi import/restore.
- `seed` **xóa toàn bộ bảng nghiệp vụ** (trừ các bảng cấu hình/danh mục được giữ) rồi tạo dữ liệu demo và coverage enum. **Không chạy lại trên dữ liệu thật.**
- Seed giữ/khởi tạo duy nhất một tài khoản admin từ `Backend/src/seeds/seedReset.ts` (`0912345678` / `rental.system.admin@gmail.com`), không tạo admin giả.
- Seed tạo landlord/tenant demo; đổi mật khẩu hoặc xóa tài khoản demo trước khi dùng thật.
- Nếu database đã khởi tạo từ lần trước, seed reset dữ liệu nhưng giữ cấu trúc bảng.

## 5. Kiểm tra sau triển khai

```bash
# Health backend
curl -fsS https://api.rentallight.duckdns.org/api/health

# Kiểm tra 3 giao diện
curl -I https://rentallight.duckdns.org
curl -I https://admin.rentallight.duckdns.org
curl -I https://landlord.rentallight.duckdns.org
```

Kỳ vọng:
- Backend trả JSON healthy.
- Cả 3 domain FE trả HTTP 200 qua HTTPS, chứng chỉ hợp lệ.
- Đăng nhập thử admin, landlord demo, tenant demo.
- Thử đăng ký/quên mật khẩu để xác nhận email Gmail và Turnstile hoạt động.

Xem log khi cần:

```bash
docker compose -f deploy/docker-compose.yml --env-file deploy/.env logs -f caddy backend tenant
docker compose -f deploy/docker-compose.yml --env-file deploy/.env logs backend
```

## 6. Cập nhật phiên bản

```bash
git pull
docker compose -f deploy/docker-compose.yml --env-file deploy/.env build backend tenant caddy
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d
```

- Nếu thay đổi biến build-time FE (`NEXT_PUBLIC_*`, `VITE_*`), phải build lại `tenant`/`caddy`.
- Nếu thay đổi `Caddyfile`, khởi động lại `caddy`.
- Không chạy `seed` khi cập nhật thường xuyên.

## 7. Sao lưu và khôi phục

Các volume quan trọng: `mysql_data`, `redis_data`, `backend_storage`, `caddy_data`, `caddy_config`. Dữ liệu nghiệp vụ chính nằm ở MySQL; media đã upload nằm trên Cloudinary.

Sao lưu MySQL:

```bash
docker compose -f deploy/docker-compose.yml --env-file deploy/.env exec -T mysql \
  sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -uroot --default-character-set=utf8mb4 --single-transaction --routines --triggers rental_light' \
  > backup-$(date +%F-%H%M).sql
```

Khôi phục:

```bash
docker compose -f deploy/docker-compose.yml --env-file deploy/.env exec -T mysql \
  sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot --default-character-set=utf8mb4 rental_light' < backup.sql
```

## 8. Xử lý sự cố thường gặp

| Hiện tượng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| Compose báo thiếu `deploy/.env` | Chưa copy `deploy/.env.example` | `cp deploy/.env.example deploy/.env` rồi điền giá trị |
| Backend dừng ngay khi khởi động | Thiếu biến bắt buộc production, khóa mã hóa sai định dạng, Turnstile/Cloudinary/SMTP chưa đủ | Xem `logs backend`; kiểm tra đúng tiền tố `v1:` + base64 32 byte, đủ 3 biến Cloudinary, Gmail App Password, secret Turnstile |
| Caddy không xin được chứng chỉ | DNS chưa trỏ đúng IP, cổng 80/443 bị chặn, bật Cloudflare proxy | Kiểm tra `dig`, firewall, tắt proxy Cloudflare tạm thời |
| FE gọi API lỗi CORS/Turnstile | Domain trong `deploy/.env` khác hostname trình duyệt hoặc chưa thêm hostname vào widget Turnstile | Sửa domain trong `deploy/.env`, thêm đủ 3 hostname Turnstile, build lại FE |
| OTP không gửi được | Sai Gmail App Password, From khác SMTP_USER, chưa bật `EMAIL_PROVIDER=smtp` | Kiểm tra `deploy/.env`, log backend; đăng nhập Gmail kiểm tra hộp thư/spam |
| Ảnh seed bị 404 | Seed dùng publicId Cloudinary giả | Upload ảnh thật qua giao diện; đây là giới hạn dữ liệu demo |
| Chữ tiếng Việt từ API bị lỗi font kiểu `Quáº£n trá»‹ há»‡ thá»‘ng` | Dữ liệu MySQL bị double-encode do import seed bằng client charset `latin1` | Xóa volume `rental-light_mysql_data`, init lại MySQL từ các file SQL đã có `SET NAMES utf8mb4;`, rồi chạy lại `seed` |
| `seed` fail vì coverage | Dữ liệu enum chưa phủ đủ | Xem log `seed`; chạy lại sau khi bổ sung fixture, không bỏ qua kiểm tra coverage |
| Tên miền phụ không vào được | Chưa cấu hình wildcard/subdomain | Kiểm tra bản ghi DNS của từng subdomain |

## 9. Giới hạn hiện tại của bản demo production

- Một số tính năng demo có thể chưa hoàn thiện; kiểm tra mã nguồn/README trước khi công bố rộng rãi.
- SMS OTP và các tính năng bắt buộc OTP SMS đang tắt.
- Chỉ chạy 1 backend replica.
- Ảnh/dữ liệu seed là dữ liệu mẫu, không dùng cho khách hàng thật khi chưa làm sạch.
- VNPay mặc định tắt.
