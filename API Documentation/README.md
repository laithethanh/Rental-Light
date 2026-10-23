## Mã lỗi (Eror Codes)
| **200 OK** | Thành công | Yêu cầu đã được xử lý và trả về dữ liệu thành công. |
| **201 Created** | Tạo mới thành công | Dữ liệu (Phòng, Khách thuê, Hóa đơn) đã được tạo mới vào Database. |
| **400 Bad Request** | Dữ liệu không hợp lệ | Dữ liệu gửi lên thiếu hoặc sai định dạng (Ví dụ: Số điện mới nhỏ hơn số cũ). |
| **401 Unauthorized** | Chưa xác thực | Người dùng chưa đăng nhập hoặc Token hết hạn/không hợp lệ. |
| **403 Forbidden** | Không có quyền | Đã đăng nhập nhưng không có quyền thực hiện hành động này (Ví dụ: Khách thuê đòi xóa phòng). |
| **404 Not Found** | Không tìm thấy | Tài nguyên yêu cầu không tồn tại (Ví dụ: Tìm phòng trọ với ID không có thực). |
| **500 Internal Error** | Lỗi hệ thống | Lỗi xảy ra phía Server (Lỗi kết nối Database, lỗi code logic chưa được xử lý). |

## 