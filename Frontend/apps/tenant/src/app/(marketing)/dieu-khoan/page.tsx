import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Điều khoản sử dụng · Rental Light",
  description: "Điều khoản sử dụng nền tảng thuê nhà Rental Light.",
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Điều khoản sử dụng"
      description="Các quy định khi sử dụng nền tảng Rental Light để tìm phòng, đặt lịch xem và quản lý việc thuê nhà."
      updatedAt="11/12/2026"
      intro="Khi tạo tài khoản và sử dụng Rental Light, bạn đồng ý tuân thủ các điều khoản dưới đây. Vui lòng đọc kỹ trước khi tiếp tục."
      sections={[
        {
          heading: "1. Tài khoản người dùng",
          paragraphs: [
            "Bạn chịu trách nhiệm bảo mật thông tin đăng nhập và mọi hoạt động phát sinh từ tài khoản của mình.",
            "Thông tin bạn cung cấp cần chính xác, đầy đủ và được cập nhật khi có thay đổi.",
          ],
        },
        {
          heading: "2. Đặt lịch xem phòng và giao dịch",
          paragraphs: [
            "Yêu cầu đặt lịch xem phòng chỉ là bước kết nối giữa người thuê và chủ trọ; hợp đồng thuê được xác lập giữa hai bên.",
            "Các khoản cọc và thanh toán được thực hiện theo thoả thuận hiển thị trong từng giao dịch trên nền tảng.",
          ],
        },
        {
          heading: "3. Hành vi bị cấm",
          paragraphs: [
            "Không sử dụng nền tảng để đăng tải thông tin sai lệch, lừa đảo hoặc xâm phạm quyền của người khác.",
            "Chúng tôi có thể tạm khoá hoặc chấm dứt tài khoản vi phạm quy định.",
          ],
        },
        {
          heading: "4. Thay đổi điều khoản",
          paragraphs: [
            "Rental Light có thể cập nhật điều khoản này theo thời gian. Phiên bản mới sẽ được công bố trên trang này.",
          ],
        },
      ]}
    />
  );
}
