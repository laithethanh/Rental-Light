export default function UpdatePassword() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-content p-4">
      <div className="flex w-full max-w-[600px] flex-col rounded-[15px] bg-white p-10 shadow-[0_0_12px_rgba(0,0,0,0.15)]">
        <h1 className="mb-10 text-[32px] font-normal">Cập nhật mật khẩu mới</h1>
        <div className="text-[#727272]">Nhập mật khẩu mới</div>
        <input
          type="password"
          placeholder="Ít nhất 6 kí tự"
          className="mt-2.5 w-full rounded-[15px] border border-[#c5c5c5] px-2.5 py-[15px] text-base outline-none focus:shadow-[0_0_5px_#3284dd]"
        />
        <div className="mt-5 text-[#727272]">Xác nhận mật khẩu mới</div>
        <input
          type="password"
          placeholder="Nhập lại mật khẩu"
          className="mt-2.5 w-full rounded-[15px] border border-[#c5c5c5] px-2.5 py-[15px] text-base outline-none focus:shadow-[0_0_5px_#3284dd]"
        />
        <button className="mt-[30px] flex h-[45px] w-full cursor-pointer items-center justify-center rounded-[15px] border-none bg-brand text-xl text-white transition hover:bg-brand-hover">
          Hoàn tất <i className="bi bi-check2 text-[30px]" />
        </button>
      </div>
    </div>
  );
}
