import "./UpdatePassword.scss";

export default function UpdatePassword() {
  return (
    <div className="update-password-container">
      <div className="update-content">
        <h1>Cập nhật mật khẩu mới</h1>
        <div className="text-info">Nhập mật khẩu mới</div>
        <input type="password" placeholder="Ít nhất 6 kí tự" />
        <div className="text-info second">Xác nhận mật khẩu mới</div>
        <input type="password" placeholder="Nhập lại mật khẩu" />
        <button>
          Hoàn tất <i class="bi bi-check2"></i>
        </button>
      </div>
    </div>
  );
}
