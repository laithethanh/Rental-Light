import { useNavigate } from "react-router-dom";

export default function ForgotPassword() {
  const navigate = useNavigate();

  const handleRedirectToUpdatePass = () => {
    navigate("/auth/update-password");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-content p-4">
      <div className="flex w-full max-w-[600px] flex-col rounded-[15px] bg-white p-10 shadow-[0_0_12px_rgba(0,0,0,0.15)]">
        <h1 className="mb-10 text-[32px] font-normal">Khôi phục mật khẩu</h1>
        <div className="text-[#727272]">
          Nhập Email của bạn để nhận mã đặt lại mật khẩu
        </div>
        <input
          type="email"
          placeholder="Email"
          className="mt-5 w-full rounded-[15px] border border-[#c5c5c5] px-2.5 py-[15px] text-base outline-none focus:shadow-[0_0_5px_#3284dd]"
        />
        <button
          onClick={handleRedirectToUpdatePass}
          className="mt-[30px] flex h-[45px] w-full cursor-pointer items-center justify-center rounded-[15px] border-none bg-brand text-xl text-white transition hover:bg-brand-hover"
        >
          Tiếp tục <i className="bi bi-arrow-right-short text-[35px]" />
        </button>
      </div>
    </div>
  );
}
