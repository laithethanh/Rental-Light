import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

export default function Header() {
  const [openFilter, setOpenFilter] = useState(false);
  const navigate = useNavigate();

  const handleOpenFilter = () => {
    setOpenFilter((prev) => !prev);
  };

  const handleRedirectToLoginPage = () => {
    navigate("/auth/login");
  };

  const handleRedirectToRegisterPage = () => {
    navigate("/auth/register");
  };

  return (
    <>
      {openFilter && (
        <div
          className="fixed inset-0 z-[99] flex items-center justify-center bg-black/40 p-4"
          onClick={handleOpenFilter}
        >
          <div
            className="flex h-[300px] w-[600px] max-w-full flex-col justify-between rounded-[15px] bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-[60px] items-center justify-between px-[21px] py-[14px] shadow-[0_4px_4px_-2px_rgba(0,0,0,0.15)]">
              <span className="text-[22px]">Bộ lọc</span>
              <i
                className="bi bi-x cursor-pointer text-[35px] transition-transform duration-500 hover:rotate-180"
                onClick={handleOpenFilter}
              />
            </div>
            <div className="flex-1 bg-[#f7f7f7] p-4">body</div>
            <div className="flex h-[70px] items-center justify-center px-4 shadow-[0_-4px_4px_-2px_rgba(0,0,0,0.15)]">
              <button className="h-[45px] w-[570px] max-w-full cursor-pointer rounded-[15px] border-none bg-brand text-white transition hover:bg-brand-hover">
                Áp dụng
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex h-[70px] items-center justify-center shadow-[0_4px_4px_-2px_rgba(0,0,0,0.15)]">
        <div className="flex h-[60px] w-full max-w-[1300px] items-center justify-between px-4">
          <div className="flex items-center gap-[14px]">
            <Link to="/">
              <img
                className="w-[100px] rounded-[10px] object-contain"
                src="/logo.png"
                alt="Trang web tìm phòng trọ mạnh nhất Việt Nam"
              />
            </Link>
            <div className="ml-5 hidden w-[240px] cursor-pointer items-center rounded-full bg-[#f0f5f8] px-[15px] py-2.5 md:flex">
              <i className="bi bi-geo-alt-fill" />
              <span className="ml-[5px]">Tìm theo khu vực</span>
            </div>
            <button
              className="flex cursor-pointer items-center rounded-full border border-[#d9dbdc] bg-white px-[15px] py-2.5 text-sm transition hover:border-[#a7a8a9]"
              onClick={handleOpenFilter}
            >
              <i className="bi bi-funnel" />
              <span className="ml-[5px]">Bộ lọc</span>
            </button>
          </div>
          <div className="flex items-center gap-2.5">
            <div
              className="flex cursor-pointer items-center rounded-full px-[15px] py-2.5 transition hover:bg-[#f0f1f1]"
              onClick={handleRedirectToLoginPage}
            >
              <i className="bi bi-box-arrow-in-right" />
              <span className="ml-[5px]">Đăng nhập</span>
            </div>
            <div
              className="flex cursor-pointer items-center rounded-full px-[15px] py-2.5 transition hover:bg-[#f0f1f1]"
              onClick={handleRedirectToRegisterPage}
            >
              <i className="bi bi-person-plus" />
              <span className="ml-[5px]">Đăng ký</span>
            </div>
            <div>
              <i className="bi bi-person-circle cursor-pointer text-[40px] text-[#6f6f6f]" />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
