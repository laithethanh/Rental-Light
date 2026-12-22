import type { Metadata } from "next";
import { ContactContent } from "./contact-content";

export const metadata: Metadata = {
  title: "Liên hệ · Rental Light",
  description:
    "Liên hệ đội ngũ Rental Light qua email, điện thoại hoặc mạng xã hội để được hỗ trợ khi tìm phòng và thuê nhà.",
};

export default function ContactPage() {
  return <ContactContent />;
}
