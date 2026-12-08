import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  signedUpload: vi.fn(),
}));

vi.mock('../../config/env', () => ({
  env: {
    cloudinary: { folderPrefix: 'rms/test' },
    upload: {
      presignTtlMinutes: 15,
      maxImageBytes: 8_388_608,
      maxDocumentBytes: 20_971_520,
      maxStoredBytes: 26_214_400,
      signedUrlTtlSeconds: 600,
    },
  },
}));

vi.mock('../../models/media.models', () => ({
  MediaAsset: { create: mocks.create },
}));

vi.mock('../../services/media/cloudinary.client', () => ({
  createSignedUploadParams: mocks.signedUpload,
}));

import { presignUpload } from '../../services/uploads/presign.service';

beforeEach(() => {
  mocks.create.mockReset();
  mocks.signedUpload.mockReset();
  mocks.create.mockImplementation(async (data: Record<string, unknown>) => ({
    ...data,
    id: 42,
  }));
  mocks.signedUpload.mockReturnValue({
    url: 'https://api.cloudinary.com/v1_1/test/image/upload',
    params: { public_id: 'id', signature: 'sig' },
  });
});

describe('presignUpload', () => {
  it('creates a pending media row and signed upload params', async () => {
    const result = await presignUpload(7, {
      purpose: 'avatar',
      fileName: 'avatar.png',
      mimeType: 'image/png',
      size: 1024,
    });

    expect(result).toMatchObject({
      mediaId: 42,
      purpose: 'avatar',
      resourceType: 'image',
      deliveryType: 'upload',
      maxBytes: 8_388_608,
    });
    expect(result.objectKey).toMatch(
      /^rms\/test\/public\/avatar\/\d{4}\/[0-9a-f-]+\.png$/,
    );
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'pending',
        uploadedBy: 7,
        bytes: 1024,
        mimeType: 'image/png',
      }),
    );
    expect(mocks.signedUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        deliveryType: 'upload',
        resourceType: 'image',
        transformation: expect.any(String),
      }),
    );
  });

  it('uses image uploads and no transformation for PDFs', async () => {
    const result = await presignUpload(7, {
      purpose: 'contract_pdf',
      fileName: 'contract.pdf',
      mimeType: 'application/pdf',
      size: 2048,
    });

    expect(result.resourceType).toBe('image');
    expect(result.deliveryType).toBe('authenticated');
    expect(mocks.signedUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceType: 'image',
        transformation: null,
      }),
    );
  });

  it('rejects invalid purposes, mime types and sizes', async () => {
    await expect(
      presignUpload(7, {
        purpose: 'unknown',
        fileName: 'x.png',
        mimeType: 'image/png',
        size: 1,
      }),
    ).rejects.toMatchObject({ code: 'UPLOAD_PURPOSE_INVALID' });

    await expect(
      presignUpload(7, {
        purpose: 'avatar',
        fileName: 'x.txt',
        mimeType: 'text/plain',
        size: 1,
      }),
    ).rejects.toMatchObject({ code: 'UPLOAD_TYPE_NOT_ALLOWED' });

    await expect(
      presignUpload(7, {
        purpose: 'avatar',
        fileName: 'x.png',
        mimeType: 'image/png',
        size: 8_388_609,
      }),
    ).rejects.toMatchObject({ code: 'UPLOAD_TOO_LARGE' });
  });
});
