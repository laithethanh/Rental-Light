# Rental Light

Nền tảng quản lý cho thuê phòng trọ gồm 3 ứng dụng web (tenant, landlord, admin) và backend API, hỗ trợ quản lý nhà/phòng, hợp đồng, cọc, điện nước, hóa đơn, thanh toán, sự cố, quyết toán và vận hành nền tảng.

## Thành phần

| Thư mục | Mô tả | Công nghệ |
|---|---|---|
| `Backend/` | REST API, nghiệp vụ, job nền, seed | Node.js 24, Express 5, Sequelize, MySQL, Redis, TypeScript |
| `Frontend/apps/tenant/` | Cổng người thuê | Next.js (App Router), React, Tailwind |
| `Frontend/apps/landlord/` | Cổng chủ trọ | React, Vite, Tailwind |
| `Frontend/apps/admin/` | Cổng quản trị | React, Vite, Tailwind |
| `Frontend/packages/` | Thư viện dùng chung UI/API/types | TypeScript workspace |
| `Database/` | Schema, trigger, seed SQL | MySQL 8 |
| `deploy/` | Dockerfile, Caddyfile, Docker Compose production | Docker, Caddy |

## Tính năng chính

- Xác thực JWT, refresh token, phân quyền theo role/scope, Turnstile, OTP email (SMS có thể tắt).
- Quản lý nhà trọ, phòng, dịch vụ, tin đăng, gói tin và subscription.
- Yêu cầu thuê, cọc, hợp đồng, bàn giao, trả phòng, quyết toán.
- Ghi điện nước, tạo hóa đơn, thanh toán, hoàn tiền, chi trả chủ trọ, đối soát.
- Bảo trì, thông báo, nhật ký hoạt động, báo cáo/kiểm duyệt.
- Upload media qua Cloudinary; file nhạy cảm truy cập bằng URL ký có hạn.
- Thanh toán VNPay tùy chọn (mặc định tắt).
- Job nền dọn dữ liệu, nhắc hạn, hết hạn cọc/hợp đồng, hóa đơn quá hạn, đối soát.

## Chạy local

### 1. Backend

```bash
cd Backend
cp .env.example .env
# Điền DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, REDIS_URL...
pnpm install
pnpm dev
```

Khởi tạo database từ `Database/schema/schema.sql`, `Database/trigger/trigger.sql`, `Database/seed/seed.sql` (hoặc dùng MySQL/Docker tương ứng).

Seed dữ liệu demo/local:

```bash
pnpm seed:fake
```

> `seed:fake` reset các bảng nghiệp vụ và tạo dữ liệu mẫu; chỉ dùng cho môi trường dev/demo.

### 2. Frontend

Từ thư mục gốc repo:

```bash
pnpm install

# Chạy từng app
pnpm --filter @repo/tenant dev
pnpm --filter @repo/landlord dev
pnpm --filter @repo/admin dev
```

Cấu hình FE lấy từ `.env.example` trong từng app (API URL, Turnstile site key, cờ SMS).

### 3. Kiểm tra chất lượng

```bash
# Backend
cd Backend
pnpm typecheck
pnpm test:unit
pnpm build

# Toàn bộ frontend (từ root)
pnpm typecheck
pnpm lint
pnpm build
```

### 4. CI

GitHub Actions tự chạy khi push lên `main`, mở pull request hoặc chạy thủ công (`.github/workflows/ci.yml`):

- Backend: typecheck, unit tests, build, integration tests, API tests.
- Frontend: typecheck, lint, build.

## Tài khoản seed

Seed giữ/khởi tạo duy nhất một admin từ `Backend/src/seeds/seedReset.ts`:

- Admin: `0912345678` / `rental.system.admin@gmail.com` (mật khẩu là hash cố định trong seed; đặt lại qua quên mật khẩu hoặc cập nhật seed khi triển khai thật).
- Landlord demo: `landlord@demo.rental` / `+84900000002` / `Demo@12345`.
- Tenant demo: `tenant@demo.rental` / `+84900000003` / `Demo@12345`.

Đổi hoặc xóa tài khoản demo trước khi đưa lên môi trường thật.

## Triển khai production

Xem hướng dẫn chi tiết tại [`docs/DEPLOY.md`](docs/DEPLOY.md).

Tóm tắt:

```bash
cp deploy/.env.example deploy/.env
# Điền domain, secrets, MySQL, Gmail SMTP, Turnstile, Cloudinary...
docker compose -f deploy/docker-compose.yml --env-file deploy/.env build backend tenant caddy
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d mysql redis
docker compose -f deploy/docker-compose.yml --env-file deploy/.env --profile tools run --rm seed
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d
```

Production hiện tắt SMS (`SMS_PROVIDER=disabled`, `SMS_OTP_ENABLED=false`) và dùng OTP email qua Gmail SMTP. Backend chỉ nên chạy 1 replica do job nền nằm trong process API.

## Lưu ý bảo mật

- Không commit `Backend/.env`, `deploy/.env` hoặc khóa mã hóa.
- Dùng mật khẩu mạnh, khóa riêng cho từng môi trường; xoay khóa theo hướng dẫn trong `deploy/.env.example`.
- Không mở MySQL/Redis/backend trực tiếp ra Internet; chỉ mở 80/443 qua Caddy.
- Seed dùng publicId Cloudinary giả nên ảnh seed có thể không hiển thị cho tới khi upload ảnh thật.
