import { Link } from "react-router-dom";

export default function PageNotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-content px-4 text-center">
      <h1 className="text-6xl font-bold text-brand">404</h1>
      <p className="text-lg text-[#717070]">
        Xin lỗi, trang bạn tìm kiếm không tồn tại!
      </p>
      <Link
        to="/"
        replace
        className="rounded-[15px] bg-brand px-6 py-3 text-white transition hover:bg-brand-hover"
      >
        Quay trở lại trang chủ
      </Link>
    </div>
  );
}
