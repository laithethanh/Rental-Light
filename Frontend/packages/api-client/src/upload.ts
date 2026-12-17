/// <reference lib="dom" />
import type { ApiClient } from "./client";

export type UploadPurpose =
  | "avatar"
  | "house"
  | "room"
  | "listing"
  | "maintenance"
  | "payment_proof"
  | "meter_reading"
  | "kyc"
  | "contract_pdf"
  | "handover"
  | "chat_attachment"
  | "app_logo"
  | "bank_qr";

export interface UploadImageSpec {
  aspectWidth: number;
  aspectHeight: number;
  maxEdge: number;
  label: string;
}

export const UPLOAD_IMAGE_SPECS: Record<UploadPurpose, UploadImageSpec | null> = {
  avatar: { aspectWidth: 1, aspectHeight: 1, maxEdge: 512, label: "ảnh đại diện" },
  house: { aspectWidth: 4, aspectHeight: 3, maxEdge: 1600, label: "ảnh nhà" },
  room: { aspectWidth: 4, aspectHeight: 3, maxEdge: 1600, label: "ảnh phòng" },
  listing: { aspectWidth: 16, aspectHeight: 10, maxEdge: 1600, label: "ảnh tin đăng" },
  maintenance: { aspectWidth: 1, aspectHeight: 1, maxEdge: 1600, label: "ảnh sự cố" },
  payment_proof: null,
  meter_reading: null,
  kyc: { aspectWidth: 8, aspectHeight: 5, maxEdge: 1600, label: "ảnh giấy tờ" },
  contract_pdf: null,
  handover: { aspectWidth: 3, aspectHeight: 2, maxEdge: 1600, label: "ảnh biên bản bàn giao" },
  chat_attachment: null,
  app_logo: { aspectWidth: 1, aspectHeight: 1, maxEdge: 1024, label: "logo" },
  bank_qr: null,
};

export const getUploadImageSpec = (purpose: UploadPurpose): UploadImageSpec | null =>
  UPLOAD_IMAGE_SPECS[purpose];

export interface UploadResult {
  mediaId: number;
  objectKey: string;
  url: string;
  expiresAt: string | null;
  purpose: UploadPurpose;
  resourceType: string;
  format: string;
  mimeType: string;
  bytes: number;
  width: number | null;
  height: number | null;
  status: "uploaded" | "attached";
}

export const createUploadApi = (api: ApiClient) => ({
  upload: (purpose: UploadPurpose, file: File) => {
    const formData = new FormData();
    formData.append("file", file);

    return api.post<UploadResult>(`/uploads/proxy/${purpose}`, formData);
  },
});

export type UploadApi = ReturnType<typeof createUploadApi>;
