import { Link } from "react-router-dom";
import "./Register.scss";

export default function Register() {
  return (
    <div className="register-container">
      <div className="register-content">
        <h1>Đăng ký</h1>
        <div className="text-info">Nhập họ và tên</div>
        <input type="text" placeholder="Họ và tên" className="fullname" />
        <div className="text-info second">Nhập số điện thoại</div>
        <input
          type="text"
          placeholder="Số điện thoại"
          className="number-phone"
        />
        <div className="text-info third">Nhập mật khẩu</div>
        <input
          type="password"
          placeholder="Ít nhất 6 kí tự"
          className="password"
        />
        <button className="btn-register">Đăng ký</button>
        <div className="content-footer">
          <Link to="/auth/login">Bạn đã có tài khoản? Đăng nhập</Link>
        </div>
        <div className="text-copyright">
          Bản quyền &copy; {new Date().getFullYear()} RMS - Lại Thế Thành
        </div>
      </div>
    </div>
  );
}
