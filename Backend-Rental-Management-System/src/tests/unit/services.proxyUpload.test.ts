import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MediaAssetAttributes } from '../../models/media.models';
import type { ProcessedImage } from '../../types/upload';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  processImage: vi.fn(),
  uploadPending: vi.fn(),
  scan: vi.fn(),
  buildUrl: vi.fn(),
}));

vi.mock('../../config/env', () => ({
  env: {
    cloudinary: { folderPrefix: 'rms/test' },
    upload: {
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
  buildMediaUrlWithExpiry: mocks.buildUrl,
}));

vi.mock('../../services/media/image.processor', () => ({
  processImage: mocks.processImage,
}));

vi.mock('../../services/media/media.service', () => ({
  uploadPendingMedia: mocks.uploadPending,
}));

vi.mock('../../services/uploads/malwareScanner', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../services/uploads/malwareScanner')>();

  return {
    ...actual,
    scanFile: mocks.scan,
  };
});

import { uploadMediaThroughServer } from '../../services/uploads/proxyUpload.service';
import {
  MalwareDetectedError,
  MalwareScannerUnavailableError,
} from '../../services/uploads/malwareScanner';

const createdAt = new Date('2026-01-01T00:00:00.000Z');
const updatedAt = new Date('2026-01-02T00:00:00.000Z');

const pendingMedia = (overrides: Record<string, unknown> = {}): MediaAssetAttributes =>
  ({
    id: 9,
    publicId: 'rms/test/private/contract_pdf/7/2026/file',
    assetId: null,
    resourceType: 'image',
    deliveryType: 'authenticated',
    format: 'pdf',
    mimeType: 'application/pdf',
    bytes: 2048,
    width: null,
    height: null,
    sha256: 'a'.repeat(64),
    purpose: 'contract_pdf',
    status: 'pending',
    uploadedBy: 7,
    errorMessage: null,
    attachedAt: null,
    deletedAt: null,
    createdAt,
    updatedAt,
    ...overrides,
  }) as MediaAssetAttributes;

const multerFile = (path: string, mimetype: string, size: number): Express.Multer.File =>
  ({
    path,
    mimetype,
    size,
    originalname: 'test',
  }) as Express.Multer.File;

let workDir: string;

beforeEach(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'rms-proxy-test-'));
  mocks.create.mockReset();
  mocks.processImage.mockReset();
  mocks.uploadPending.mockReset();
  mocks.scan.mockReset();
  mocks.buildUrl.mockReset();
  mocks.buildUrl.mockReturnValue({
    url: 'https://api.cloudinary.com/download?signature=x',
    expiresAt: '2026-01-01T00:10:00.000Z',
  });
  mocks.scan.mockResolvedValue('clean');
  mocks.create.mockImplementation(async (input: Record<string, unknown>) => ({
    ...pendingMedia(input),
    id: 9,
  }));
  mocks.uploadPending.mockImplementation(async (media: MediaAssetAttributes) => ({
    ...media,
    assetId: 'cloud-asset',
    status: 'uploaded',
  }));
});

afterEach(async () => {
  await rm(workDir, { recursive: true, force: true });
});

describe('uploadMediaThroughServer', () => {
  it('scans PDFs before uploading them as Cloudinary images', async () => {
    const inputPath = join(workDir, 'input');
    await writeFile(inputPath, Buffer.from('%PDF-1.7\ncontract'));

    const result = await uploadMediaThroughServer(7, 'contract_pdf', multerFile(inputPath, 'application/pdf', 20));

    expect(mocks.scan).toHaveBeenCalledWith(inputPath);
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceType: 'image',
        deliveryType: 'authenticated',
        format: 'pdf',
        mimeType: 'application/pdf',
        width: null,
        height: null,
        purpose: 'contract_pdf',
        status: 'pending',
        uploadedBy: 7,
      }),
    );
    expect(mocks.uploadPending).toHaveBeenCalledWith(
      expect.objectContaining({ id: 9 }),
      expect.stringMatching(/\.pdf$/),
    );
    expect(result).toMatchObject({
      mediaId: 9,
      status: 'uploaded',
      resourceType: 'image',
      format: 'pdf',
      purpose: 'contract_pdf',
    });
    expect(existsSync(inputPath)).toBe(false);
  });

  it('processes images through sharp before uploading', async () => {
    const inputPath = join(workDir, 'input');
    const processedPath = join(workDir, 'processed.webp');
    await writeFile(inputPath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    await writeFile(processedPath, Buffer.from('processed'));

    const processed: ProcessedImage = {
      path: processedPath,
      format: 'webp',
      mimeType: 'image/webp',
      width: 512,
      height: 512,
      bytes: 1024,
      sha256: 'b'.repeat(64),
    };
    mocks.processImage.mockResolvedValue(processed);

    const result = await uploadMediaThroughServer(7, 'avatar', multerFile(inputPath, 'image/png', 4));

    expect(mocks.processImage).toHaveBeenCalledWith(inputPath, expect.any(Object));
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceType: 'image',
        deliveryType: 'upload',
        format: 'webp',
        mimeType: 'image/webp',
        width: 512,
        height: 512,
        purpose: 'avatar',
      }),
    );
    expect(mocks.uploadPending).toHaveBeenCalledWith(expect.objectContaining({ id: 9 }), processedPath);
    expect(result).toMatchObject({ status: 'uploaded', format: 'webp' });
    expect(existsSync(inputPath)).toBe(false);
    expect(existsSync(processedPath)).toBe(false);
  });

  it('rejects a PDF whose magic bytes do not match', async () => {
    const inputPath = join(workDir, 'input');
    await writeFile(inputPath, Buffer.from('not a pdf'));

    await expect(
      uploadMediaThroughServer(7, 'contract_pdf', multerFile(inputPath, 'application/pdf', 9)),
    ).rejects.toMatchObject({ code: 'UPLOAD_TYPE_NOT_ALLOWED' });

    expect(mocks.create).not.toHaveBeenCalled();
    expect(existsSync(inputPath)).toBe(false);
  });

  it('rejects malware without creating a media row', async () => {
    const inputPath = join(workDir, 'input');
    await writeFile(inputPath, Buffer.from('%PDF-1.7\nmalware'));
    mocks.scan.mockRejectedValue(new MalwareDetectedError());

    await expect(
      uploadMediaThroughServer(7, 'contract_pdf', multerFile(inputPath, 'application/pdf', 17)),
    ).rejects.toMatchObject({ code: 'UPLOAD_REJECTED_MALWARE' });

    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.uploadPending).not.toHaveBeenCalled();
    expect(existsSync(inputPath)).toBe(false);
  });

  it('returns attachment state when the media row is already attached', async () => {
    const inputPath = join(workDir, 'input');
    await writeFile(inputPath, Buffer.from('%PDF-1.7\ncontract'));
    mocks.uploadPending.mockImplementation(async (media: MediaAssetAttributes) => ({
      ...media,
      status: 'attached',
    }));

    const result = await uploadMediaThroughServer(
      7,
      'contract_pdf',
      multerFile(inputPath, 'application/pdf', 18),
    );

    expect(result.status).toBe('attached');
  });

  it('maps storage failures to a dependency error and cleans the temp file', async () => {
    const inputPath = join(workDir, 'input');
    await writeFile(inputPath, Buffer.from('%PDF-1.7\ncontract'));
    mocks.uploadPending.mockRejectedValue(new Error('cloudinary down'));

    await expect(
      uploadMediaThroughServer(7, 'contract_pdf', multerFile(inputPath, 'application/pdf', 18)),
    ).rejects.toMatchObject({ code: 'DEPENDENCY_FAILED' });

    expect(existsSync(inputPath)).toBe(false);
  });

  it('rejects files above the purpose size limit before creating a row', async () => {
    const inputPath = join(workDir, 'input');
    const oversized = Buffer.alloc(20_971_521);
    oversized.write('%PDF-1.7', 0, 'ascii');
    await writeFile(inputPath, oversized);

    await expect(
      uploadMediaThroughServer(
        7,
        'contract_pdf',
        multerFile(inputPath, 'application/pdf', 20_971_521),
      ),
    ).rejects.toMatchObject({ code: 'UPLOAD_TOO_LARGE' });

    expect(mocks.create).not.toHaveBeenCalled();
    expect(existsSync(inputPath)).toBe(false);
  });

  it('fails closed when the malware scanner is unavailable', async () => {
    const inputPath = join(workDir, 'input');
    await writeFile(inputPath, Buffer.from('%PDF-1.7\ncontract'));
    mocks.scan.mockRejectedValue(new MalwareScannerUnavailableError());

    await expect(
      uploadMediaThroughServer(7, 'contract_pdf', multerFile(inputPath, 'application/pdf', 20)),
    ).rejects.toMatchObject({ code: 'DEPENDENCY_FAILED' });

    expect(mocks.create).not.toHaveBeenCalled();
  });
});
