import { Link } from "react-router-dom";

export default function Register() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-content p-4">
      <div className="flex w-full max-w-[600px] flex-col items-center rounded-[15px] bg-white p-10 shadow-[0_0_12px_rgba(0,0,0,0.15)]">
        <h1 className="mb-[30px] w-full border-b-8 border-brand pb-[15px] text-center text-3xl font-normal">
          Đăng ký
        </h1>
        <div className="w-full text-left text-[#717070]">Nhập họ và tên</div>
        <input
          type="text"
          placeholder="Họ và tên"
          className="my-[7px] w-full rounded-[15px] border border-[#c5c5c5] px-2.5 py-[15px] text-base outline-none focus:shadow-[0_0_5px_#3284dd]"
        />
        <div className="mt-5 w-full text-left text-[#717070]">
          Nhập số điện thoại
        </div>
        <input
          type="text"
          placeholder="Số điện thoại"
          className="my-[7px] w-full rounded-[15px] border border-[#c5c5c5] px-2.5 py-[15px] text-base outline-none focus:shadow-[0_0_5px_#3284dd]"
        />
        <div className="mt-5 w-full text-left text-[#717070]">Nhập mật khẩu</div>
        <input
          type="password"
          placeholder="Ít nhất 6 kí tự"
          className="my-[7px] w-full rounded-[15px] border border-[#c5c5c5] px-2.5 py-[15px] text-base outline-none focus:shadow-[0_0_5px_#3284dd]"
        />
        <button className="mt-[30px] h-[45px] w-full cursor-pointer rounded-[15px] border-none bg-brand text-xl text-white transition hover:bg-brand-hover">
          Đăng ký
        </button>
        <div className="mt-5 flex w-full items-center justify-between text-sm">
          <Link
            to="/auth/login"
            className="text-brand no-underline hover:underline"
          >
            Bạn đã có tài khoản? Đăng nhập
          </Link>
        </div>
        <div className="mt-[50px] text-xs text-[#717070]">
          Bản quyền &copy; {new Date().getFullYear()} RMS - Lại Thế Thành
        </div>
      </div>
    </div>
  );
}
