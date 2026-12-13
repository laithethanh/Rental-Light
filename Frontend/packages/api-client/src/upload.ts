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
