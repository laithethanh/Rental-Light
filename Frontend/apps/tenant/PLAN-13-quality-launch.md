# PLAN-13 — Quality & Launch

> Phase chốt hạ. Mục tiêu: chuẩn hoá chất lượng, hiệu năng, SEO, khả năng truy cập và các bước phát hành; dọn code dùng chung về `packages/`.

---

## 1. Mục tiêu

- Rà soát toàn app: states, a11y, responsive, hiệu năng, SEO.
- Chuẩn hoá lỗi & loading; thống nhất component/composition.
- **Tuân thủ monorepo**: chuyển code dùng chung app khác cũng cần sang `Frontend/packages`.
- Checklist phát hành.

**Phụ thuộc:** PLAN-00 → PLAN-12.

---

## 2. Quy tắc bắt buộc

- Đọc guide Next.js trong `node_modules/next/dist/docs/` trước khi dùng API mới (bản 16.5.1 khác tài liệu cũ). Không dùng API chưa kiểm chứng.
- `cacheComponents: true` + `partialPrefetching: true` (đã bật trong `next.config.ts`): dùng thành thạo Suspense/`use cache` nếu phù hợp; không chặn shell.
- **Không** `sync`/ORM tự đồng bộ DB; chỉ đọc API.
- Không tính tiền bằng float — luôn chuỗi decimal / `decimal.js`.

---

## 3. Tái cấu trúc dùng chung (bắt buộc bởi `Frontend/AGENTS.md`)

Chỉ chuyển thứ **admin/landlord cũng dùng**; phần riêng tenant giữ trong app.

| Hiện ở | Nên chuyển | Test |
|---|---|---|
| Status badge/mapping bill, payment, contract, maintenance | `packages/ui` (`StatusBadge`) + `packages/formatters` | build 3 app |
| Format tiền/ngày (VN) | `packages/formatters` | unit |
| DTO Bill, Payment, Contract, Maintenance, Favorite, Notification | `packages/types` | typecheck |
| Zod request schema (payment, maintenance, move-out) | `packages/contracts` | typecheck |
| Leaflet map wrapper, Lightbox | `packages/ui` (nếu app khác cần) | build |

> Giữ tên export rõ, không dùng `export {}` rỗng; mỗi package cần entry hợp lệ.

---

## 4. Trạng thái & xử lý lỗi

- Mỗi route có `loading.tsx` (skeleton) và `error.tsx` (retry + about). `not-found.tsx` cho route động `[id]/[slug]`.
- Error boundary cấp `(portal)` bắt lỗi runtime; hiển thị "Đã có lỗi, thử lại".
- Phân loại lỗi API: 401 → refresh/logout; 403 → "Không có quyền"; 404 → Not found; 409 → conflict (idempotency/trạng thái); 422 → lỗi validate field; 429 → "Thử lại sau"; 5xx → lỗi hệ thống.
- Form: map lỗi server về field; giữ dữ liệu người dùng nhập.
- Toast thống nhất (một component) cho thành công/lỗi.

---

## 5. Hợp nhất UI

- Mọi nút/link dùng `Button` variants; bảng dùng component chung.
- Tokens: chỉ dùng semantic (`bg-background`, `text-foreground`, `border-border`, `bg-primary`...); tránh màu hardcode. Status dùng `--status-*`.
- Spacing/typography theo scale PLAN-01; không thêm font mới.
- Icon `lucide` cùng size (16/20/24).

---

## 6. SEO (public)

- Metadata per route: title template `%s · NhàTrọ`; description, `openGraph`, `twitter`.
- Canonical; `sitemap.ts` (`/`, `/tim-phong`, published `/nha/[slug]` từ `/public/sitemap`); `robots.ts` chặn `/tai-khoan`, `/login`...
- JSON-LD: `Organization`, `WebSite`, `BreadcrumbList`, `Product`/`Apartment` cho nhà, `AggregateOffer` cho giá phòng.
- Ảnh: `next/image` với `sizes`/`priority` hợp lý; alt mô tả.
- Portal `noindex` (metadata robots).

---

## 7. Hiệu năng

- RSC-first: fetch dữ liệu public ở server; client component chỉ cho tương tác.
- Streaming + Suspense cho list/search; skeleton khớp layout tránh CLS.
- `next/image`, lazy cho ảnh dưới màn hình; Leaflet `dynamic(..., { ssr:false })` chỉ khi có toạ độ.
- Tránh waterfall: song song request độc lập (`Promise.all` server / `useQueries`).
- React Query: `staleTime` hợp lý cho list; invalidate sau mutation.
- Bundle: kiểm tra `next build` output; tránh import nặng ở client.

Mục tiêu: LCP < 2.5s (4G), CLS < 0.1, INP < 200ms trên trang chủ/search/detail.

---

## 8. Accessibility

- Skip link, landmark (`header/nav/main/footer`), heading hierarchy đúng.
- Focus visible; focus trap modal; ESC đóng; `aria-*` đúng (dialog, tab, accordion, dialog sheet).
- Form: `label` liên kết, `aria-describedby` cho lỗi, `aria-live` cho thông báo.
- Tương phản ≥ WCAG AA cho text/status; kiểm tra dark mode.
- Thao tác được bằng bàn phím: filter, tab bar, lightbox, sheet.

---

## 9. Responsive & thiết bị

- Breakpoints: 360 / 390 / 768 / 1024 / 1440.
- Bottom tab bar chỉ < 768px; top nav ≥ 768px.
- Bảng cuộn ngang an toàn / chuyển card ở mobile.
- Safe-area inset cho iOS (tab bar/sticky CTA).

---

## 10. Kiểm thử

- Unit: formatters (tiền/ngày), tính `remaining`, map status.
- Component: PaymentSheet (idempotency, validate), filter search, form auth.
- E2E (nếu thêm Playwright): đăng nhập → search → detail → gửi yêu cầu thuê → cọc → xem hóa đơn → thanh toán → sự cố → trả phòng.
- Không có test framework hiện tại: đề xuất thêm Vitest + Testing Library (hoặc Playwright) — chốt với người dùng trước khi thêm dependency.

---

## 11. Lệnh kiểm tra

```bash
# trong Frontend/
pnpm --filter @repo/tenant lint
pnpm --filter @repo/tenant typecheck
pnpm --filter @repo/tenant build
# kiểm tra 3 app không vỡ sau khi đổi packages
pnpm --filter @repo/admin build
pnpm --filter @repo/landlord build
```

Sửa hết warning lint/type trước khi bàn giao; ghi lệnh vào AGENTS nếu người dùng đồng ý.

---

## 12. Checklist phát hành

- [ ] Tất cả route PLAN-02→12 có loading/empty/error/not-found.
- [ ] Không còn text tiếng Anh lẫn, placeholder "TODO".
- [ ] Money hiển thị đúng định dạng VN, không sai số.
- [ ] Idempotency-Key hoạt động (double click/retry không tạo trùng).
- [ ] 401 → refresh/logout mượt; `?next=` an toàn.
- [ ] Ảnh private qua signed URL; không lộ dữ liệu locked.
- [ ] SEO public + noindex portal; sitemap/robots đúng.
- [ ] A11y: bàn phím, screen reader cơ bản, tương phản.
- [ ] Responsive 360→1440; dark mode.
- [ ] `lint`, `typecheck`, `build` xanh cho cả 3 app.
- [ ] Không hardcode màu/border-radius/font ngoài token.
- [ ] Code dùng chung đã nằm trong `packages/`.

---

## 13. Acceptance criteria

- [ ] Toàn bộ checklist phát hành đạt.
- [ ] Build 3 app thành công sau refactor packages.
- [ ] Không hồi quy luồng auth/payment.
- [ ] Tài liệu ngắn (README app) mô tả route map & lệnh chạy.
