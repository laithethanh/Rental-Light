# Rental Management System - Frontend

Giao diện người dùng của hệ thống quản lý phòng trọ, được xây dựng với:

- React 19
- Vite 7
- TypeScript
- Tailwind CSS 4
- React Router 7

## Chạy dự án

```bash
npm install
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000) để xem ứng dụng.

## Scripts

| Lệnh | Mô tả |
| --- | --- |
| `npm run dev` | Chạy development server |
| `npm run build` | Build production vào thư mục `dist` |
| `npm run preview` | Xem trước bản build production |

## Cấu trúc thư mục

```text
src/
├── api/          # Gọi API, cấu hình axios/fetch
├── assets/       # Hình ảnh, font, icon tĩnh
├── components/   # Các component dùng chung
│   └── layout/
│       └── Tenant/
│           ├── Header/
│           ├── Footer/
│           └── TenantLayout.tsx
├── contexts/     # React Context
├── hooks/        # Custom hooks
├── pages/        # Các trang của ứng dụng
├── utils/        # Hàm tiện ích
├── App.tsx       # Khai báo routes
├── main.tsx      # Entry point
└── index.css     # Tailwind directives + style toàn cục
```

## Cấu hình

- `vite.config.ts`: cấu hình Vite, plugin React và Tailwind
- `src/index.css`: cấu hình theme Tailwind v4 qua `@theme` (font, màu sắc)
- `tsconfig.app.json`: cấu hình TypeScript cho source
