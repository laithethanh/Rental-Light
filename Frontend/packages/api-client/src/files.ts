import type { ApiClient } from "./client";

export interface SignedFileResult {
  mediaId: number;
  objectKey: string;
  url: string;
  expiresAt: string | null;
}

export const createFileApi = (api: ApiClient) => ({
  getSignedUrl: (mediaId: number) =>
    api.get<SignedFileResult>("/files/signed-url", { params: { mediaId } }),
});

export type FileApi = ReturnType<typeof createFileApi>;
