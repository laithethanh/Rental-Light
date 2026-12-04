import { mkdtemp, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  url: vi.fn(),
  privateDownloadUrl: vi.fn(),
  destroy: vi.fn(),
  uploadStream: vi.fn(),
  config: vi.fn(),
  sign: vi.fn(),
  resource: vi.fn(),
}));

vi.mock('cloudinary', () => ({
  v2: {
    config: mocks.config,
    url: mocks.url,
    uploader: { destroy: mocks.destroy, upload_stream: mocks.uploadStream },
    api: { resource: mocks.resource },
    utils: {
      private_download_url: mocks.privateDownloadUrl,
      api_sign_request: mocks.sign,
    },
  },
}));

vi.mock('../../config/env', () => ({
  env: {
    cloudinary: {
      configured: true,
      cloudName: 'test-cloud',
      apiKey: 'test-key',
      apiSecret: 'test-secret',
      folderPrefix: 'rms/test',
    },
    upload: { signedUrlTtlSeconds: 300, tmpDir: 'storage/tmp/uploads' },
  },
}));

import {
  buildCloudinaryPublicId,
  buildMediaUrl,
  buildMediaUrlWithExpiry,
  createSignedUploadParams,
  destroyCloudinaryAsset,
  downloadCloudinaryAssetToTemp,
  fetchRemoteHead,
  getCloudinaryResource,
  uploadToCloudinary,
} from '../../services/media/cloudinary.client';

const media = {
  publicId: 'public-id',
  format: 'webp',
  resourceType: 'image' as const,
  deliveryType: 'upload' as const,
};

beforeEach(() => {
  mocks.url.mockReset();
  mocks.privateDownloadUrl.mockReset();
  mocks.destroy.mockReset();
  mocks.uploadStream.mockReset();
  mocks.sign.mockReset();
  mocks.resource.mockReset();
  mocks.url.mockReturnValue('https://cdn.example.com/public-id.webp');
  mocks.privateDownloadUrl.mockReturnValue('https://api.cloudinary.com/download?signature=x');
  mocks.sign.mockReturnValue('signed-value');
});

describe('buildMediaUrl', () => {
  it('builds a plain CDN URL for public uploads', () => {
    const url = buildMediaUrl(media);

    expect(url).toBe('https://cdn.example.com/public-id.webp');
    expect(mocks.url).toHaveBeenCalledWith(
      'public-id.webp',
      expect.objectContaining({ type: 'upload', secure: true }),
    );
    expect(mocks.privateDownloadUrl).not.toHaveBeenCalled();
  });

  it('builds an expiring signed download URL for authenticated images', () => {
    const before = Math.floor(Date.now() / 1000);
    const url = buildMediaUrl({ ...media, deliveryType: 'authenticated' });
    const after = Math.floor(Date.now() / 1000);

    expect(url).toBe('https://api.cloudinary.com/download?signature=x');
    expect(mocks.url).not.toHaveBeenCalled();
    expect(mocks.privateDownloadUrl).toHaveBeenCalledWith('public-id', 'webp', {
      resource_type: 'image',
      type: 'authenticated',
      expires_at: expect.any(Number),
    });

    const expiresAt = mocks.privateDownloadUrl.mock.calls[0][2].expires_at as number;
    expect(expiresAt).toBeGreaterThanOrEqual(before + 300);
    expect(expiresAt).toBeLessThanOrEqual(after + 300);
  });

  it('embeds the extension in the public id for raw assets', () => {
    buildMediaUrl({
      publicId: 'contract-id',
      format: 'pdf',
      resourceType: 'raw',
      deliveryType: 'authenticated',
    });

    expect(mocks.privateDownloadUrl).toHaveBeenCalledWith('contract-id.pdf', '', {
      resource_type: 'raw',
      type: 'authenticated',
      expires_at: expect.any(Number),
    });
  });

  it('returns an expiry only for authenticated assets', () => {
    expect(buildMediaUrlWithExpiry(media)).toEqual({
      url: 'https://cdn.example.com/public-id.webp',
      expiresAt: null,
    });

    const signed = buildMediaUrlWithExpiry(
      { ...media, deliveryType: 'authenticated' },
      120,
    );

    expect(signed.url).toBe('https://api.cloudinary.com/download?signature=x');
    expect(new Date(signed.expiresAt ?? 0).getTime()).toBeGreaterThan(Date.now());
  });
});

describe('signed uploads', () => {
  it('omits allowed formats and transformation when they are empty', () => {
    const result = createSignedUploadParams({
      publicId: 'rms/test/avatar/id',
      deliveryType: 'upload',
      resourceType: 'image',
      allowedFormats: [],
      transformation: null,
    });

    expect(result.params).not.toHaveProperty('allowed_formats');
    expect(result.params).not.toHaveProperty('transformation');
  });

  it('uploads a file stream with the declared format', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'rms-cloudinary-'));
    const path = join(dir, 'input');

    try {
      await writeFile(path, 'image-bytes');
      mocks.uploadStream.mockImplementation((_options, callback) => {
        const sink = new PassThrough();

        queueMicrotask(() => {
          callback(undefined, { asset_id: 'asset-1', bytes: 11 });
        });

        return sink;
      });

      const result = await uploadToCloudinary({
        path,
        publicId: 'rms/test/avatar/id',
        purpose: 'avatar',
        deliveryType: 'upload',
        resourceType: 'image',
        format: 'png',
      });

      expect(result.asset_id).toBe('asset-1');
      expect(mocks.uploadStream).toHaveBeenCalledWith(
        expect.objectContaining({
          public_id: 'rms/test/avatar/id',
          resource_type: 'image',
          format: 'png',
        }),
        expect.any(Function),
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('propagates upload errors and empty responses', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'rms-cloudinary-'));
    const path = join(dir, 'input');

    try {
      await writeFile(path, 'image-bytes');
      mocks.uploadStream.mockImplementationOnce((_options, callback) => {
        const sink = new PassThrough();
        queueMicrotask(() => callback(new Error('upload failed'), undefined));
        return sink;
      });

      await expect(
        uploadToCloudinary({
          path,
          publicId: 'rms/test/avatar/id',
          purpose: 'avatar',
          deliveryType: 'upload',
          resourceType: 'image',
        }),
      ).rejects.toThrow('upload failed');

      mocks.uploadStream.mockImplementationOnce((_options, callback) => {
        const sink = new PassThrough();
        queueMicrotask(() => callback(undefined, undefined));
        return sink;
      });

      await expect(
        uploadToCloudinary({
          path,
          publicId: 'rms/test/avatar/id',
          purpose: 'avatar',
          deliveryType: 'upload',
          resourceType: 'image',
        }),
      ).rejects.toThrow('Cloudinary returned an empty response');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('builds signed upload params and signs only upload fields', () => {
    const result = createSignedUploadParams({
      publicId: 'rms/test/avatar/id',
      deliveryType: 'authenticated',
      resourceType: 'image',
      allowedFormats: ['jpg', 'png'],
      transformation: 'c_limit,w_1600',
    });

    expect(result.url).toBe(
      'https://api.cloudinary.com/v1_1/test-cloud/image/upload',
    );
    expect(result.params).toMatchObject({
      public_id: 'rms/test/avatar/id',
      type: 'authenticated',
      allowed_formats: 'jpg,png',
      transformation: 'c_limit,w_1600',
      api_key: 'test-key',
      signature: 'signed-value',
    });
    expect(mocks.sign).toHaveBeenCalledWith(
      expect.objectContaining({
        public_id: 'rms/test/avatar/id',
        type: 'authenticated',
      }),
      'test-secret',
    );
    expect(mocks.sign.mock.calls[0][0]).not.toHaveProperty('api_key');
    expect(mocks.sign.mock.calls[0][0]).not.toHaveProperty('signature');
  });
});

describe('Cloudinary resources', () => {
  it('returns the resource and treats 404 as missing', async () => {
    mocks.resource.mockResolvedValueOnce({ public_id: 'id', bytes: 10 });
    await expect(getCloudinaryResource('id', 'image', 'upload')).resolves.toMatchObject({
      public_id: 'id',
    });

    mocks.resource.mockRejectedValueOnce({ http_code: 404 });
    await expect(getCloudinaryResource('id', 'raw', 'authenticated')).resolves.toBeNull();

    mocks.resource.mockRejectedValueOnce(new Error('cloudinary down'));
    await expect(getCloudinaryResource('id', 'image', 'upload')).rejects.toThrow(
      'cloudinary down',
    );
  });

  it('fetches only the first bytes of a remote asset', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 206,
      arrayBuffer: async () =>
        new TextEncoder().encode('0123456789abcdef').buffer,
    });
    vi.stubGlobal('fetch', fetchMock);

    const head = await fetchRemoteHead(media, 8);

    expect(head?.toString('ascii')).toBe('01234567');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://cdn.example.com/public-id.webp',
      expect.objectContaining({ headers: { Range: 'bytes=0-7' } }),
    );
  });

  it('handles empty, ranged and failed remote head requests', async () => {
    const empty = vi.fn().mockResolvedValue({ ok: false, status: 416 });
    vi.stubGlobal('fetch', empty);
    await expect(fetchRemoteHead(media)).resolves.toBeNull();

    const failed = vi.fn().mockResolvedValue({ ok: false, status: 500, body: null });
    vi.stubGlobal('fetch', failed);
    await expect(fetchRemoteHead(media)).rejects.toThrow('status 500');

    const bodyless = vi.fn().mockResolvedValue({ ok: true, status: 200, body: null });
    vi.stubGlobal('fetch', bodyless);
    await expect(fetchRemoteHead(media)).resolves.toBeNull();

    const doneReader = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      body: {
        getReader: () => ({
          read: async () => ({ done: true, value: undefined }),
          cancel: vi.fn().mockResolvedValue(undefined),
        }),
      },
    });
    vi.stubGlobal('fetch', doneReader);
    await expect(fetchRemoteHead(media)).resolves.toBeNull();
  });

  it('downloads an asset to a temp file with a hash', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('download-bytes'));
    vi.stubGlobal('fetch', fetchMock);

    const downloaded = await downloadCloudinaryAssetToTemp(media, 1024);

    try {
      expect(downloaded.bytes).toBe('download-bytes'.length);
      expect(downloaded.sha256).toMatch(/^[a-f0-9]{64}$/);
    } finally {
      await unlink(downloaded.path).catch(() => undefined);
    }
  });

  it('rejects failed and oversized downloads', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 502, body: null }),
    );
    await expect(downloadCloudinaryAssetToTemp(media, 1024)).rejects.toThrow('status 502');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('too-large')));
    await expect(downloadCloudinaryAssetToTemp(media, 2)).rejects.toThrow('FILE_TOO_LARGE');
  });
});

describe('Cloudinary asset lifecycle', () => {
  it('builds the folder-prefixed public id before upload', () => {
    expect(buildCloudinaryPublicId('avatar')).toMatch(/^rms\/test\/avatar\/[\w-]+$/);
  });

  it('treats ok and not found destroy results as success', async () => {
    const media = {
      publicId: 'rms/test/avatar/id',
      format: 'webp',
      resourceType: 'image' as const,
      deliveryType: 'upload' as const,
    };

    mocks.destroy.mockResolvedValueOnce({ result: 'ok' });
    await expect(destroyCloudinaryAsset(media)).resolves.toBeUndefined();

    mocks.destroy.mockResolvedValueOnce({ result: 'not found' });
    await expect(destroyCloudinaryAsset(media)).resolves.toBeUndefined();
  });

  it('throws on an unexpected destroy result', async () => {
    mocks.destroy.mockResolvedValue({ result: 'partial' });

    await expect(
      destroyCloudinaryAsset({
        publicId: 'rms/test/avatar/id',
        format: 'webp',
        resourceType: 'image',
        deliveryType: 'upload',
      }),
    ).rejects.toThrow('Cloudinary destroy failed');
  });

  it('retries the extensionless raw public id when Cloudinary appended one', async () => {
    mocks.destroy
      .mockResolvedValueOnce({ result: 'not found' })
      .mockResolvedValueOnce({ result: 'ok' });

    await destroyCloudinaryAsset({
      publicId: 'rms/test/private/contract',
      format: 'pdf',
      resourceType: 'raw',
      deliveryType: 'authenticated',
    });

    expect(mocks.destroy).toHaveBeenNthCalledWith(
      1,
      'rms/test/private/contract.pdf',
      expect.any(Object),
    );
    expect(mocks.destroy).toHaveBeenNthCalledWith(
      2,
      'rms/test/private/contract',
      expect.any(Object),
    );
  });
});
