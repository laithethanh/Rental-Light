import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Chính sách bảo mật · Rental Light",
  description: "Cách Rental Light thu thập, sử dụng và bảo vệ dữ liệu cá nhân của bạn.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Chính sách bảo mật"
      description="Rental Light tôn trọng quyền riêng tư của bạn. Trang này giải thích cách chúng tôi xử lý dữ liệu cá nhân."
      updatedAt="11/12/2026"
      intro="Chúng tôi chỉ thu thập những thông tin cần thiết để vận hành nền tảng và luôn cố gắng bảo vệ dữ liệu của bạn một cách hợp lý."
      sections={[
        {
          heading: "1. Dữ liệu chúng tôi thu thập",
          paragraphs: [
            "Thông tin tài khoản như họ tên, số điện thoại, email và ảnh đại diện.",
            "Thông tin giao dịch như lịch xem phòng, hợp đồng, hoá đơn và các khoản thanh toán phát sinh trên nền tảng.",
          ],
        },
        {
          heading: "2. Mục đích sử dụng",
          paragraphs: [
            "Xác thực tài khoản, kết nối người thuê với chủ trọ và hỗ trợ xử lý giao dịch.",
            "Gửi thông báo liên quan đến tài khoản, lịch hẹn và các thay đổi quan trọng.",
          ],
        },
        {
          heading: "3. Bảo mật dữ liệu",
          paragraphs: [
            "Mật khẩu được lưu dưới dạng băm; các tệp nhạy cảm như ảnh giấy tờ hay chứng từ được bảo vệ và chỉ truy cập qua liên kết có thời hạn.",
            "Chúng tôi không bán dữ liệu cá nhân của bạn cho bên thứ ba.",
          ],
        },
        {
          heading: "4. Quyền của bạn",
          paragraphs: [
            "Bạn có thể cập nhật thông tin tài khoản hoặc yêu cầu hỗ trợ xoá dữ liệu theo quy định hiện hành.",
          ],
        },
      ]}
    />
  );
}
